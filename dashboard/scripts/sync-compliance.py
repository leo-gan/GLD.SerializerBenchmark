#!/usr/bin/env python3
"""Copy the latest full compliance report into the dashboard payload.

Reads ``logs/compliance/latest-<lang>.json`` (written by an unfiltered
``./scripts/run-compliance.sh``). Otherwise uses ``latest.json`` or the
newest timestamped file.

Writes ``dashboard/public/data/compliance.json.gz`` (matrix and counts) and
``compliance-failures.json.gz`` (the cases the page opens). Pass rows are not
stored; their counts stay on the matrix.

Run:
    python3 dashboard/scripts/sync-compliance.py
"""

from __future__ import annotations

import gzip
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[2]
_ANALYSIS_SRC = _REPO_ROOT / "analysis" / "src"
if str(_ANALYSIS_SRC) not in sys.path:
    sys.path.insert(0, str(_ANALYSIS_SRC))

_SURROGATE_RE = re.compile(r"[\ud800-\udfff]")

# Repeated corpus prose/source fields that are redundant on passing rows
# (matrix counts keep the pass totals; cases can be joined by (format, standard, id)).
PASS_ROW_STRIP_KEYS = (
    "input",
    "input_encoding",
    "paragraph",
    "section",
    "section_title",
    "section_url",
    "title",
    "requirement",
    "expect",
    "detail",
    "observed",
)


def strip_pass_row(row: dict) -> dict:
    """Drop heavy corpus prose/input from a passing row while preserving matrix keys."""
    if not isinstance(row, dict) or row.get("outcome") != "pass":
        return row
    return {k: v for k, v in row.items() if k not in PASS_ROW_STRIP_KEYS}


SCHEMA = "gld.dashboard.compliance/1"
SCOPE_NOTE = (
    "Each cell asks: did this library accept what the spec requires, and "
    "reject what it forbids? Inputs are the official parse tests for that "
    "format, plus cases written from the spec text. XML is not scored. "
    "Private formats (pickle, gob, Kryo, …) are listed under "
    "Standard → No public spec, not graded."
)


def _paths() -> tuple[Path, Path, Path]:
    dashboard = Path(__file__).resolve().parents[1]
    repo = dashboard.parent
    return repo, repo / "logs" / "compliance", dashboard / "public" / "data" / "compliance.json"


def merge_reports(reports: list[dict]) -> dict:
    """Combine per-language reports into one Dashboard payload."""
    if not reports:
        raise ValueError("no reports to merge")
    if len(reports) == 1:
        return reports[0]
    results: list[dict] = []
    catalog_errors: list[str] = []
    serializer_errors: list[str] = []
    langs: list[str] = []
    for raw in reports:
        lang = str(raw.get("language") or "python")
        langs.append(lang)
        results.extend(_normalize_results(raw.get("results") if isinstance(raw.get("results"), list) else [], lang))
        catalog_errors.extend(raw.get("catalog_errors") or [])
        serializer_errors.extend(raw.get("serializer_errors") or raw.get("adapter_errors") or [])
    langs = sorted(set(langs))
    passed = sum(1 for r in results if r.get("outcome") == "pass")
    failed = sum(1 for r in results if r.get("outcome") == "fail")
    skipped = sum(1 for r in results if r.get("outcome") == "skip")
    errors = sum(1 for r in results if r.get("outcome") not in ("pass", "fail", "skip"))
    return {
        "schema": SCHEMA,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "language": langs[0] if len(langs) == 1 else "all",
        "languages": langs,
        "policy": "report-only",
        "scope": {
            "formats": sorted({str(r.get("format") or "") for r in results if r.get("format")}),
            "note": SCOPE_NOTE,
        },
        "passed": passed,
        "failed": failed,
        "skipped": skipped,
        "errors": errors,
        "catalog_errors": catalog_errors,
        "serializer_errors": serializer_errors,
        "matrix": _matrix_from_results(results, langs[0] if langs else "python"),
        "results": results,
    }


def _pick_sources(log_dir: Path) -> list[Path]:
    from benchmark_analysis.config_loader import lang_order

    named = []
    for lang in lang_order():
        p = log_dir / f"latest-{lang}.json"
        if p.is_file() and p.stat().st_size > 0:
            named.append(p)
    if named:
        return named
    latest = log_dir / "latest.json"
    if latest.is_file() and latest.stat().st_size > 0:
        return [latest]
    stamped = sorted(
        (p for p in log_dir.glob("*.json") if p.name != "latest.json"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    return stamped[:1] if stamped else []


# Compliance adapter names that must match the Overview / bench display name.
SERIALIZER_ALIASES = {
    ("csharp", "protobuf-net"): "ProtoBuf",
    ("javascript", "JSON.parse"): "JSON.stringify",
    ("python", "fastavro"): "avro",
    ("swift", "Foundation.PropertyListSerialization"): "Foundation.PropertyListEncoder",
    ("mojo", "mojo-yaml"): "gld-yaml",
}


def _serializer(row: dict, language: str | None = None) -> str:
    name = str(row.get("serializer") or row.get("adapter") or "")
    lang = language if language is not None else _language(row)
    return SERIALIZER_ALIASES.get((lang, name), name)


def _language(row: dict, default: str = "python") -> str:
    return str(row.get("language") or default)


def _matrix_from_results(results: list[dict], default_lang: str = "python") -> list[dict]:
    cells: dict[tuple[str, str, str, str, str], dict] = {}
    for row in results:
        lang = _language(row, default_lang)
        ser = _serializer(row, lang)
        fmt = str(row.get("format") or "")
        ver = str(row.get("version") or "")
        key = (lang, fmt, str(row.get("standard") or ""), ver, ser)
        cell = cells.setdefault(
            key,
            {
                "language": lang,
                "format": fmt,
                "standard": str(row.get("standard") or ""),
                "standard_url": str(row.get("standard_url") or ""),
                "version": ver,
                "version_key": str(row.get("version_key") or f"{fmt}.{ver}"),
                "serializer": ser,
                "serializer_version": str(row.get("serializer_version") or ""),
                "passed": 0,
                "failed": 0,
                "skipped": 0,
                "errors": 0,
                "total": 0,
            },
        )
        cell["total"] += 1
        outcome = row.get("outcome")
        if outcome == "pass":
            cell["passed"] += 1
        elif outcome == "fail":
            cell["failed"] += 1
        elif outcome == "skip":
            cell["skipped"] += 1
        else:
            cell["errors"] += 1
    out = []
    for cell in cells.values():
        judged = cell["passed"] + cell["failed"]
        cell["pass_rate"] = (cell["passed"] / judged) if judged else None
        out.append(cell)
    out.sort(key=lambda c: (c["language"], c["format"], c["standard"], c["version"], c["serializer"]))
    return out


def _normalize_results(results: list[dict], default_lang: str) -> list[dict]:
    out = []
    for row in results:
        if not isinstance(row, dict):
            continue
        item = dict(row)
        item["language"] = _language(item, default_lang)
        item["serializer"] = _serializer(item, item["language"])
        fmt = str(item.get("format") or "")
        ver = str(item.get("version") or "")
        item["version_key"] = str(item.get("version_key") or f"{fmt}.{ver}")
        out.append(item)
    return out


def _sanitize_str(value: str) -> str:
    return _SURROGATE_RE.sub("\ufffd", value)


def _sanitize(value):
    """Drop lone surrogates so the dashboard gzip is valid UTF-8.

    A JavaScript SyntaxError detail can contain a UTF-8 encoding of a
    surrogate. Python's json loader keeps that code point, and writing it
    back with surrogatepass makes JSON.parse fail in the browser.
    """
    t = type(value)
    if t is str:
        return _SURROGATE_RE.sub("\ufffd", value)
    if t is list:
        return [_sanitize(item) for item in value]
    if t is dict:
        return {
            (_SURROGATE_RE.sub("\ufffd", key) if type(key) is str else key): _sanitize(item)
            for key, item in value.items()
        }
    return value


_CASE_METADATA_KEYS = (
    "title",
    "paragraph",
    "section",
    "section_title",
    "section_url",
    "input",
    "input_encoding",
    "requirement",
    "expect",
)

# Several runners store input as "" (C, C#, Swift, and Zig always; Mojo when
# the field does not decode). The page shows Source from the first failure
# row only, so that blank hides the fixture for every later serializer.
_SOURCE_KEYS = ("input", "input_encoding")


def load_catalog_cases(data_root: Path) -> dict[tuple[str, str, str], dict]:
    """Index compliance/data suites by (format, standard, case id)."""
    index: dict[tuple[str, str, str], dict] = {}
    if not data_root.is_dir():
        return index
    for path in sorted(data_root.rglob("*.json")):
        if path.name.startswith("_"):
            continue
        doc = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(doc, dict) or not isinstance(doc.get("cases"), list):
            continue
        fmt = str(doc.get("format") or "")
        standard = str(doc.get("standard") or "")
        for case in doc["cases"]:
            if not isinstance(case, dict):
                continue
            case_id = str(case.get("id") or "")
            if not case_id or (fmt, standard, case_id) in index:
                continue
            index[(fmt, standard, case_id)] = case
    return index


def restore_case_sources(rows: list[dict], catalog: dict[tuple[str, str, str], dict]) -> int:
    """Copy a blank Source from the catalog onto the first row of each case.

    A recorded non-empty input is kept. Returns how many case groups changed.
    Does not change outcome, observed text, or pass/fail counts.
    """
    changed = 0
    seen: set[tuple[str, str, str]] = set()
    for row in rows:
        if not isinstance(row, dict) or row.get("outcome") == "skip":
            continue
        key = (
            str(row.get("format") or ""),
            str(row.get("standard") or ""),
            str(row.get("id") or ""),
        )
        if key in seen:
            continue
        seen.add(key)
        case = catalog.get(key)
        if not case:
            continue
        # An empty catalog fixture is a real source. Do not invent text, and
        # do not attach an encoding the page does not need for that row.
        if row.get("input") not in (None, ""):
            continue
        raw = case.get("input")
        if not isinstance(raw, str) or raw == "":
            continue
        row["input"] = raw
        if row.get("input_encoding") in (None, ""):
            enc = case.get("input_encoding")
            if isinstance(enc, str) and enc != "":
                row["input_encoding"] = enc
        changed += 1
    return changed


def slim_failure_rows(rows: list[dict]) -> list[dict]:
    """Deduplicate repeated case metadata and strip unused skip fields in compliance-failures.json.gz.

    Source text is kept from the first row that actually has it. A runner that
    stored input:"" must not erase the fixture a later row recorded.
    """
    sources: dict[tuple, dict] = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("outcome") == "skip":
            continue
        ckey = (row.get("format"), row.get("standard"), row.get("id"))
        held = sources.setdefault(ckey, {})
        for field in _SOURCE_KEYS:
            if field not in held and row.get(field) not in (None, ""):
                held[field] = row[field]
    seen_cases: set[tuple] = set()
    slim: list[dict] = []
    for r in rows:
        if r.get("outcome") == "skip":
            slim.append({"outcome": "skip"})
            continue
        ckey = (r.get("format"), r.get("standard"), r.get("id"))
        first_time = ckey not in seen_cases
        seen_cases.add(ckey)
        out: dict = {}
        for k, v in r.items():
            if v in (None, ""):
                continue
            if k in ("standard_url", "version", "version_key"):
                continue
            if k == "detail" and r.get("observed"):
                continue
            if not first_time and k in _CASE_METADATA_KEYS:
                continue
            out[k] = v
        if first_time:
            held = sources.get(ckey) or {}
            for field in _SOURCE_KEYS:
                if field not in out and field in held:
                    out[field] = held[field]
        slim.append(out)
    return slim


def build_payload(raw: dict, source_name: str) -> dict:
    default_lang = raw.get("language") or "python"
    results = _normalize_results(
        raw.get("results") if isinstance(raw.get("results"), list) else [],
        default_lang,
    )
    langs = sorted({str(r.get("language") or default_lang) for r in results})
    matrix = raw.get("matrix") if isinstance(raw.get("matrix"), list) else None
    if matrix:
        for cell in matrix:
            if isinstance(cell, dict):
                cell.setdefault("language", default_lang)
                if "serializer" not in cell and "adapter" in cell:
                    cell["serializer"] = cell["adapter"]
                cell["serializer"] = _serializer(cell, str(cell.get("language") or default_lang))
                cell.setdefault(
                    "version_key",
                    f"{cell.get('format', '')}.{cell.get('version', '')}",
                )
    else:
        matrix = _matrix_from_results(results, default_lang)
    payload = {
        "schema": SCHEMA,
        "generated_at": raw.get("generated_at")
        or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": source_name,
        "language": default_lang,
        "languages": langs or [default_lang],
        "policy": raw.get("policy") or "report-only",
        "scope": raw.get("scope")
        if isinstance(raw.get("scope"), dict)
        else {"formats": sorted({str(r.get("format") or "") for r in results if r.get("format")}), "note": SCOPE_NOTE},
        "passed": int(raw.get("passed") or 0),
        "failed": int(raw.get("failed") or 0),
        "skipped": int(raw.get("skipped") or 0),
        "errors": int(raw.get("errors") or 0),
        "catalog_errors": raw.get("catalog_errors") or [],
        "serializer_errors": raw.get("serializer_errors") or raw.get("adapter_errors") or [],
        "matrix": matrix,
        # Pass rows repeat the matrix counts. The page opens failures, so only
        # those case rows are published.
        "results": [row for row in results if row.get("outcome") != "pass"],
    }
    if not payload["scope"].get("note"):
        payload["scope"]["note"] = SCOPE_NOTE
    return payload


def _load_one_report(src: Path) -> dict:
    raw = json.loads(src.read_bytes().decode("utf-8", errors="surrogatepass"))
    if not isinstance(raw, dict):
        raise ValueError(f"{src} is not a JSON object")
    return raw


def _aggregate_reports(reports: list[dict], source_name: str) -> dict:
    """Single-pass matrix aggregation + non-pass row extraction across reports.

    Never copies or retains the ~122k passing rows; only tallies them into
    matrix cells and global counters.
    """
    cells: dict[tuple[str, str, str, str, str], dict] = {}
    non_pass_rows: list[dict] = []
    catalog_errors: list[str] = []
    serializer_errors: list[str] = []
    langs_seen: set[str] = set()
    formats_seen: set[str] = set()
    passed = failed = skipped = errors = 0

    for raw in reports:
        default_lang = str(raw.get("language") or "python")
        langs_seen.add(default_lang)
        catalog_errors.extend(raw.get("catalog_errors") or [])
        serializer_errors.extend(raw.get("serializer_errors") or raw.get("adapter_errors") or [])
        rows = raw.get("results") if isinstance(raw.get("results"), list) else []

        for row in rows:
            if not isinstance(row, dict):
                continue
            lang = str(row.get("language") or default_lang)
            langs_seen.add(lang)
            ser = _serializer(row, lang)
            fmt = str(row.get("format") or "")
            if fmt:
                formats_seen.add(fmt)
            std = str(row.get("standard") or "")
            ver = str(row.get("version") or "")
            vkey = str(row.get("version_key") or f"{fmt}.{ver}")
            key = (lang, fmt, std, ver, ser)
            cell = cells.get(key)
            if cell is None:
                cell = {
                    "language": lang,
                    "format": fmt,
                    "standard": std,
                    "standard_url": str(row.get("standard_url") or ""),
                    "version": ver,
                    "version_key": vkey,
                    "serializer": ser,
                    "serializer_version": str(row.get("serializer_version") or ""),
                    "passed": 0,
                    "failed": 0,
                    "skipped": 0,
                    "errors": 0,
                    "total": 0,
                }
                cells[key] = cell
            elif not cell["standard_url"] and row.get("standard_url"):
                cell["standard_url"] = str(row.get("standard_url") or "")

            cell["total"] += 1
            outcome = row.get("outcome")
            if outcome == "pass":
                cell["passed"] += 1
                passed += 1
                continue
            if outcome == "fail":
                cell["failed"] += 1
                failed += 1
            elif outcome == "skip":
                cell["skipped"] += 1
                skipped += 1
            else:
                cell["errors"] += 1
                errors += 1

            item = dict(row)
            item["language"] = lang
            item["serializer"] = ser
            item["version_key"] = vkey
            non_pass_rows.append(item)

    matrix = []
    for cell in cells.values():
        judged = cell["passed"] + cell["failed"]
        cell["pass_rate"] = (cell["passed"] / judged) if judged else None
        matrix.append(cell)
    matrix.sort(key=lambda c: (c["language"], c["format"], c["standard"], c["version"], c["serializer"]))

    langs = sorted(langs_seen)
    return {
        "schema": SCHEMA,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": source_name,
        "language": langs[0] if len(langs) == 1 else "all",
        "languages": langs or ["python"],
        "policy": "report-only",
        "scope": {
            "formats": sorted(formats_seen),
            "note": SCOPE_NOTE,
        },
        "passed": passed,
        "failed": failed,
        "skipped": skipped,
        "errors": errors,
        "catalog_errors": catalog_errors,
        "serializer_errors": serializer_errors,
        "matrix": matrix,
        "results": non_pass_rows,
    }


def main() -> int:
    _repo, log_dir, out_path = _paths()
    srcs = _pick_sources(log_dir)
    if not srcs:
        print(f"No compliance report under {log_dir}", file=sys.stderr)
        print("Run ./scripts/run-compliance.sh first.", file=sys.stderr)
        return 1

    try:
        if len(srcs) > 1:
            with ThreadPoolExecutor(max_workers=min(len(srcs), os.cpu_count() or 4)) as pool:
                reports = list(pool.map(_load_one_report, srcs))
        else:
            reports = [_load_one_report(srcs[0])]
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 1

    source_name = "+".join(s.name for s in srcs)
    payload = _aggregate_reports(reports, source_name)
    filled = restore_case_sources(payload["results"], load_catalog_cases(_repo / "compliance" / "data"))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    summary = {key: value for key, value in payload.items() if key != "results"}
    failures = slim_failure_rows(payload["results"])

    # Replace any lone surrogates once in C regex on the final JSON text.
    summary_text = _sanitize_str(json.dumps(summary, separators=(",", ":"), ensure_ascii=False))
    failure_text = _sanitize_str(json.dumps(failures, separators=(",", ":"), ensure_ascii=False))
    summary_blob = summary_text.encode("utf-8")
    failure_blob = failure_text.encode("utf-8")

    gz_path = out_path.with_suffix(out_path.suffix + ".gz")
    fail_path = out_path.parent / "compliance-failures.json.gz"
    gz_path.write_bytes(gzip.compress(summary_blob, compresslevel=9))
    fail_path.write_bytes(gzip.compress(failure_blob, compresslevel=9))
    if out_path.is_file():
        out_path.unlink()
    print(
        f"Wrote {gz_path.relative_to(_repo)} and {fail_path.name} "
        f"from {source_name} ({payload['passed']} pass / {payload['failed']} fail / "
        f"{len(failures)} stored rows, {filled} sources restored, summary {gz_path.stat().st_size} gzip, "
        f"failures {fail_path.stat().st_size} gzip)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
