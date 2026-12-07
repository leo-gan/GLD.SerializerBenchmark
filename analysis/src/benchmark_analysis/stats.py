"""Scientific statistics computation for benchmark data.

Designed for publication-quality reporting:
- Warmup exclusion
- IQR outlier filtering (configurable)
- Mean/median/std/MAD/CV/percentiles
- Non-parametric bootstrap confidence intervals
- Cliff's delta and Hedges' g effect sizes
- Mann-Whitney U with Holm correction (optional A/B)
"""

from __future__ import annotations

import hashlib
import math
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from .dimensions import label_result_group

try:
    from scipy.stats import mannwhitneyu as _SCIPY_MWU  # type: ignore
except Exception:
    _SCIPY_MWU = None

# ---------------------------------------------------------------------------
# Config helpers (optional YAML; safe defaults if PyYAML / file missing)
# ---------------------------------------------------------------------------

# Named filter policies exported for dashboard outlier research.
# Keys are stable API ids; criteria are fixed (not taken from YAML outlier_method).
FILTER_POLICY_IDS: Tuple[str, ...] = (
    "all",
    "iqr_1.5",
    "iqr_3",
    "winsorize_5_95",
)
DEFAULT_FILTER_POLICY = "iqr_1.5"

FILTER_POLICY_SPECS: Dict[str, Dict[str, Any]] = {
    "all": {
        "label": "All trials (post-warmup)",
        "description": (
            "Every measured repetition after warmup exclusion. "
            "No IQR drop and no winsorization — includes GC and scheduler tails."
        ),
        "outlier_method": "none",
        "iqr_k": None,
        "winsorize_percentiles": None,
        "paired": None,
    },
    "iqr_1.5": {
        "label": "IQR k=1.5 (strict / default)",
        "description": (
            "Tukey fences with k=1.5 on serialize, deserialize, and total; "
            "a repetition is dropped if it is an outlier on any of the three (paired)."
        ),
        "outlier_method": "iqr",
        "iqr_k": 1.5,
        "winsorize_percentiles": None,
        "paired": True,
    },
    "iqr_3": {
        "label": "IQR k=3 (loose)",
        "description": (
            "Same paired IQR rule as iqr_1.5 but with k=3 so only extreme stalls "
            "are removed; bulk tail mass is retained."
        ),
        "outlier_method": "iqr",
        "iqr_k": 3.0,
        "winsorize_percentiles": None,
        "paired": True,
    },
    "winsorize_5_95": {
        "label": "Winsorize 5–95%",
        "description": (
            "Clip each of ser/deser/total independently at the 5th and 95th "
            "percentiles; sample size is unchanged (no rows dropped)."
        ),
        "outlier_method": "winsorize",
        "iqr_k": None,
        "winsorize_percentiles": [5.0, 95.0],
        "paired": False,
    },
}

_DEFAULT_STATS_CFG: Dict[str, Any] = {
    "exclude_warmup": True,
    "outlier_method": "iqr",
    "iqr_k": 1.5,
    "min_samples_for_outlier_filter": 10,
    "min_samples_for_inference": 5,
    "report_percentiles": [5, 25, 50, 75, 95, 99],
    # NOTE: report_* flags (mean/median/std/...) are declared in config for
    # documentation but are currently always computed (rich output is the
    # design goal). Changing them has no effect yet.
    "report_mean": True,
    "report_median": True,
    "report_std": True,
    "report_mad": True,
    "report_cv": True,
    "report_min_max": True,
    "bootstrap": {
        "enabled": True,
        "iterations": 2000,
        "confidence_level": 0.95,
        "seed": 42,
        # Only "percentile" is implemented. "bca" is accepted in config
        # but silently falls back to percentile.
        "method": "percentile",
    },
    "effect_sizes": {
        "enabled": True,
        # "methods" key accepted from config but both cliffs+hedges are always run.
        "methods": ["cliffs_delta", "hedges_g"],
        "cliffs_delta_thresholds": {
            "negligible": 0.147,
            "small": 0.33,
            "medium": 0.474,
        },
        # Effect vs fastest within each (lang, data, n, mode) group
        "vs_fastest": {
            "reference": "median",  # mean | median
            "test": "mann_whitney_u",
            "multiple_comparison": "holm",  # none | holm
            "exploratory_in_multi_way": True,
        },
    },
    "hypothesis_tests": {
        "enabled": True,
        # Only mann_whitney_u is implemented.
        "method": "mann_whitney_u",
        "alpha": 0.05,
        "multiple_comparison_correction": "holm",
    },
    # throughput_from is documented but derivation is always 1e9/mean_time_ns.
    "throughput_from": "mean_time_ns",
}


def load_stats_config(config_path: Optional[str] = None) -> Dict[str, Any]:
    """Load ``statistics:`` from master ``config/benchmark_config.yaml`` if available."""
    cfg = dict(_DEFAULT_STATS_CFG)
    try:
        from .config_loader import default_config_path, load_master_config

        path = Path(config_path) if config_path else default_config_path()
        data = load_master_config(path)
        stats = data.get("statistics") or {}
        for k, v in stats.items():
            if isinstance(v, dict) and isinstance(cfg.get(k), dict):
                merged = dict(cfg[k])
                for sk, sv in v.items():
                    if isinstance(sv, dict) and isinstance(merged.get(sk), dict):
                        nested = dict(merged[sk])
                        nested.update(sv)
                        merged[sk] = nested
                    else:
                        merged[sk] = sv
                cfg[k] = merged
            else:
                cfg[k] = v
    except Exception as exc:  # malformed YAML / missing file should not break analysis
        print(f"Warning: could not load stats config: {exc}")

    # Surface limitations for declared-but-unimplemented settings
    boot = cfg.get("bootstrap") or {}
    if boot.get("method") not in (None, "percentile"):
        print(f"Note: bootstrap.method={boot.get('method')} requested but only 'percentile' is implemented; using percentile.")
    eff = cfg.get("effect_sizes") or {}
    if eff.get("methods") and set(eff["methods"]) != {"cliffs_delta", "hedges_g"}:
        print("Note: effect_sizes.methods partially supported; both cliffs_delta and hedges_g are always computed when enabled.")
    ht = cfg.get("hypothesis_tests") or {}
    if ht.get("method") and ht["method"] != "mann_whitney_u":
        print(
            f"Note: hypothesis_tests.method={ht['method']} requested; "
            "only mann_whitney_u is implemented."
        )
    return cfg


# ---------------------------------------------------------------------------
# Time unit normalization (central config baseline)
# ---------------------------------------------------------------------------

# Canonical scales: multiply raw CSV values by this factor to obtain nanoseconds.
_TIME_UNIT_TO_NS: Dict[str, float] = {
    "nanoseconds": 1.0,
    "ns": 1.0,
    "nanosecond": 1.0,
    "microseconds": 1_000.0,
    "us": 1_000.0,
    "µs": 1_000.0,
    "μs": 1_000.0,
    "microsecond": 1_000.0,
    "milliseconds": 1_000_000.0,
    "ms": 1_000_000.0,
    "millisecond": 1_000_000.0,
    "seconds": 1_000_000_000.0,
    "s": 1_000_000_000.0,
    "second": 1_000_000_000.0,
}

# Cache of language -> scale resolved from master config (cleared in tests via clear).
_time_scale_cache: Dict[str, float] = {}


def clear_time_scale_cache() -> None:
    """Test helper: drop cached time-unit scales."""
    _time_scale_cache.clear()


def time_unit_to_ns_scale(unit: str) -> float:
    """Convert a unit name (e.g. ``nanoseconds``) to a multiply-to-ns factor."""
    key = (unit or "nanoseconds").strip().lower()
    if key not in _TIME_UNIT_TO_NS:
        raise ValueError(
            f"Unknown time unit {unit!r}. Expected one of: "
            f"{', '.join(sorted(set(_TIME_UNIT_TO_NS)))}"
        )
    return _TIME_UNIT_TO_NS[key]


def resolve_time_scale_to_ns(
    language: Optional[str] = None,
    config_path: Optional[str] = None,
) -> float:
    """Resolve the CSV → nanoseconds scale from the master config.

    Preference order:
    1. ``languages.<lang>.time_unit`` when *language* is known
    2. ``csv_schema.time_unit`` (suite baseline; default ``nanoseconds``)

    All current benchmark runners emit nanoseconds; this central resolution guarantees
    stats tables apply the same conversion.
    """
    cache_key = f"{language or ''}|{config_path or ''}"
    if cache_key in _time_scale_cache:
        return _time_scale_cache[cache_key]

    unit = "nanoseconds"
    try:
        from .config_loader import dig, language_entries, load_master_config

        data = load_master_config(config_path)
        unit = dig(data, "csv_schema.time_unit", "nanoseconds") or "nanoseconds"
        if language:
            block = language_entries(config_path).get(str(language).lower()) or {}
            lang_unit = block.get("time_unit")
            if lang_unit:
                unit = lang_unit
    except Exception as exc:
        print(f"Warning: could not resolve time unit from config ({exc}); assuming nanoseconds")
        unit = "nanoseconds"

    try:
        scale = time_unit_to_ns_scale(str(unit))
    except ValueError as exc:
        print(f"Warning: {exc}; assuming nanoseconds")
        scale = 1.0

    _time_scale_cache[cache_key] = scale
    return scale


def normalize_to_nanoseconds(
    value: float,
    language: Optional[str] = None,
    *,
    scale_to_ns: Optional[float] = None,
    config_path: Optional[str] = None,
) -> float:
    """Normalize a benchmark-runner timing value to nanoseconds.

    Scale is resolved once from the master config (see
    :func:`resolve_time_scale_to_ns`). Callers that process many rows should
    pass an explicit ``scale_to_ns`` to avoid repeated config lookups.
    """
    if scale_to_ns is None:
        scale_to_ns = resolve_time_scale_to_ns(language, config_path=config_path)
    return float(value) * float(scale_to_ns)


# ---------------------------------------------------------------------------
# Outlier filtering
# ---------------------------------------------------------------------------

def _iqr_bounds_and_mask(
    arr: np.ndarray,
    iqr_k: float = 1.5,
    min_samples: int = 10,
) -> Tuple[Optional[float], Optional[float], np.ndarray]:
    """Compute Tukey fence bounds and keep-mask in a single percentile pass."""
    n = len(arr)
    if n < min_samples:
        return None, None, np.ones(n, dtype=bool)
    q1, q3 = np.percentile(arr, [25.0, 75.0])
    iqr = float(q3 - q1)
    if iqr == 0.0:
        return None, None, np.ones(n, dtype=bool)
    lower = float(q1) - iqr_k * iqr
    upper = float(q3) + iqr_k * iqr
    mask = (arr >= lower) & (arr <= upper)
    if not mask.any():
        return lower, upper, np.ones(n, dtype=bool)
    return lower, upper, mask


def _iqr_keep_mask(
    values: Sequence[float],
    iqr_k: float = 1.5,
    min_samples: int = 10,
) -> np.ndarray:
    """Boolean mask of non-outlier observations (Tukey fences).

    Returns all-True when the sample is too small, IQR is zero, or the mask
    would drop every observation (never empty a group silently).
    """
    arr = np.asarray(values, dtype=float)
    _, _, mask = _iqr_bounds_and_mask(arr, iqr_k=iqr_k, min_samples=min_samples)
    return mask


def _filter_outliers(
    values: List[float],
    method: str = "iqr",
    iqr_k: float = 1.5,
    min_samples: int = 10,
) -> Tuple[List[float], int]:
    """Remove outliers from a single series; returns (filtered_values, removed_count).

    Prefer :func:`filter_outliers_paired` for benchmark rows that carry
    ser/deser/total measurements from the same repetition.
    """
    if method == "none" or len(values) < min_samples:
        return values, 0

    arr = np.asarray(values, dtype=float)
    if method == "winsorize":
        lo, hi = np.percentile(arr, [5, 95])
        wins = np.clip(arr, lo, hi)
        return wins.tolist(), 0

    mask = _iqr_keep_mask(arr, iqr_k=iqr_k, min_samples=min_samples)
    filtered = arr[mask].tolist()
    return filtered, len(values) - len(filtered)


def filter_outliers_paired(
    times_ser: List[float],
    times_deser: List[float],
    times_total: List[float],
    method: str = "iqr",
    iqr_k: float = 1.5,
    min_samples: int = 10,
) -> Tuple[List[float], List[float], List[float], int]:
    """All-or-nothing row filter across ser / deser / total.

    A repetition is discarded if it is an IQR outlier on *any* of the three
    metrics. This preserves paired-sample correspondence required for
    ser↔deser correlation and for consistent n across table columns.

    Winsorize mode clips each series independently but never drops rows.
    """
    n = len(times_total)
    if not (len(times_ser) == len(times_deser) == n):
        raise ValueError(
            "times_ser, times_deser, and times_total must have equal length "
            f"(got {len(times_ser)}, {len(times_deser)}, {n})"
        )
    if method == "none" or n < min_samples:
        return times_ser, times_deser, times_total, 0

    arr_s = np.asarray(times_ser, dtype=float)
    arr_d = np.asarray(times_deser, dtype=float)
    arr_t = np.asarray(times_total, dtype=float)

    if method == "winsorize":
        def _w(a: np.ndarray) -> np.ndarray:
            lo, hi = np.percentile(a, [5, 95])
            return np.clip(a, lo, hi)

        return _w(arr_s).tolist(), _w(arr_d).tolist(), _w(arr_t).tolist(), 0

    mask = paired_keep_mask(
        arr_s, arr_d, arr_t, method=method, iqr_k=iqr_k, min_samples=min_samples
    )
    removed = int((~mask).sum())
    if removed == 0:
        return times_ser, times_deser, times_total, 0
    return (
        arr_s[mask].tolist(),
        arr_d[mask].tolist(),
        arr_t[mask].tolist(),
        removed,
    )


def paired_keep_mask(
    times_ser: Sequence[float],
    times_deser: Sequence[float],
    times_total: Sequence[float],
    method: str = "iqr",
    iqr_k: float = 1.5,
    min_samples: int = 10,
) -> np.ndarray:
    """Boolean keep-mask for the all-or-nothing paired filter (same rules as
    :func:`filter_outliers_paired`)."""
    n = len(times_total)
    if method == "none" or method == "winsorize" or n < min_samples:
        return np.ones(n, dtype=bool)
    arr_s = np.asarray(times_ser, dtype=float)
    arr_d = np.asarray(times_deser, dtype=float)
    arr_t = np.asarray(times_total, dtype=float)
    mask = (
        _iqr_keep_mask(arr_s, iqr_k=iqr_k, min_samples=min_samples)
        & _iqr_keep_mask(arr_d, iqr_k=iqr_k, min_samples=min_samples)
        & _iqr_keep_mask(arr_t, iqr_k=iqr_k, min_samples=min_samples)
    )
    if not mask.any():
        return np.ones(n, dtype=bool)
    return mask


# ---------------------------------------------------------------------------
# Unified sanitize pipeline (feeds both tables and plots)
# ---------------------------------------------------------------------------

def analysis_group_key(r: Dict[str, Any], language_hint: Optional[str] = None) -> Tuple:
    """Group key for v1 and v2 CSVs.

    v1: (SerializerName, TestDataName, "", "", StringOrStream, Language)
    v2: includes TypeConfigHash and DataTypeInstanceCount when present.
    """
    lang = r.get("Language") or language_hint or "unknown"
    ic = r.get("DataTypeInstanceCount")
    if ic is None or ic == "":
        ic_key: Any = ""
    else:
        ic_key = ic
    return (
        r["SerializerName"],
        r["TestDataName"],
        r.get("TypeConfigHash") or "",
        ic_key,
        r["StringOrStream"],
        lang,
    )


def prepare_analysis_records(
    records: List[Dict],
    config: Optional[Dict[str, Any]] = None,
    language_hint: Optional[str] = None,
) -> Tuple[List[Dict], Dict[Tuple, Dict[str, int]]]:
    """Single pre-processing step for all analysis consumers.

    1. Resolve and apply time-unit normalization (config baseline).
    2. Drop warmup rows (``RepetitionIndex == 0`` when enabled).
    3. All-or-nothing paired IQR (or configured method) per group.

    This function is the **only** place that should drop warmup / outliers for
    published tables. Language benchmark runners must write complete raw CSVs
    (every successful rep, including index 0) with no filtering on disk.

    Returns
    -------
    sanitized
        Row dicts with ``TimeSer`` / ``TimeDeser`` / ``TimeSerAndDeser`` in ns.
        Ready for aggregation.
    group_meta
        Per ``(serializer, test_data, mode, language)`` counters:
        ``warmup_skipped``, ``outliers_removed``, ``runs_raw``.
    """
    cfg = config or load_stats_config()
    exclude_warmup = cfg.get("exclude_warmup", True)
    outlier_method = cfg.get("outlier_method", "iqr")
    iqr_k = float(cfg.get("iqr_k", 1.5))
    min_out = int(cfg.get("min_samples_for_outlier_filter", 10))

    # language -> scale (resolved once)
    scale_by_lang: Dict[str, float] = {}

    def _scale_for(lang: str) -> float:
        if lang not in scale_by_lang:
            scale_by_lang[lang] = resolve_time_scale_to_ns(lang or None)
        return scale_by_lang[lang]

    # Bucket non-warmup rows by analysis group key
    buckets: Dict[Tuple, List[Dict]] = defaultdict(list)
    group_meta: Dict[Tuple, Dict[str, Any]] = defaultdict(
        lambda: {
            "warmup_skipped": 0,
            "outliers_removed": 0,
            "values_clipped": 0,
            "runs_raw": 0,
            "fence_total_low_ns": None,
            "fence_total_high_ns": None,
            "fence_ser_low_ns": None,
            "fence_ser_high_ns": None,
            "fence_deser_low_ns": None,
            "fence_deser_high_ns": None,
        }
    )

    for r in records:
        lang = (r.get("Language") or language_hint or "unknown") or "unknown"
        key = analysis_group_key(r, lang)
        group_meta[key]["runs_raw"] += 1

        if exclude_warmup and r.get("RepetitionIndex", 0) == 0:
            group_meta[key]["warmup_skipped"] += 1
            continue

        scale = _scale_for(lang)
        time_ser = normalize_to_nanoseconds(float(r["TimeSer"]), lang, scale_to_ns=scale)
        time_deser = normalize_to_nanoseconds(float(r["TimeDeser"]), lang, scale_to_ns=scale)
        raw_total = r.get("TimeSerAndDeser", r["TimeSer"] + r["TimeDeser"])
        time_total = normalize_to_nanoseconds(float(raw_total), lang, scale_to_ns=scale)

        rec = dict(r)
        rec["Language"] = lang
        rec["TimeSer"] = time_ser
        rec["TimeDeser"] = time_deser
        rec["TimeSerAndDeser"] = time_total
        buckets[key].append(rec)

    sanitized: List[Dict] = []
    for key, recs in buckets.items():
        n_recs = len(recs)
        arr_s = np.fromiter((float(x["TimeSer"]) for x in recs), dtype=float, count=n_recs)
        arr_d = np.fromiter((float(x["TimeDeser"]) for x in recs), dtype=float, count=n_recs)
        arr_t = np.fromiter((float(x["TimeSerAndDeser"]) for x in recs), dtype=float, count=n_recs)
        gm = group_meta[key]

        if outlier_method == "winsorize" and n_recs >= min_out:
            lo_s, hi_s = np.percentile(arr_s, [5.0, 95.0])
            lo_d, hi_d = np.percentile(arr_d, [5.0, 95.0])
            lo_t, hi_t = np.percentile(arr_t, [5.0, 95.0])
            s_c = np.clip(arr_s, lo_s, hi_s)
            d_c = np.clip(arr_d, lo_d, hi_d)
            t_c = np.clip(arr_t, lo_t, hi_t)
            gm["outliers_removed"] = 0
            gm["values_clipped"] = int(np.count_nonzero((arr_s != s_c) | (arr_d != d_c) | (arr_t != t_c)))
            gm["fence_ser_low_ns"], gm["fence_ser_high_ns"] = float(lo_s), float(hi_s)
            gm["fence_deser_low_ns"], gm["fence_deser_high_ns"] = float(lo_d), float(hi_d)
            gm["fence_total_low_ns"], gm["fence_total_high_ns"] = float(lo_t), float(hi_t)
            for rec, ts, td, tt in zip(recs, s_c.tolist(), d_c.tolist(), t_c.tolist()):
                out = dict(rec)
                out["TimeSer"] = ts
                out["TimeDeser"] = td
                out["TimeSerAndDeser"] = tt
                sanitized.append(out)
            continue

        if outlier_method == "iqr" and n_recs >= min_out:
            lo_s, hi_s, m_s = _iqr_bounds_and_mask(arr_s, iqr_k=iqr_k, min_samples=min_out)
            lo_d, hi_d, m_d = _iqr_bounds_and_mask(arr_d, iqr_k=iqr_k, min_samples=min_out)
            lo_t, hi_t, m_t = _iqr_bounds_and_mask(arr_t, iqr_k=iqr_k, min_samples=min_out)
            gm["fence_ser_low_ns"], gm["fence_ser_high_ns"] = lo_s, hi_s
            gm["fence_deser_low_ns"], gm["fence_deser_high_ns"] = lo_d, hi_d
            gm["fence_total_low_ns"], gm["fence_total_high_ns"] = lo_t, hi_t
            mask = m_s & m_d & m_t
            if not mask.any():
                mask = np.ones(n_recs, dtype=bool)
        else:
            mask = np.ones(n_recs, dtype=bool)

        rem = int(n_recs - int(mask.sum()))
        gm["outliers_removed"] = rem
        gm["values_clipped"] = 0
        if rem == 0:
            sanitized.extend(recs)
        else:
            for rec, keep in zip(recs, mask):
                if keep:
                    sanitized.append(rec)

    return sanitized, dict(group_meta)


def _iqr_fence_bounds(
    values: Sequence[float],
    iqr_k: float = 1.5,
    min_samples: int = 10,
) -> Tuple[Optional[float], Optional[float]]:
    """Return (lower, upper) Tukey fences, or (None, None) if not applicable."""
    arr = np.asarray(values, dtype=float)
    n = len(arr)
    if n < min_samples:
        return None, None
    q1 = float(np.percentile(arr, 25))
    q3 = float(np.percentile(arr, 75))
    iqr = q3 - q1
    if iqr == 0:
        return None, None
    return q1 - iqr_k * iqr, q3 + iqr_k * iqr


# ---------------------------------------------------------------------------
# Bootstrap CI
# ---------------------------------------------------------------------------

def _linear_percentile_pair(arr: np.ndarray, q_lo: float, q_hi: float) -> Tuple[float, float]:
    """Compute two percentiles via np.partition (exact match to np.percentile linear)."""
    m = len(arr)
    idx_lo = q_lo * (m - 1)
    idx_hi = q_hi * (m - 1)
    lo_f = int(math.floor(idx_lo))
    lo_c = int(math.ceil(idx_lo))
    hi_f = int(math.floor(idx_hi))
    hi_c = int(math.ceil(idx_hi))
    kth = sorted({lo_f, lo_c, hi_f, hi_c})
    part = np.partition(arr, kth)
    v_lo = part[lo_f] + (idx_lo - lo_f) * (part[lo_c] - part[lo_f])
    v_hi = part[hi_f] + (idx_hi - hi_f) * (part[hi_c] - part[hi_f])
    return float(v_lo), float(v_hi)


def bootstrap_ci(
    values: Sequence[float],
    iterations: int = 2000,
    confidence_level: float = 0.95,
    seed: int = 42,
    statistic: str = "mean",
) -> Tuple[float, float, float]:
    """Percentile bootstrap CI. Returns (point_estimate, ci_low, ci_high).

    The caller should pass a *per-group* seed (derived from a stable hash of the
    group key + configured base seed) so that resamples are independent across
    different serializers / test cases. Using a constant seed for every group
    makes the CIs artificially correlated.
    """
    arr = np.asarray(values, dtype=float)
    n = len(arr)
    if n == 0:
        return 0.0, 0.0, 0.0
    if n == 1:
        v = float(arr[0])
        return v, v, v

    rng = np.random.default_rng(seed)
    idx_dtype = np.int32 if n < 2_147_483_647 else np.int64
    idx = rng.integers(0, n, size=(iterations, n), dtype=idx_dtype)
    samples = arr[idx]
    if statistic == "median":
        point = float(np.median(arr))
        boot_stats = np.median(samples, axis=1)
    else:
        point = float(arr.mean())
        boot_stats = samples.mean(axis=1)

    alpha = 1.0 - confidence_level
    lo, hi = _linear_percentile_pair(boot_stats, alpha / 2.0, 1.0 - alpha / 2.0)
    return point, lo, hi


def _derive_seed(base_seed: int, *key_parts: Any) -> int:
    """Derive a stable per-group seed from base seed + group identity.

    Ensures bootstrap replicates are independent across (serializer, data, mode, ...)
    while remaining fully reproducible given the same inputs.
    """
    h = hashlib.sha256()
    h.update(str(base_seed).encode("utf-8"))
    for part in key_parts:
        h.update(str(part).encode("utf-8"))
        h.update(b"|")
    digest = int.from_bytes(h.digest()[:8], "little")
    return digest & 0xFFFFFFFF


# ---------------------------------------------------------------------------
# Effect sizes
# ---------------------------------------------------------------------------

def cliffs_delta(x: Sequence[float], y: Sequence[float]) -> float:
    """Cliff's delta: P(x > y) - P(x < y). Range [-1, 1].

    Exact O((n + m) log m) computation via binary search on sorted ``y``.
    Positive => x tends to be larger than y (x is slower if x=times).
    """
    a = np.asarray(x, dtype=float)
    b = np.asarray(y, dtype=float)
    n1, n2 = len(a), len(b)
    if n1 == 0 or n2 == 0:
        return 0.0
    bs = np.sort(b)
    # Count elements of b strictly less than each a[i] (=> a > b)
    # and elements of b <= each a[i] (=> n2 - right is count of b > a, i.e. a < b).
    gt = int(np.searchsorted(bs, a, side="left").sum())
    lt = int((n2 - np.searchsorted(bs, a, side="right")).sum())
    return float((gt - lt) / (n1 * n2))


def cliffs_delta_label(delta: float, thresholds: Optional[Dict[str, float]] = None) -> str:
    thr = thresholds or {"negligible": 0.147, "small": 0.33, "medium": 0.474}
    ad = abs(delta)
    if ad < thr["negligible"]:
        return "negligible"
    if ad < thr["small"]:
        return "small"
    if ad < thr["medium"]:
        return "medium"
    return "large"


def hedges_g(x: Sequence[float], y: Sequence[float]) -> float:
    """Hedges' g (bias-corrected Cohen's d) for two independent samples."""
    a = np.asarray(x, dtype=float)
    b = np.asarray(y, dtype=float)
    n1, n2 = len(a), len(b)
    if n1 < 2 or n2 < 2:
        return 0.0
    m1, m2 = float(a.mean()), float(b.mean())
    s1, s2 = float(a.std(ddof=1)), float(b.std(ddof=1))
    pooled_var = ((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / (n1 + n2 - 2)
    if pooled_var <= 0.0:
        return 0.0
    d = (m1 - m2) / math.sqrt(pooled_var)
    df = n1 + n2 - 2
    if df > 0:
        d *= 1.0 - (3.0 / (4.0 * df - 1.0))
    return float(d)


# ---------------------------------------------------------------------------
# Hypothesis tests
# ---------------------------------------------------------------------------

def _mwu_and_cliffs_delta(
    x: Sequence[float], y: Sequence[float]
) -> Tuple[float, float, float]:
    """Compute (U, two-sided p_value, Cliff's delta) in a single rank pass.

    Algebraic identity: with tie-averaged ranks, U1 = #gt + 0.5*#eq and
    U2 = #lt + 0.5*#eq, so (U1 - U2) / (n1 * n2) == (#gt - #lt) / (n1 * n2)
    == Cliff's delta(x, y) identically.
    """
    a = np.asarray(x, dtype=float)
    b = np.asarray(y, dtype=float)
    n1, n2 = len(a), len(b)
    if n1 == 0 or n2 == 0:
        return 0.0, 1.0, 0.0
    if n1 < 2 or n2 < 2:
        return 0.0, 1.0, cliffs_delta(a, b)

    if _SCIPY_MWU is not None:
        try:
            res = _SCIPY_MWU(a, b, alternative="two-sided", method="asymptotic")
            u1 = float(res.statistic)
            u2 = n1 * n2 - u1
            return u1, float(res.pvalue), float((u1 - u2) / (n1 * n2))
        except Exception:
            pass

    combined = np.concatenate([a, b])
    total_n = n1 + n2
    order = combined.argsort(kind="mergesort")
    sorted_vals = combined[order]

    # Vectorized tie-averaged rank assignment + tie correction sum(t^3 - t)
    edges = np.empty(total_n + 1, dtype=bool)
    edges[0] = True
    edges[-1] = True
    edges[1:-1] = sorted_vals[1:] != sorted_vals[:-1]
    starts = np.flatnonzero(edges)
    counts = np.diff(starts)
    avg_ranks = (starts[:-1] + starts[1:] + 1) * 0.5

    ranks = np.empty(total_n, dtype=float)
    ranks[order] = np.repeat(avg_ranks, counts)

    tie_counts = counts[counts > 1].astype(float)
    tie_sum = float(np.sum(tie_counts * tie_counts * tie_counts - tie_counts)) if len(tie_counts) else 0.0

    r1 = float(ranks[:n1].sum())
    u1 = r1 - n1 * (n1 + 1) * 0.5
    u2 = n1 * n2 - u1
    u = min(u1, u2)
    cd = float((u1 - u2) / (n1 * n2))
    mu = n1 * n2 * 0.5

    var = (n1 * n2 / 12.0) * ((total_n + 1) - tie_sum / (total_n * (total_n - 1)))
    if var <= 0.0:
        return float(u), 1.0, cd
    sigma = math.sqrt(var)
    z = (abs(u - mu) - 0.5) / sigma if sigma > 0.0 else 0.0
    p = math.erfc(abs(z) / math.sqrt(2.0))
    return float(u), float(min(1.0, p)), cd


def mann_whitney_u(x: Sequence[float], y: Sequence[float]) -> Tuple[float, float]:
    """Two-sided Mann-Whitney U with tie correction and continuity correction."""
    u, p, _ = _mwu_and_cliffs_delta(x, y)
    return u, p


def holm_correction(p_values: List[float]) -> List[float]:
    """Holm–Bonferroni step-down adjusted p-values."""
    m = len(p_values)
    if m == 0:
        return []
    indexed = sorted(enumerate(p_values), key=lambda t: t[1])
    adjusted = [0.0] * m
    prev = 0.0
    for rank, (orig_i, p) in enumerate(indexed):
        adj = (m - rank) * p
        adj = max(prev, min(1.0, adj))
        adjusted[orig_i] = adj
        prev = adj
    return adjusted


# ---------------------------------------------------------------------------
# Core aggregation
# ---------------------------------------------------------------------------

def _mad(values: np.ndarray, med: Optional[float] = None) -> float:
    m = float(np.median(values)) if med is None else med
    return float(np.median(np.abs(values - m)))


def _sorted_percentile(sorted_arr: np.ndarray, q: float) -> float:
    """Linear-interpolated percentile on an already-sorted 1D float array."""
    n = len(sorted_arr)
    if n == 1:
        return float(sorted_arr[0])
    pos = (q * 0.01) * (n - 1)
    lo = int(math.floor(pos))
    hi = int(math.ceil(pos))
    if lo == hi:
        return float(sorted_arr[lo])
    return float(sorted_arr[lo] + (pos - lo) * (sorted_arr[hi] - sorted_arr[lo]))


def _summarize_series(
    values: Sequence[float],
    cfg: Dict[str, Any],
    prefix: str,
    group_key: Optional[Tuple] = None,
) -> Dict[str, float]:
    """Compute descriptive + bootstrap stats for one timing series."""
    out: Dict[str, float] = {}
    arr = np.asarray(values, dtype=float)
    n = len(arr)
    if n == 0:
        out[f"{prefix}_mean_ns"] = 0.0
        out[f"{prefix}_median_ns"] = 0.0
        out[f"{prefix}_std_ns"] = 0.0
        out[f"{prefix}_mad_ns"] = 0.0
        out[f"{prefix}_cv"] = 0.0
        out[f"{prefix}_ci_low_ns"] = 0.0
        out[f"{prefix}_ci_high_ns"] = 0.0
        out[f"{prefix}_min_ns"] = 0.0
        out[f"{prefix}_max_ns"] = 0.0
        return out

    sorted_arr = np.sort(arr)
    mean_v = float(arr.mean())
    med_v = _sorted_percentile(sorted_arr, 50.0)
    std_v = float(arr.std(ddof=1)) if n > 1 else 0.0
    mad_v = _mad(arr, med_v)
    cv = std_v / mean_v if mean_v > 0.0 else 0.0

    out[f"{prefix}_mean_ns"] = mean_v
    out[f"{prefix}_median_ns"] = med_v
    out[f"{prefix}_std_ns"] = std_v
    out[f"{prefix}_mad_ns"] = mad_v
    out[f"{prefix}_cv"] = cv
    out[f"{prefix}_min_ns"] = float(sorted_arr[0])
    out[f"{prefix}_max_ns"] = float(sorted_arr[-1])

    percentiles = cfg.get("report_percentiles", [5, 25, 50, 75, 95, 99])
    if percentiles:
        for p in percentiles:
            ip = int(p)
            out[f"{prefix}_p{ip}_ns"] = med_v if ip == 50 else _sorted_percentile(sorted_arr, float(p))

    boot_cfg = cfg.get("bootstrap") or {}
    if boot_cfg.get("enabled", True) and n >= cfg.get("min_samples_for_inference", 5):
        base_seed = int(boot_cfg.get("seed", 42))
        per_group_seed = _derive_seed(base_seed, group_key, prefix) if group_key is not None else base_seed
        _, lo, hi = bootstrap_ci(
            arr,
            iterations=int(boot_cfg.get("iterations", 2000)),
            confidence_level=float(boot_cfg.get("confidence_level", 0.95)),
            seed=per_group_seed,
            statistic="mean",
        )
        out[f"{prefix}_ci_low_ns"] = lo
        out[f"{prefix}_ci_high_ns"] = hi
    else:
        out[f"{prefix}_ci_low_ns"] = mean_v
        out[f"{prefix}_ci_high_ns"] = mean_v

    return out


def compute_statistics(
    records: List[Dict],
    config: Optional[Dict[str, Any]] = None,
    language_hint: Optional[str] = None,
    *,
    pre_sanitized: bool = False,
    group_meta: Optional[Dict[Tuple, Dict[str, int]]] = None,
) -> Dict:
    """Compute aggregate statistics by (serializer, test_data, mode) [+ language].

    By default runs the unified :func:`prepare_analysis_records` pipeline so
    summary tables use one sample population. Pass
    ``pre_sanitized=True`` with already-cleaned records (and optional
    ``group_meta`` from that prepare call) to avoid double-filtering when the
    CLI sanitizes once and fans out to multiple consumers.
    """
    cfg = config or load_stats_config()
    outlier_method = cfg.get("outlier_method", "iqr")

    if pre_sanitized:
        clean = records
        meta = group_meta or {}
    else:
        clean, meta = prepare_analysis_records(
            records, config=cfg, language_hint=language_hint
        )

    stats = defaultdict(lambda: {
        "times_ser": [],
        "times_deser": [],
        "times_total": [],
        "sizes": [],
        "fidelity": [],
        "memory_peak": [],
        "stream_modes": [],
        "language": None,
        "serializer_version": None,
    })

    for r in clean:
        lang = r.get("Language") or language_hint or "unknown"
        key = analysis_group_key(r, lang)
        # Times are already normalized to ns by prepare_analysis_records
        stats[key]["times_ser"].append(float(r["TimeSer"]))
        stats[key]["times_deser"].append(float(r["TimeDeser"]))
        stats[key]["times_total"].append(
            float(r.get("TimeSerAndDeser", r["TimeSer"] + r["TimeDeser"]))
        )
        stats[key]["sizes"].append(float(r["Size"]))
        stats[key]["language"] = lang
        if r.get("SerializerVersion"):
            stats[key]["serializer_version"] = r["SerializerVersion"]
        if r.get("StreamMode"):
            stats[key]["stream_modes"].append(str(r["StreamMode"]).strip())
        if "FidelityScore" in r and r["FidelityScore"] is not None:
            try:
                stats[key]["fidelity"].append(float(r["FidelityScore"]))
            except (TypeError, ValueError):
                pass
        if "MemoryPeakBytes" in r and r["MemoryPeakBytes"] is not None:
            try:
                stats[key]["memory_peak"].append(float(r["MemoryPeakBytes"]))
            except (TypeError, ValueError):
                pass

    # Include groups that were entirely warmup so counters still surface
    for key, m in meta.items():
        if key not in stats and m.get("runs_raw", 0) > 0:
            _ = stats[key]  # create empty bucket
            stats[key]["language"] = key[5]

    total_outliers = 0
    results: Dict = {}

    for key, data in stats.items():
        times_ser = data["times_ser"]
        times_deser = data["times_deser"]
        times_total = data["times_total"]
        m = meta.get(key) or {}
        rem_t = int(m.get("outliers_removed", 0))
        values_clipped = int(m.get("values_clipped", 0))
        warmup_skipped = int(m.get("warmup_skipped", 0))
        runs_raw = int(m.get("runs_raw", len(times_total) + warmup_skipped + rem_t))
        total_outliers += rem_t

        ser_stats = _summarize_series(times_ser, cfg, "ser", group_key=key)
        deser_stats = _summarize_series(times_deser, cfg, "deser", group_key=key)
        total_stats = _summarize_series(times_total, cfg, "total", group_key=key)

        avg_time_total_ns = total_stats["total_mean_ns"]
        avg_ops_per_sec = 1e9 / avg_time_total_ns if avg_time_total_ns > 0 else 0.0
        min_ops = 1e9 / total_stats["total_max_ns"] if total_stats["total_max_ns"] > 0 else 0.0
        max_ops = 1e9 / total_stats["total_min_ns"] if total_stats["total_min_ns"] > 0 else 0.0

        sizes = data["sizes"]
        # key: (serializer, test_data, type_config_hash, instance_count, mode, language)
        entry = {
            "serializer": key[0],
            "test_data": key[1],
            "type_config_hash": key[2] or None,
            "data_type_instance_count": key[3] if key[3] != "" else None,
            "mode": key[4],
            "language": key[5],
            "serializer_version": data["serializer_version"],
            # Backward-compatible primary metrics
            "avg_time_ser_ns": ser_stats["ser_mean_ns"],
            "avg_time_deser_ns": deser_stats["deser_mean_ns"],
            "avg_time_total_ns": avg_time_total_ns,
            "median_size_bytes": float(np.median(sizes)) if sizes else 0.0,
            "avg_ops_per_sec": avg_ops_per_sec,
            "min_ops_per_sec": min_ops,
            "max_ops_per_sec": max_ops,
            "runs": len(times_total),
            "runs_raw": runs_raw,
            "warmup_skipped": warmup_skipped,
            "outliers_removed": rem_t,
            "values_clipped": values_clipped,
            # Extended scientific metrics
            **ser_stats,
            **deser_stats,
            **total_stats,
            "mean_fidelity": float(np.mean(data["fidelity"])) if data["fidelity"] else None,
            "mean_memory_peak_bytes": float(np.mean(data["memory_peak"])) if data["memory_peak"] else None,
            # Retain filtered series for effect-size / A-B (not serialized by default consumers)
            "_times_total_filtered": times_total,
        }
        entry["filter"] = _build_filter_block(
            policy_id=m.get("filter_policy"),
            cfg=cfg,
            entry=entry,
            meta=m,
        )
        label_result_group(entry)
        sms = [s for s in (data.get("stream_modes") or []) if s]
        if sms:
            entry["StreamMode"] = Counter(sms).most_common(1)[0][0]
        results[key] = entry

    # Effect sizes: within (language, test_data, mode) compare each serializer to fastest mean
    if (cfg.get("effect_sizes") or {}).get("enabled", True):
        _attach_effect_sizes(results, cfg)

    total_warmup = sum(int((meta.get(k) or {}).get("warmup_skipped", 0)) for k in meta)
    # Also count from results when meta empty (pre_sanitized without meta)
    if not meta:
        total_warmup = sum(int(e.get("warmup_skipped", 0)) for e in results.values())
    if total_warmup:
        print(f"Skipped {total_warmup} warmup measurements (RepetitionIndex 0)")
    if total_outliers:
        print(f"Removed {total_outliers} outlier measurements ({outlier_method} filter)")
    return results


def config_for_filter_policy(
    base_config: Optional[Dict[str, Any]],
    policy_id: str,
) -> Dict[str, Any]:
    """Return a stats config with outlier settings forced to a named policy."""
    if policy_id not in FILTER_POLICY_SPECS:
        raise ValueError(
            f"Unknown filter policy {policy_id!r}; expected one of {list(FILTER_POLICY_SPECS)}"
        )
    cfg = dict(base_config or load_stats_config())
    spec = FILTER_POLICY_SPECS[policy_id]
    cfg["outlier_method"] = spec["outlier_method"]
    if spec.get("iqr_k") is not None:
        cfg["iqr_k"] = float(spec["iqr_k"])
    return cfg


def filter_policy_catalog() -> Dict[str, Dict[str, Any]]:
    """Public catalog of filter policies (no internal-only fields)."""
    out: Dict[str, Dict[str, Any]] = {}
    for pid, spec in FILTER_POLICY_SPECS.items():
        out[pid] = {
            "id": pid,
            "label": spec["label"],
            "description": spec["description"],
            "outlier_method": spec["outlier_method"],
            "iqr_k": spec.get("iqr_k"),
            "winsorize_percentiles": spec.get("winsorize_percentiles"),
            "paired": spec.get("paired"),
            "min_samples_for_outlier_filter": _DEFAULT_STATS_CFG[
                "min_samples_for_outlier_filter"
            ],
            "exclude_warmup": _DEFAULT_STATS_CFG["exclude_warmup"],
        }
    return out


def _infer_policy_id(cfg: Dict[str, Any]) -> Optional[str]:
    method = str(cfg.get("outlier_method") or "iqr").lower()
    if method == "none":
        return "all"
    if method == "winsorize":
        return "winsorize_5_95"
    if method == "iqr":
        k = float(cfg.get("iqr_k", 1.5))
        if abs(k - 1.5) < 1e-9:
            return "iqr_1.5"
        if abs(k - 3.0) < 1e-9:
            return "iqr_3"
    return None


# Group identity fields shared across filter-policy variants (schema 2.2).
_EXPORT_IDENTITY_KEYS: Tuple[str, ...] = (
    "serializer",
    "test_data",
    "type_config_hash",
    "data_type_instance_count",
    "mode",
    "language",
    "serializer_version",
    "standard",
    "data_set",
)

# Duplicate metric aliases omitted on schema 2.2 export and hydrated client-side.
_EXPORT_OMIT_METRIC_ALIASES: Tuple[str, ...] = (
    "ser_p50_ns",
    "deser_p50_ns",
    "total_p50_ns",
    "ser_mean_ns",
    "deser_mean_ns",
    "total_mean_ns",
)

# Per-group filter keys kept in exported variants (static policy keys live in filter_policies).
_EXPORT_FILTER_KEEP_KEYS: Tuple[str, ...] = (
    "policy",
    "fence_total_low_ns",
    "fence_total_high_ns",
)


def slim_export_variant(
    metrics: Dict[str, Any], *, is_child: bool = False
) -> Dict[str, Any]:
    """Omit duplicate metric aliases and repeated static filter fields for schema 2.2 export."""
    out: Dict[str, Any] = {}
    for k, v in metrics.items():
        if k in _EXPORT_OMIT_METRIC_ALIASES:
            continue
        if is_child and (
            k == "filter"
            or k == "fastest_in_group"
            or str(k).startswith("effect_vs_fastest")
        ):
            continue
        if k == "filter" and isinstance(v, dict):
            v = {
                fk: fv
                for fk, fv in v.items()
                if fk in _EXPORT_FILTER_KEEP_KEYS and fv is not None
            }
        out[k] = v
    return out


def slim_export_groups(groups: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Apply slim_export_variant to every group's variants and optional child variants."""
    for g in groups:
        variants = g.get("variants")
        if isinstance(variants, dict):
            g["variants"] = {
                pid: slim_export_variant(m) if isinstance(m, dict) else m
                for pid, m in variants.items()
            }
        for child in g.get("optional") or []:
            c_vars = child.get("variants")
            if isinstance(c_vars, dict):
                child["variants"] = {
                    pid: slim_export_variant(m, is_child=True)
                    if isinstance(m, dict)
                    else m
                    for pid, m in c_vars.items()
                }
    return groups


def _build_filter_block(
    policy_id: Optional[str],
    cfg: Dict[str, Any],
    entry: Dict[str, Any],
    meta: Dict[str, Any],
    *,
    include_catalog_text: bool = False,
) -> Dict[str, Any]:
    """Provenance block describing how this group's sample was filtered.

    By default omits ``label`` / ``description`` (schema 2.2 recommendation D):
    those live once in ``filter_policies``. Pass ``include_catalog_text=True``
    for in-memory full blocks (e.g. multi_policy before export slim).
    """
    pid = policy_id or _infer_policy_id(cfg)
    spec = FILTER_POLICY_SPECS.get(pid or "", {})
    method = str(cfg.get("outlier_method") or spec.get("outlier_method") or "iqr")
    iqr_k = cfg.get("iqr_k") if method == "iqr" else spec.get("iqr_k")
    winsor = (
        list(spec.get("winsorize_percentiles") or [5.0, 95.0])
        if method == "winsorize"
        else None
    )
    paired = spec.get("paired")
    if paired is None and method == "iqr":
        paired = True
    if method == "winsorize":
        paired = False
    if method == "none":
        paired = None

    block: Dict[str, Any] = {
        "policy": pid,
        "method": method,
        "iqr_k": float(iqr_k) if iqr_k is not None and method == "iqr" else None,
        "winsorize_percentiles": winsor,
        "paired": paired,
        "exclude_warmup": bool(cfg.get("exclude_warmup", True)),
        "min_samples_for_outlier_filter": int(
            cfg.get("min_samples_for_outlier_filter", 10)
        ),
        "runs_raw": int(entry.get("runs_raw") or 0),
        "warmup_skipped": int(entry.get("warmup_skipped") or 0),
        "runs_kept": int(entry.get("runs") or 0),
        "outliers_removed": int(entry.get("outliers_removed") or 0),
        "values_clipped": int(entry.get("values_clipped") or 0),
        "fence_total_low_ns": meta.get("fence_total_low_ns"),
        "fence_total_high_ns": meta.get("fence_total_high_ns"),
        "fence_ser_low_ns": meta.get("fence_ser_low_ns"),
        "fence_ser_high_ns": meta.get("fence_ser_high_ns"),
        "fence_deser_low_ns": meta.get("fence_deser_low_ns"),
        "fence_deser_high_ns": meta.get("fence_deser_high_ns"),
    }
    if include_catalog_text:
        block["label"] = spec.get("label") or method
        block["description"] = spec.get("description")
    return block


def slim_filter_block(filter_block: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Drop catalog-duplicated text from a per-group filter block (rec D)."""
    if not filter_block:
        return filter_block
    if "label" not in filter_block and "description" not in filter_block:
        return filter_block
    return {
        k: v
        for k, v in filter_block.items()
        if k not in ("label", "description")
    }


def public_stats_entry(entry: Dict[str, Any]) -> Dict[str, Any]:
    """Drop private underscore keys for JSON export."""
    return {k: v for k, v in entry.items() if not str(k).startswith("_")}


def _policy_slice_group(
    arr_s: np.ndarray,
    arr_d: np.ndarray,
    arr_t: np.ndarray,
    arr_sz: np.ndarray,
    arr_fid: Optional[np.ndarray],
    arr_mem: Optional[np.ndarray],
    stream_modes: List[str],
    q_s: Optional[np.ndarray],
    q_d: Optional[np.ndarray],
    q_t: Optional[np.ndarray],
    method: str,
    iqr_k: float,
    min_out: int,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, Optional[np.ndarray], Optional[np.ndarray], List[str], Dict[str, Any], Any]:
    """Apply one filter policy to pre-bucketed arrays using precomputed [5, 25, 75, 95] quantiles."""
    n = len(arr_t)
    meta: Dict[str, Any] = {
        "outliers_removed": 0,
        "values_clipped": 0,
        "fence_total_low_ns": None,
        "fence_total_high_ns": None,
        "fence_ser_low_ns": None,
        "fence_ser_high_ns": None,
        "fence_deser_low_ns": None,
        "fence_deser_high_ns": None,
    }
    if method == "none" or n < min_out or q_s is None or q_d is None or q_t is None:
        return arr_s, arr_d, arr_t, arr_sz, arr_fid, arr_mem, stream_modes, meta, "all"

    if method == "winsorize":
        lo_s, hi_s = float(q_s[0]), float(q_s[3])
        lo_d, hi_d = float(q_d[0]), float(q_d[3])
        lo_t, hi_t = float(q_t[0]), float(q_t[3])
        s_c = np.clip(arr_s, lo_s, hi_s)
        d_c = np.clip(arr_d, lo_d, hi_d)
        t_c = np.clip(arr_t, lo_t, hi_t)
        clipped = int(np.count_nonzero((arr_s != s_c) | (arr_d != d_c) | (arr_t != t_c)))
        meta["values_clipped"] = clipped
        meta["fence_ser_low_ns"], meta["fence_ser_high_ns"] = lo_s, hi_s
        meta["fence_deser_low_ns"], meta["fence_deser_high_ns"] = lo_d, hi_d
        meta["fence_total_low_ns"], meta["fence_total_high_ns"] = lo_t, hi_t
        cache_key = "all" if clipped == 0 else "winsorize"
        return s_c, d_c, t_c, arr_sz, arr_fid, arr_mem, stream_modes, meta, cache_key

    # Paired Tukey IQR using precomputed (q25, q75) = (q[1], q[2])
    def _one_mask(arr: np.ndarray, q: np.ndarray) -> Tuple[Optional[float], Optional[float], np.ndarray]:
        iqr = float(q[2] - q[1])
        if iqr == 0.0:
            return None, None, np.ones(n, dtype=bool)
        lo = float(q[1]) - iqr_k * iqr
        hi = float(q[2]) + iqr_k * iqr
        m = (arr >= lo) & (arr <= hi)
        if not m.any():
            return lo, hi, np.ones(n, dtype=bool)
        return lo, hi, m

    lo_s, hi_s, m_s = _one_mask(arr_s, q_s)
    lo_d, hi_d, m_d = _one_mask(arr_d, q_d)
    lo_t, hi_t, m_t = _one_mask(arr_t, q_t)
    meta["fence_ser_low_ns"], meta["fence_ser_high_ns"] = lo_s, hi_s
    meta["fence_deser_low_ns"], meta["fence_deser_high_ns"] = lo_d, hi_d
    meta["fence_total_low_ns"], meta["fence_total_high_ns"] = lo_t, hi_t

    mask = m_s & m_d & m_t
    if not mask.any():
        return arr_s, arr_d, arr_t, arr_sz, arr_fid, arr_mem, stream_modes, meta, "all"

    rem = int(n - int(mask.sum()))
    meta["outliers_removed"] = rem
    if rem == 0:
        return arr_s, arr_d, arr_t, arr_sz, arr_fid, arr_mem, stream_modes, meta, "all"

    sub_sm = [sm for sm, keep in zip(stream_modes, mask) if keep] if stream_modes else stream_modes
    sub_fid = arr_fid[mask] if arr_fid is not None else None
    sub_mem = arr_mem[mask] if arr_mem is not None else None
    return (
        arr_s[mask],
        arr_d[mask],
        arr_t[mask],
        arr_sz[mask],
        sub_fid,
        sub_mem,
        sub_sm,
        meta,
        mask.tobytes(),
    )


def compute_statistics_multi_policy(
    records: List[Dict],
    config: Optional[Dict[str, Any]] = None,
    language_hint: Optional[str] = None,
    policies: Optional[Sequence[str]] = None,
) -> Dict[str, Dict]:
    """Compute full stats under each named filter policy in a single bucketed pass.

    Returns ``{policy_id: {group_key: entry}}``. Each entry includes a
    ``filter`` provenance block. Effect sizes are recomputed per policy
    (comparisons only among groups sharing that sample set).
    """
    base = config or load_stats_config()
    policy_ids = list(policies) if policies is not None else list(FILTER_POLICY_IDS)
    exclude_warmup = base.get("exclude_warmup", True)
    min_out = int(base.get("min_samples_for_outlier_filter", 10))
    need_quantiles = any(
        FILTER_POLICY_SPECS[pid]["outlier_method"] in ("iqr", "winsorize")
        for pid in policy_ids
        if pid in FILTER_POLICY_SPECS
    )

    scale_by_lang: Dict[str, float] = {}

    def _scale_for(lang: str) -> float:
        s = scale_by_lang.get(lang)
        if s is None:
            s = resolve_time_scale_to_ns(lang or None)
            scale_by_lang[lang] = s
        return s

    # Single bucket pass over raw records (no row-dict copying or re-bucketing).
    buckets: Dict[Tuple, Dict[str, Any]] = {}
    for r in records:
        lang = (r.get("Language") or language_hint or "unknown") or "unknown"
        key = analysis_group_key(r, lang)
        b = buckets.get(key)
        if b is None:
            b = {
                "ser": [],
                "deser": [],
                "total": [],
                "sizes": [],
                "fidelity": [],
                "memory_peak": [],
                "stream_modes": [],
                "version": None,
                "runs_raw": 0,
                "warmup_skipped": 0,
            }
            buckets[key] = b
        b["runs_raw"] += 1
        if exclude_warmup and r.get("RepetitionIndex", 0) == 0:
            b["warmup_skipped"] += 1
            continue

        scale = _scale_for(lang)
        ts = float(r["TimeSer"]) * scale
        td = float(r["TimeDeser"]) * scale
        raw_tot = r.get("TimeSerAndDeser")
        tt = float(raw_tot) * scale if raw_tot is not None else (ts + td)
        b["ser"].append(ts)
        b["deser"].append(td)
        b["total"].append(tt)
        b["sizes"].append(float(r["Size"]))
        if r.get("SerializerVersion"):
            b["version"] = r["SerializerVersion"]
        sm = r.get("StreamMode")
        b["stream_modes"].append(str(sm).strip() if sm else "")
        fid = r.get("FidelityScore")
        if fid is not None:
            try:
                b["fidelity"].append(float(fid))
            except (TypeError, ValueError):
                pass
        mem = r.get("MemoryPeakBytes")
        if mem is not None:
            try:
                b["memory_peak"].append(float(mem))
            except (TypeError, ValueError):
                pass

    # Preconvert each group once to NumPy arrays + [5, 25, 75, 95] quantiles.
    prepped: Dict[Tuple, Tuple[Any, ...]] = {}
    for key, b in buckets.items():
        arr_s = np.asarray(b["ser"], dtype=float)
        arr_d = np.asarray(b["deser"], dtype=float)
        arr_t = np.asarray(b["total"], dtype=float)
        arr_sz = np.asarray(b["sizes"], dtype=float)
        n = len(arr_t)
        arr_fid = np.asarray(b["fidelity"], dtype=float) if len(b["fidelity"]) == n and n > 0 else None
        arr_mem = np.asarray(b["memory_peak"], dtype=float) if len(b["memory_peak"]) == n and n > 0 else None
        fid_raw = b["fidelity"] if arr_fid is None else None
        mem_raw = b["memory_peak"] if arr_mem is None else None
        if need_quantiles and n >= min_out:
            q_s = np.percentile(arr_s, [5.0, 25.0, 75.0, 95.0])
            q_d = np.percentile(arr_d, [5.0, 25.0, 75.0, 95.0])
            q_t = np.percentile(arr_t, [5.0, 25.0, 75.0, 95.0])
        else:
            q_s = q_d = q_t = None
        prepped[key] = (
            arr_s, arr_d, arr_t, arr_sz, arr_fid, arr_mem, fid_raw, mem_raw,
            b["stream_modes"], b["version"], b["runs_raw"], b["warmup_skipped"],
            q_s, q_d, q_t,
        )

    # Cache series summaries across policies when a group's kept sample is identical.
    summary_cache: Dict[Tuple[Tuple, Any], Tuple[Dict[str, float], Dict[str, float], Dict[str, float]]] = {}
    policy_cfgs = {pid: config_for_filter_policy(base, pid) for pid in policy_ids}
    result: Dict[str, Dict] = {}

    for pid in policy_ids:
        cfg = policy_cfgs[pid]
        method = str(cfg.get("outlier_method", "iqr"))
        iqr_k = float(cfg.get("iqr_k", 1.5))
        stats: Dict[Tuple, Dict[str, Any]] = {}
        total_outliers = 0
        total_warmup = 0

        for key, tup in prepped.items():
            (
                arr_s, arr_d, arr_t, arr_sz, arr_fid, arr_mem, fid_raw, mem_raw,
                stream_modes, version, runs_raw, warmup_skipped, q_s, q_d, q_t,
            ) = tup
            total_warmup += warmup_skipped

            s_f, d_f, t_f, sz_f, fid_f, mem_f, sm_f, pmeta, mask_key = _policy_slice_group(
                arr_s, arr_d, arr_t, arr_sz, arr_fid, arr_mem, stream_modes,
                q_s, q_d, q_t, method, iqr_k, min_out,
            )
            rem_t = int(pmeta["outliers_removed"])
            values_clipped = int(pmeta["values_clipped"])
            total_outliers += rem_t

            ckey = (key, mask_key)
            cached_sum = summary_cache.get(ckey)
            if cached_sum is None:
                cached_sum = (
                    _summarize_series(s_f, cfg, "ser", group_key=key),
                    _summarize_series(d_f, cfg, "deser", group_key=key),
                    _summarize_series(t_f, cfg, "total", group_key=key),
                )
                summary_cache[ckey] = cached_sum
            ser_stats, deser_stats, total_stats = cached_sum

            avg_time_total_ns = total_stats["total_mean_ns"]
            avg_ops_per_sec = 1e9 / avg_time_total_ns if avg_time_total_ns > 0 else 0.0
            min_ops = 1e9 / total_stats["total_max_ns"] if total_stats["total_max_ns"] > 0 else 0.0
            max_ops = 1e9 / total_stats["total_min_ns"] if total_stats["total_min_ns"] > 0 else 0.0

            if fid_f is not None and len(fid_f) > 0:
                mean_fid = float(fid_f.mean())
            elif fid_raw:
                mean_fid = float(np.mean(fid_raw))
            else:
                mean_fid = None

            if mem_f is not None and len(mem_f) > 0:
                mean_mem = float(mem_f.mean())
            elif mem_raw:
                mean_mem = float(np.mean(mem_raw))
            else:
                mean_mem = None

            entry: Dict[str, Any] = {
                "serializer": key[0],
                "test_data": key[1],
                "type_config_hash": key[2] or None,
                "data_type_instance_count": key[3] if key[3] != "" else None,
                "mode": key[4],
                "language": key[5],
                "serializer_version": version,
                "avg_time_ser_ns": ser_stats["ser_mean_ns"],
                "avg_time_deser_ns": deser_stats["deser_mean_ns"],
                "avg_time_total_ns": avg_time_total_ns,
                "median_size_bytes": float(np.median(sz_f)) if len(sz_f) else 0.0,
                "avg_ops_per_sec": avg_ops_per_sec,
                "min_ops_per_sec": min_ops,
                "max_ops_per_sec": max_ops,
                "runs": len(t_f),
                "runs_raw": runs_raw,
                "warmup_skipped": warmup_skipped,
                "outliers_removed": rem_t,
                "values_clipped": values_clipped,
                **ser_stats,
                **deser_stats,
                **total_stats,
                "mean_fidelity": mean_fid,
                "mean_memory_peak_bytes": mean_mem,
                "_times_total_filtered": t_f.tolist(),
            }
            entry["filter"] = _build_filter_block(
                policy_id=pid,
                cfg=cfg,
                entry=entry,
                meta=pmeta,
            )
            label_result_group(entry)
            sms = [s for s in sm_f if s]
            if sms:
                entry["StreamMode"] = Counter(sms).most_common(1)[0][0]
            stats[key] = entry

        if (cfg.get("effect_sizes") or {}).get("enabled", True):
            _attach_effect_sizes(stats, cfg)
        if total_warmup:
            print(f"Skipped {total_warmup} warmup measurements (RepetitionIndex 0)")
        if total_outliers:
            print(f"Removed {total_outliers} outlier measurements ({method} filter)")
        result[pid] = stats

    return result


def _js_round(value: float) -> int:
    """Math.round: half rounds toward +infinity."""
    return math.floor(value + 0.5)


def _sig_tick(value: float, sig: int = 3) -> int:
    """The integer formatSig rounds to before it prints."""
    if not math.isfinite(value) or value == 0.0:
        return 0
    if value < 0.0:
        absolute = -value
        order = math.floor(math.log10(absolute))
        return -math.floor(absolute * (10 ** (sig - 1 - order)) + 0.5)
    order = math.floor(math.log10(value))
    return math.floor(value * (10 ** (sig - 1 - order)) + 0.5)


def _same_published_display(original: float, published: float) -> bool:
    """Table text uses 3 significant digits, or an integer for counts and sizes.

    Latency is shown in ns, µs, or ms, so the rounded value has to survive
    dividing by 1, 1e3, and 1e6.
    """
    if math.floor(original + 0.5) != math.floor(published + 0.5):
        return False
    return (
        _sig_tick(original) == _sig_tick(published)
        and _sig_tick(original / 1e3) == _sig_tick(published / 1e3)
        and _sig_tick(original / 1e6) == _sig_tick(published / 1e6)
    )


_SAFE_INT_LIMIT = float(2**53)


def _display_sig(value: float) -> Tuple[int, int, int, int]:
    return (
        math.floor(value + 0.5),
        _sig_tick(value),
        _sig_tick(value / 1e3),
        _sig_tick(value / 1e6),
    )


def round_published_number_once(value: float) -> int | float:
    """One coarsening step. May not be stable if the step is fed back in."""
    if value.is_integer() and -_SAFE_INT_LIMIT < value < _SAFE_INT_LIMIT:
        return int(value)
    orig_sig = _display_sig(value)
    as_int = orig_sig[0]
    if _display_sig(float(as_int)) == orig_sig:
        return as_int
    for digits in (4, 5, 6, 7, 8):
        rounded = float(f"{value:.{digits}g}")
        if _display_sig(rounded) == orig_sig:
            if rounded.is_integer() and -_SAFE_INT_LIMIT < rounded < _SAFE_INT_LIMIT:
                return int(rounded)
            return rounded
    return value


def round_published_number(value: Any) -> Any:
    """Shorten one metric without changing the dashboard cell text.

    Means and confidence limits are binary fractions of integer nanoseconds.
    The tables show three significant digits. Counts and sizes show as integers.
    """
    t = type(value)
    if t is not float:
        if t is bool or isinstance(value, np.bool_):
            return value
        if isinstance(value, np.floating):
            value = float(value)
        else:
            return value
    if not math.isfinite(value):
        return value
    if value.is_integer() and -_SAFE_INT_LIMIT < value < _SAFE_INT_LIMIT:
        return int(value)

    orig_sig = _display_sig(value)
    as_int = orig_sig[0]
    if _display_sig(float(as_int)) == orig_sig:
        return as_int

    for digits in (4, 5, 6, 7, 8):
        rounded = float(f"{value:.{digits}g}")
        if _display_sig(rounded) != orig_sig:
            continue
        stored: int | float = (
            int(rounded)
            if rounded.is_integer() and -_SAFE_INT_LIMIT < rounded < _SAFE_INT_LIMIT
            else rounded
        )
        # Ensure idempotence: a second pass must not shorten stored further.
        stored_f = float(stored)
        again = round_published_number_once(stored_f)
        if isinstance(again, float) and again.is_integer() and -_SAFE_INT_LIMIT < again < _SAFE_INT_LIMIT:
            again = int(again)
        if again == stored:
            return stored
    return value


def round_published_tree(value: Any) -> Any:
    """Round every finite float in a stats document. Leave strings and ints."""
    t = type(value)
    if t is float:
        return round_published_number(value)
    if t is dict:
        return {key: round_published_tree(item) for key, item in value.items()}
    if t is list:
        return [round_published_tree(item) for item in value]
    if isinstance(value, np.floating):
        return round_published_number(float(value))
    return value


def build_stats_export_payload(
    by_policy: Dict[str, Dict],
    language: str,
    default_policy: str = DEFAULT_FILTER_POLICY,
    generated: Optional[str] = None,
) -> Dict[str, Any]:
    """Assemble schema **2.2** compact multi-policy stats export.

    Size reductions vs 2.1:
    - **B** no duplicate flat ``groups`` list equal to default policy
    - **C** identity once + ``variants`` per policy (no ``groups_by_policy`` blow-up)
    - **D** filter blocks omit catalog ``label``/``description``
    - metric floats are shortened to the precision the dashboard prints
    - Pareto fronts omitted (dashboard recomputes from metrics)

    Dashboard expands variants client-side. Prefer publishing as
    ``stats_<lang>_latest.json.gz`` (recommendation A).
    """
    import datetime as _dt

    if default_policy not in by_policy and by_policy:
        default_policy = next(iter(by_policy))

    # Preserve policy order: FILTER_POLICY_IDS first, then any extras
    policy_order: List[str] = [p for p in FILTER_POLICY_IDS if p in by_policy]
    for p in by_policy:
        if p not in policy_order:
            policy_order.append(p)

    # Union of group keys across policies (stable sort for determinism)
    all_keys: List[Any] = sorted(
        {k for stats in by_policy.values() for k in stats.keys()},
        key=lambda k: tuple(str(x) for x in (k if isinstance(k, tuple) else (k,))),
    )

    catalog = filter_policy_catalog()
    slim_groups: List[Dict[str, Any]] = []

    for key in all_keys:
        # Identity from first available policy entry
        base_pub: Optional[Dict[str, Any]] = None
        for pid in policy_order:
            if key in by_policy[pid]:
                base_pub = public_stats_entry(by_policy[pid][key])
                break
        if not base_pub:
            continue

        identity: Dict[str, Any] = {
            k: base_pub.get(k) for k in _EXPORT_IDENTITY_KEYS
        }
        if base_pub.get("StreamMode") is not None:
            identity["StreamMode"] = base_pub.get("StreamMode")

        variants: Dict[str, Dict[str, Any]] = {}
        for pid in policy_order:
            if key not in by_policy[pid]:
                continue
            pub = public_stats_entry(by_policy[pid][key])
            metrics = {
                k: v
                for k, v in pub.items()
                if k not in _EXPORT_IDENTITY_KEYS and k != "StreamMode"
            }
            if isinstance(metrics.get("filter"), dict):
                metrics["filter"] = slim_filter_block(metrics["filter"])
            variants[pid] = metrics

            # Refresh catalog min_samples / warmup from first seen filter
            fb = metrics.get("filter") or {}
            if pid in catalog:
                if fb.get("min_samples_for_outlier_filter") is not None:
                    catalog[pid]["min_samples_for_outlier_filter"] = fb[
                        "min_samples_for_outlier_filter"
                    ]
                if fb.get("exclude_warmup") is not None:
                    catalog[pid]["exclude_warmup"] = fb["exclude_warmup"]

        slim_groups.append({**identity, "variants": variants})

    from benchmark_analysis.fold_io import fold_io_groups

    slim_groups = slim_export_groups(fold_io_groups(slim_groups))

    missing = [
        f"{g.get('language')}/{g.get('serializer')}"
        for g in slim_groups
        if not g.get("standard")
    ]
    if missing:
        from benchmark_analysis.dimensions import DimensionError

        sample = ", ".join(missing[:8])
        raise DimensionError(
            f"{len(missing)} groups have no compliance standard ({sample})"
        )

    return {
        "schema_version": "2.2",
        "generated": generated or _dt.datetime.now().isoformat(),
        "language": language,
        "default_filter_policy": default_policy,
        "filter_policies": catalog,
        "questions": {
            "Q1": "How fast?",
            "Q2": "How compact?",
            "Q3": "How stable?",
            "Q4": "Under which workloads does it win?",
        },
        "groups": round_published_tree(slim_groups),
    }


def _attach_effect_sizes(results: Dict, cfg: Dict[str, Any]) -> None:
    """Attach effect size + MWU vs fastest in same (lang, data, instance, mode) group.

    Multiplicity: Holm correction is applied **within each group only**.
    Multi-way Results treat these as exploratory; see methodology.
    """
    eff = cfg.get("effect_sizes") or {}
    thr = eff.get("cliffs_delta_thresholds")
    vs = eff.get("vs_fastest") or {}
    ref_mode = str(vs.get("reference") or "median").strip().lower()
    mcc = str(vs.get("multiple_comparison") or "holm").strip().lower()
    ht = cfg.get("hypothesis_tests") or {}
    alpha = float(ht.get("alpha", 0.05))
    run_test = bool(ht.get("enabled", True)) and str(vs.get("test") or "mann_whitney_u") == "mann_whitney_u"

    groups: Dict[Tuple, List[Any]] = defaultdict(list)
    for key, entry in results.items():
        gkey = (
            entry["language"],
            entry["test_data"],
            entry.get("type_config_hash"),
            entry.get("data_type_instance_count"),
            entry["mode"],
        )
        groups[gkey].append((key, entry))

    def _ref_score(entry: Dict[str, Any]) -> float:
        if ref_mode == "median":
            v = entry.get("total_median_ns")
            if v is not None and v == v:  # not NaN
                return float(v)
        return float(entry.get("avg_time_total_ns") or float("inf"))

    for gkey, items in groups.items():
        if len(items) < 2:
            for _, entry in items:
                entry["effect_vs_fastest_cliffs_delta"] = 0.0
                entry["effect_vs_fastest_cliffs_label"] = "reference"
                entry["effect_vs_fastest_hedges_g"] = 0.0
                entry["effect_vs_fastest_p_value"] = None
                entry["effect_vs_fastest_p_value_holm"] = None
                entry["effect_vs_fastest_significant_holm"] = None
                entry["fastest_in_group"] = entry["serializer"]
                entry["effect_vs_fastest_exploratory"] = True
            continue

        fastest_key, fastest_entry = min(items, key=lambda t: _ref_score(t[1]))
        fast_times = fastest_entry.get("_times_total_filtered") or []

        # Collect MWU p-values + Cliff's delta together in one rank pass per peer
        non_ref: List[Tuple[Any, Dict[str, Any], float]] = []
        raw_ps: List[float] = []
        for key, entry in items:
            if key == fastest_key:
                continue
            mine = entry.get("_times_total_filtered") or []
            p = 1.0
            if mine and fast_times:
                if run_test and len(mine) >= 2 and len(fast_times) >= 2:
                    _u, p, cd = _mwu_and_cliffs_delta(mine, fast_times)
                else:
                    cd = cliffs_delta(mine, fast_times)
            else:
                cd = 0.0
            raw_ps.append(float(p))
            non_ref.append((key, entry, cd))

        if mcc == "holm" and raw_ps:
            adj_ps = holm_correction(raw_ps)
        else:
            adj_ps = list(raw_ps)

        for (key, entry, cd), p_raw, p_adj in zip(non_ref, raw_ps, adj_ps):
            entry["fastest_in_group"] = fastest_entry["serializer"]
            entry["effect_vs_fastest_exploratory"] = True
            mine = entry.get("_times_total_filtered") or []
            hg = hedges_g(mine, fast_times) if mine and fast_times else 0.0
            entry["effect_vs_fastest_cliffs_delta"] = cd
            entry["effect_vs_fastest_cliffs_label"] = cliffs_delta_label(cd, thr)
            entry["effect_vs_fastest_hedges_g"] = hg
            if run_test and len(mine) >= 2 and len(fast_times) >= 2:
                entry["effect_vs_fastest_p_value"] = p_raw
                entry["effect_vs_fastest_p_value_holm"] = p_adj
                entry["effect_vs_fastest_significant_holm"] = bool(p_adj < alpha)
            else:
                entry["effect_vs_fastest_p_value"] = None
                entry["effect_vs_fastest_p_value_holm"] = None
                entry["effect_vs_fastest_significant_holm"] = None

        fastest_entry["fastest_in_group"] = fastest_entry["serializer"]
        fastest_entry["effect_vs_fastest_cliffs_delta"] = 0.0
        fastest_entry["effect_vs_fastest_cliffs_label"] = "reference"
        fastest_entry["effect_vs_fastest_hedges_g"] = 0.0
        fastest_entry["effect_vs_fastest_p_value"] = None
        fastest_entry["effect_vs_fastest_p_value_holm"] = None
        fastest_entry["effect_vs_fastest_significant_holm"] = None
        fastest_entry["effect_vs_fastest_exploratory"] = True


def compare_versions(
    stats_a: Dict,
    stats_b: Dict,
    config: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Compare two result sets (e.g., serializer v1 vs v2) with Mann-Whitney + effect sizes.

    Keys are matched on (serializer, test_data, mode, language).
    """
    cfg = config or load_stats_config()
    ht = cfg.get("hypothesis_tests") or {}
    alpha = float(ht.get("alpha", 0.05))
    comparisons: List[Dict[str, Any]] = []
    p_vals: List[float] = []

    common_keys = set(stats_a.keys()) & set(stats_b.keys())
    for key in sorted(common_keys, key=str):
        a, b = stats_a[key], stats_b[key]
        ta = a.get("_times_total_filtered") or []
        tb = b.get("_times_total_filtered") or []
        if len(ta) < 2 or len(tb) < 2:
            continue
        u, p, cd = _mwu_and_cliffs_delta(ta, tb)
        hg = hedges_g(ta, tb)
        ratio = (a["avg_time_total_ns"] / b["avg_time_total_ns"]) if b["avg_time_total_ns"] else float("inf")
        rec = {
            "key": key,
            "serializer": a["serializer"],
            "test_data": a["test_data"],
            "mode": a["mode"],
            "language": a.get("language"),
            "mean_a_ns": a["avg_time_total_ns"],
            "mean_b_ns": b["avg_time_total_ns"],
            "ratio_a_over_b": ratio,
            "pct_change": (ratio - 1.0) * 100.0 if ratio != float("inf") else None,
            "mann_whitney_u": u,
            "p_value": p,
            "cliffs_delta": cd,
            "cliffs_label": cliffs_delta_label(cd, (cfg.get("effect_sizes") or {}).get("cliffs_delta_thresholds")),
            "hedges_g": hg,
            "significant": p < alpha,
        }
        comparisons.append(rec)
        p_vals.append(p)

    if ht.get("multiple_comparison_correction") == "holm" and p_vals:
        adjusted = holm_correction(p_vals)
        for rec, adj in zip(comparisons, adjusted):
            rec["p_value_holm"] = adj
            rec["significant_holm"] = adj < alpha

    return comparisons


