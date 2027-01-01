"""Load and query the monorepo master config: config/benchmark_config.yaml.

This is the preferred source of truth for modes, languages, paths, statistics,
regression gates, and reproducibility settings. Callers should prefer helpers
here over hard-coded language lists or repetition counts.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Built-in aliases always available even if config is missing.
_BUILTIN_ALIASES: Dict[str, str] = {
    "py": "python",
    "cs": "csharp",
    "c#": "csharp",
    "c-sharp": "csharp",
    "js": "javascript",
    "node": "javascript",
    "golang": "go",
    "jdk": "java",
    "jvm": "java",
    "kt": "kotlin",
    "c++": "cpp",
    "cxx": "cpp",
    "cplusplus": "cpp",
}


def repo_root(start: Optional[Path] = None) -> Path:
    """Walk up from *start* (or this file) to the directory that owns the master config."""
    here = (start or Path(__file__)).resolve()
    for p in [here, *here.parents]:
        if (p / "config" / "benchmark_config.yaml").is_file():
            return p
    return Path(".").resolve()


def default_config_path(start: Optional[Path] = None) -> Path:
    return repo_root(start) / "config" / "benchmark_config.yaml"


def load_yaml(path: str | Path) -> Any:
    """Parse a YAML file using PyYAML's C loader when available."""
    import yaml  # type: ignore

    loader = getattr(yaml, "CSafeLoader", yaml.SafeLoader)
    with open(path, encoding="utf-8") as f:
        return yaml.load(f, Loader=loader)


@lru_cache(maxsize=4)
def _load_raw(path_str: str) -> Dict[str, Any]:
    path = Path(path_str)
    if not path.is_file():
        return {}
    try:
        data = load_yaml(path) or {}
    except ImportError:
        return {}
    return data if isinstance(data, dict) else {}


def load_master_config(config_path: Optional[str | Path] = None) -> Dict[str, Any]:
    """Return the full master YAML as a dict (empty if missing / unreadable)."""
    path = Path(config_path) if config_path else default_config_path()
    return dict(_load_raw(str(path.resolve())))


def clear_config_cache() -> None:
    """Test helper: drop cached YAML loads."""
    _load_raw.cache_clear()


def dig(data: Dict[str, Any], dotted: str, default: Any = None) -> Any:
    """Resolve a dotted key path, e.g. ``modes.smoke.repetitions``."""
    cur: Any = data
    for part in dotted.split("."):
        if not isinstance(cur, dict) or part not in cur:
            return default
        cur = cur[part]
    return cur


def mode_repetitions(mode: str, config_path: Optional[str | Path] = None) -> int:
    """Repetitions for a named run mode (smoke | all-single | full | research)."""
    cfg = load_master_config(config_path)
    reps = dig(cfg, f"modes.{mode}.repetitions")
    if reps is None:
        # Fallback defaults matching historical hard-coded values
        return {"smoke": 2, "all-single": 10, "full": 100, "research": 500}.get(mode, 10)
    return int(reps)


def random_seed(config_path: Optional[str | Path] = None) -> int:
    cfg = load_master_config(config_path)
    seed = dig(cfg, "reproducibility.random_seed", 42)
    return int(seed)


def data_sets(config_path: Optional[str | Path] = None) -> List[Dict[str, Any]]:
    """Data Set dimension from the master config, in publication order.

    Each row has ``id``, ``types``, and ``run_config``. ``smoke_run_config``
    is present when that set has a smoke file.
    """
    cfg = load_master_config(config_path)
    raw = cfg.get("data_sets")
    if not isinstance(raw, list):
        return []
    return [row for row in raw if isinstance(row, dict)]


def data_set_types(
    set_id: str,
    config_path: Optional[str | Path] = None,
) -> Tuple[str, ...]:
    """Ordered type ids for one named data set from ``data_sets``."""
    for row in data_sets(config_path):
        if row.get("id") == set_id:
            types = row.get("types") or []
            return tuple(str(t) for t in types if t)
    return ()


def all_data_set_types(config_path: Optional[str | Path] = None) -> Tuple[str, ...]:
    """All configured data type ids in publication data-set order."""
    out: List[str] = []
    for row in data_sets(config_path):
        for t in row.get("types") or []:
            if t:
                out.append(str(t))
    return tuple(out)


def logs_root(config_path: Optional[str | Path] = None) -> Path:
    cfg = load_master_config(config_path)
    root = repo_root()
    rel = dig(cfg, "paths.logs_root", "logs")
    p = Path(rel)
    return p if p.is_absolute() else root / p


def reports_root(config_path: Optional[str | Path] = None) -> Path:
    cfg = load_master_config(config_path)
    root = repo_root()
    rel = dig(cfg, "paths.reports_root", "reports")
    p = Path(rel)
    return p if p.is_absolute() else root / p


def baseline_path(config_path: Optional[str | Path] = None) -> Path:
    cfg = load_master_config(config_path)
    root = repo_root()
    rel = dig(cfg, "paths.baseline_filename", "reports/baseline.json")
    p = Path(rel)
    return p if p.is_absolute() else root / p


def regression_threshold(config_path: Optional[str | Path] = None) -> float:
    cfg = load_master_config(config_path)
    return float(dig(cfg, "regression.threshold_percent", 10.0))


def regression_config(config_path: Optional[str | Path] = None) -> Dict[str, Any]:
    """Full ``regression:`` block with defaults (see regression.load_regression_config)."""
    from .regression import load_regression_config

    return load_regression_config(str(config_path) if config_path else None)


def language_entries(config_path: Optional[str | Path] = None) -> Dict[str, Dict[str, Any]]:
    """Map language id -> language block from ``languages:``."""
    cfg = load_master_config(config_path)
    langs = cfg.get("languages") or {}
    return {str(k): (v if isinstance(v, dict) else {}) for k, v in langs.items()}


def known_language_ids(config_path: Optional[str | Path] = None) -> Tuple[str, ...]:
    """All language ids registered under ``languages:`` (enabled or not)."""
    entries = language_entries(config_path)
    if entries:
        return tuple(sorted(entries.keys()))
    return ("csharp", "python", "rust", "c", "javascript", "go", "java", "kotlin", "php", "cpp", "swift", "zig", "mojo", "fortran", "blood", "rattle")


def enabled_languages(config_path: Optional[str | Path] = None) -> List[Dict[str, Any]]:
    """Enabled language benchmark-runner descriptors for orchestration.

    Each item: ``{id, display_name, runner_dir, runner_script, log_dir, ...}``.
    Preserves ``languages:`` declaration order (or ``paths.language_log_dirs``
    when an older custom config supplies it).
    """
    entries = language_entries(config_path)
    out: List[Dict[str, Any]] = []
    for lang_id, block in entries.items():
        if not block.get("enabled", True):
            continue
        item = dict(block)
        item["id"] = lang_id
        item.setdefault("runner_dir", lang_id)
        item.setdefault("runner_script", "scripts/run-benchmarks.sh")
        item.setdefault("log_dir", f"logs/{lang_id}")
        item.setdefault("display_name", lang_id)
        out.append(item)
    cfg = load_master_config(config_path)
    order = list((cfg.get("paths") or {}).get("language_log_dirs") or {})
    if order:
        rank = {k: i for i, k in enumerate(order)}
        out.sort(key=lambda x: (rank.get(x["id"], 999), x["id"]))
    return out


def language_aliases(config_path: Optional[str | Path] = None) -> Dict[str, str]:
    """Map alias / id -> canonical language id."""
    aliases = dict(_BUILTIN_ALIASES)
    entries = language_entries(config_path)
    ids = tuple(sorted(entries.keys())) if entries else known_language_ids(config_path)
    for lang_id in ids:
        aliases[lang_id] = lang_id
        aliases[lang_id.lower()] = lang_id
        block = entries.get(lang_id) or {}
        dn = str(block.get("display_name") or "").strip().lower()
        if dn:
            aliases[dn] = lang_id
            aliases[dn.replace(" ", "")] = lang_id
            aliases[dn.replace(" ", "-")] = lang_id
    return aliases


def infer_language_from_path(
    filepath: str | Path,
    config_path: Optional[str | Path] = None,
) -> Optional[str]:
    """Extract canonical language id from a path (e.g. ``logs/rust/…`` -> ``rust``).

    Checks exact path segments first (preferring longer/more-specific names like
    ``cpp``/``c-sharp`` before ``c``) so words like ``compat`` never match ``c``.
    """
    norm = str(filepath).replace("\\", "/").lower()
    parts = [p for p in norm.split("/") if p]
    if not parts:
        return None
    aliases = language_aliases(config_path)
    # Check directory segments (excluding filename) in reverse so the innermost
    # directory wins (e.g. /repo/c-sharp/logs/csharp/x.csv -> csharp), preferring
    # multi-char tokens before bare "c".
    dir_parts = parts[:-1]
    for seg in reversed(dir_parts):
        if len(seg) > 1 and seg in aliases:
            return aliases[seg]
    for seg in reversed(dir_parts):
        if seg in aliases:
            return aliases[seg]
    # Stem fallback (e.g. rust.csv or /c.csv)
    stem = parts[-1].rsplit(".", 1)[0]
    if stem in aliases:
        return aliases[stem]
    return None


def language_log_dir(lang_id: str, config_path: Optional[str | Path] = None) -> Path:
    """Absolute path to a language's log directory."""
    cfg = load_master_config(config_path)
    root = repo_root()
    mapped = (cfg.get("paths") or {}).get("language_log_dirs") or {}
    if lang_id in mapped:
        rel = mapped[lang_id]
    else:
        block = language_entries(config_path).get(lang_id) or {}
        rel = block.get("log_dir", f"logs/{lang_id}")
    p = Path(rel)
    return p if p.is_absolute() else root / p


def language_docs_dir(lang_id: str, config_path: Optional[str | Path] = None) -> str:
    """Docs folder name under docs/ (may differ from lang id, e.g. csharp -> c-sharp)."""
    block = language_entries(config_path).get(lang_id) or {}
    docs = block.get("docs_dir")
    if docs:
        return str(docs).replace("docs/", "").strip("/")
    return lang_id


def language_display_name(lang_id: str, config_path: Optional[str | Path] = None) -> str:
    block = language_entries(config_path).get(lang_id) or {}
    return str(block.get("display_name") or lang_id)


def lang_order(config_path: Optional[str | Path] = None) -> List[str]:
    """Preferred display / orchestration order for languages."""
    cfg = load_master_config(config_path)
    order = list((cfg.get("paths") or {}).get("language_log_dirs") or {})
    if order:
        return order
    entries = language_entries(config_path)
    if entries:
        return list(entries.keys())
    return list(known_language_ids(config_path))
