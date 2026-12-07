"""Run config / environment capture for benchmark reproducibility.

Writes a ``*.configs.json`` sidecar beside the result CSV:

- ``environment`` — hardware, OS, runtimes, git (preferred)
- ``dataset`` — optional: seed, fixtures, repetitions (best-effort)
- ``serializers`` — optional: names from the run (best-effort)
- ``run`` — optional: mode, metrics profile, timestamp

Legacy ``*.environment.json`` files are still loaded (treated as the
``environment`` block).

Usage::

    from benchmark_analysis.environment import capture_environment
    capture_environment("logs/python/2026-06-12-123415.csv")

Or::

    python -m benchmark_analysis.environment logs/rust/2026-06-12-123415.csv
"""

from __future__ import annotations

import hashlib
import json
import os
import platform
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config_loader import infer_language_from_path, repo_root


def _safe_run(cmd: list[str], **kwargs) -> str:
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=5, **kwargs)
        out = (r.stdout or "").strip()
        if out:
            return out
        # Some tools (e.g. java -version) print only to stderr.
        return (r.stderr or "").strip()
    except Exception:
        return ""


def _cpu_info() -> Dict[str, Any]:
    info: Dict[str, Any] = {
        "architecture": platform.machine(),
        "logical_cores": os.cpu_count(),
    }
    try:
        with open("/proc/cpuinfo") as f:
            for line in f:
                if line.startswith("model name"):
                    info["model"] = line.split(":", 1)[1].strip()
                    break
    except OSError:
        pass
    if info.get("logical_cores"):
        info["cpu_count"] = info["logical_cores"]
    else:
        nproc = _safe_run(["nproc", "--all"])
        if nproc:
            info["cpu_count"] = int(nproc)
            info["logical_cores"] = int(nproc)
    if "model" not in info:
        model = _safe_run(["sysctl", "-n", "machdep.cpu.brand_string"])
        if model:
            info["model"] = model
    try:
        with open("/sys/devices/system/cpu/cpu0/cpufreq/scaling_max_freq") as f:
            khz = int(f.read().strip())
            info["max_freq_mhz"] = khz // 1000
    except (OSError, ValueError):
        pass
    try:
        with open("/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor") as f:
            info["governor"] = f.read().strip()
    except OSError:
        pass
    return info


def _memory_info() -> Dict[str, Any]:
    info: Dict[str, Any] = {}
    try:
        with open("/proc/meminfo") as f:
            for line in f:
                if line.startswith("MemTotal:"):
                    kb = int(line.split()[1])
                    info["total_bytes"] = kb * 1024
                    break
    except OSError:
        val = _safe_run(["sysctl", "-n", "hw.memsize"])
        if val:
            info["total_bytes"] = int(val)
    return info


_RUNTIME_PROBES = (
    ("node", ["node", "--version"], lambda s: s.lstrip("v")),
    ("dotnet", ["dotnet", "--version"], lambda s: s),
    ("rustc", ["rustc", "--version"], lambda s: s),
    ("gcc", ["gcc", "--version"], lambda s: s.split("\n")[0]),
    ("g++", ["g++", "--version"], lambda s: s.split("\n")[0]),
    ("java", ["java", "-version"], lambda s: s.split("\n")[0]),
    ("go", ["go", "version"], lambda s: s),
    ("swift", ["swift", "--version"], lambda s: s.split("\n")[0]),
)


def _runtime_versions() -> Dict[str, str]:
    versions: Dict[str, str] = {"python": platform.python_version()}
    with ThreadPoolExecutor(max_workers=len(_RUNTIME_PROBES)) as pool:
        futs = [(name, pool.submit(_safe_run, cmd), fmt) for name, cmd, fmt in _RUNTIME_PROBES]
        for name, fut, fmt in futs:
            raw = fut.result()
            if raw:
                versions[name] = fmt(raw)
    return versions


def _git_info() -> Dict[str, Any]:
    with ThreadPoolExecutor(max_workers=2) as pool:
        f_commit = pool.submit(_safe_run, ["git", "rev-parse", "--short", "HEAD"])
        f_dirty = pool.submit(_safe_run, ["git", "status", "--porcelain"])
        commit = f_commit.result()
        dirty = f_dirty.result()
    info: Dict[str, Any] = {}
    if commit:
        info["commit"] = commit
    if dirty is not None:
        info["dirty"] = bool(dirty)
    return info


def _resolve_benchmark_ts(result_csv_path: Optional[str] = None) -> str:
    env_ts = (os.environ.get("BENCHMARK_TS") or "").strip()
    if env_ts:
        return env_ts
    if result_csv_path:
        stem = Path(result_csv_path).stem
        if len(stem) == 17 and stem[4] == "-" and stem[7] == "-" and stem[10] == "-":
            date_part, time_part = stem[:10], stem[11:]
            if time_part.isdigit() and len(time_part) == 6:
                try:
                    datetime.strptime(date_part, "%Y-%m-%d")
                    return stem
                except ValueError:
                    pass
    return ""


def _infer_language(result_csv_path: Optional[str]) -> str:
    if result_csv_path:
        inferred = infer_language_from_path(result_csv_path)
        if inferred:
            return inferred
    return (os.environ.get("BENCHMARK_LANGUAGE") or "").strip()


def _dataset_block() -> Dict[str, Any]:
    """Optional dataset generation / workload snapshot from master config + env."""
    block: Dict[str, Any] = {
        "seed": os.environ.get("BENCHMARK_SEED"),
        "mode": os.environ.get("BENCHMARK_MODE") or os.environ.get("MODE"),
        "repetitions": os.environ.get("BENCHMARK_REPETITIONS"),
    }
    try:
        from .config_loader import dig, load_master_config

        cfg = load_master_config()
        block["config_path"] = "config/benchmark_config.yaml"
        # Catalog is normative for suite fixtures.
        block["catalog_file"] = dig(
            cfg, "test_data.catalog_file",
            dig(cfg, "data_model_v2.catalog_file", "schemas/data_catalog_v2.yaml"),
        )
        # Legacy key kept for older readers of configs.json sidecars.
        block["test_data_config"] = block["catalog_file"]
        types = dig(cfg, "test_data.types") or []
        if isinstance(types, list) and types:
            block["fixtures"] = [
                {
                    "name": t.get("name"),
                    "category": t.get("category"),
                    "supports_circular": t.get("supports_circular"),
                }
                for t in types
                if isinstance(t, dict)
            ]
        block["warmup_repetitions"] = dig(cfg, "reproducibility.warmup_repetitions", 1)
        block["exclude_warmup_in_analysis"] = dig(cfg, "statistics.exclude_warmup", True)
        modes = cfg.get("modes") or {}
        if isinstance(modes, dict) and block.get("mode") in modes:
            block["mode_repetitions_config"] = (modes[block["mode"]] or {}).get("repetitions")
    except Exception as exc:
        block["config_error"] = str(exc)
    # Drop empty keys
    return {k: v for k, v in block.items() if v not in (None, "", [])}


def _serializers_block_from_csv(result_csv_path: Optional[str]) -> Dict[str, Any]:
    """Optional serializer inventory scraped from the result CSV (best-effort)."""
    if not result_csv_path or not Path(result_csv_path).is_file():
        return {}
    try:
        import csv

        names: Dict[str, str] = {}
        with open(result_csv_path, encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                n = (row.get("SerializerName") or "").strip()
                if not n:
                    continue
                ver = (row.get("SerializerVersion") or "").strip()
                # Prefer first non-empty version seen
                if n not in names or (ver and not names[n]):
                    names[n] = ver
        if not names:
            return {}
        return {
            "count": len(names),
            "items": [{"name": k, "version": v} for k, v in sorted(names.items())],
        }
    except Exception as exc:
        return {"error": str(exc)}


def _public_cwd(cwd: Optional[str] = None) -> str:
    """Return cwd as a repo-relative public path (no private absolute prefix).

    Format: ``<repo-dirname>[/<path-inside-repo>]``, e.g.
    ``seriailizer-benchmark/swift`` or ``seriailizer-benchmark`` when at root.

    This keeps ``*.configs.json`` sidecars free of host home-directory paths.
    """
    cwd_path = Path(cwd or os.getcwd()).resolve()
    root = repo_root().resolve()
    if not (root / "config" / "benchmark_config.yaml").is_file():
        return cwd_path.name or "."

    repo_name = root.name
    try:
        rel = cwd_path.relative_to(root)
    except ValueError:
        return repo_name
    rel_s = rel.as_posix()
    if rel_s in (".", ""):
        return repo_name
    return f"{repo_name}/{rel_s}"


def _cpu_governor() -> Optional[str]:
    """Best-effort CPU frequency governor (Linux); None if unavailable."""
    # Prefer cpu0; do not require root.
    path = Path("/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor")
    try:
        if path.is_file():
            return path.read_text(encoding="utf-8").strip() or None
    except OSError:
        pass
    return None


def _machine_id(cpu: Dict[str, Any], os_block: Dict[str, Any]) -> str:
    """Stable short fingerprint for multi-machine claims.

    Not a security identifier — only enough to tell “same host class” apart
    across sessions without storing the raw hostname in public docs by default.
    """
    parts = [
        str(cpu.get("model") or ""),
        str(cpu.get("architecture") or platform.machine() or ""),
        str(os_block.get("system") or platform.system() or ""),
        str(os_block.get("release") or ""),
        str(cpu.get("logical_cores") or os.cpu_count() or ""),
    ]
    # Optional: include hostname only in the hash material (not exported raw)
    # so two identical VMs on different hosts still differ when hostnames do.
    host = platform.node() or ""
    raw = "|".join(parts + [host])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def _gather_environment() -> Dict[str, Any]:
    cpu = _cpu_info()
    os_block = {
        "system": platform.system(),
        "release": platform.release(),
        "version": platform.version(),
        "architecture": platform.machine(),
    }
    gov = cpu.get("governor") or _cpu_governor()
    env: Dict[str, Any] = {
        "captured_at": datetime.now(timezone.utc).isoformat(),
        "os": os_block,
        "cpu": cpu,
        "memory": _memory_info(),
        "runtimes": _runtime_versions(),
        "git": _git_info(),
        "process": {
            "pid": os.getpid(),
            "cwd": _public_cwd(),
        },
        # Claim scoping (single-session default; multi-session uses machine_id)
        "machine_id": _machine_id(cpu, os_block),
        "claim_level_hint": "L1_single_session",
    }
    if gov is not None:
        env["cpu_governor"] = gov
    return env


def configs_path_for_csv(result_csv_path: str) -> Path:
    return Path(result_csv_path).with_suffix(".configs.json")


def legacy_environment_path_for_csv(result_csv_path: str) -> Path:
    return Path(result_csv_path).with_suffix(".environment.json")


def capture_environment(
    result_csv_path: Optional[str] = None,
    output_path: Optional[str] = None,
    extra: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Capture run config / environment and write ``*.configs.json``.

    Returns the full sidecar document (schema_version 1).
    """
    include_env = True
    include_dataset = True
    include_serializers = True
    try:
        from .config_loader import dig, load_master_config

        cfg = load_master_config()
        include_env = bool(dig(cfg, "run_sidecar.include_environment", True))
        include_dataset = bool(dig(cfg, "run_sidecar.include_dataset", True))
        include_serializers = bool(dig(cfg, "run_sidecar.include_serializers", True))
    except Exception:
        pass

    ts = _resolve_benchmark_ts(result_csv_path)
    lang = _infer_language(result_csv_path)
    doc: Dict[str, Any] = {
        "schema_version": 1,
        "benchmark_ts": ts,
        "language": lang or None,
    }
    if include_env:
        doc["environment"] = _gather_environment()
        doc["environment"]["benchmark_ts"] = ts

    if include_dataset:
        ds = _dataset_block()
        if ds:
            doc["dataset"] = ds

    run_block: Dict[str, Any] = {
        "benchmark_ts": ts,
        "seed": os.environ.get("BENCHMARK_SEED"),
        "mode": os.environ.get("BENCHMARK_MODE") or os.environ.get("MODE"),
        "metrics_profile": os.environ.get("BENCHMARK_METRICS_PROFILE") or "multi_way",
    }
    run_block = {k: v for k, v in run_block.items() if v not in (None, "")}
    if run_block:
        doc["run"] = run_block

    # Serializers: prefer CSV scrape after file exists; allow extra override
    if include_serializers and result_csv_path:
        ser = _serializers_block_from_csv(result_csv_path)
        if ser:
            doc["serializers"] = ser

    if extra:
        for k, v in extra.items():
            if k in doc and isinstance(doc[k], dict) and isinstance(v, dict):
                merged = dict(doc[k])
                merged.update(v)
                doc[k] = merged
            else:
                doc[k] = v

    if output_path is None and result_csv_path:
        output_path = str(configs_path_for_csv(result_csv_path))
    elif output_path is None:
        output_path = "run.configs.json"

    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2, default=str)

    return doc


def load_environment(result_csv_path: str) -> Optional[Dict[str, Any]]:
    """Load run config for a result CSV.

    Prefer ``*.configs.json``. Fall back to legacy ``*.environment.json``
    (returned as a full document with ``environment`` key when legacy is flat).
    """
    return load_run_config(result_csv_path)


def load_run_config(result_csv_path: str) -> Optional[Dict[str, Any]]:
    p = Path(result_csv_path)
    for path in (configs_path_for_csv(str(p)), legacy_environment_path_for_csv(str(p))):
        if not path.is_file():
            continue
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return None
        # Legacy flat environment.json (no schema_version / nested environment)
        if "schema_version" not in data and "environment" not in data and "os" in data:
            return {
                "schema_version": 0,
                "benchmark_ts": data.get("benchmark_ts") or p.stem,
                "environment": data,
            }
        return data
    return None


# CLI entry point
if __name__ == "__main__":
    csv_path = sys.argv[1] if len(sys.argv) > 1 else None
    doc = capture_environment(csv_path)
    out = (
        str(configs_path_for_csv(csv_path))
        if csv_path
        else "run.configs.json"
    )
    print(f"Run config captured -> {out}")
    print(json.dumps(doc, indent=2, default=str))
