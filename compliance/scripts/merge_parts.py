#!/usr/bin/env python3
"""Helper commands for scripts/run-compliance.sh:

- merge: merge partial compliance JSON files (C#, Zig, Mojo) into one report
- split-mojo: split compliance/data/**/*.json into Mojo runner chunks
- timeout-mojo: emit error rows when a Mojo compliance chunk times out
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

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
    """Drop repeated corpus prose/input from passing rows while preserving matrix keys."""
    if not isinstance(row, dict) or row.get("outcome") != "pass":
        return row
    return {k: v for k, v in row.items() if k not in PASS_ROW_STRIP_KEYS}


def strip_pass_rows_in_file(path: Path) -> tuple[int, int]:
    """Rewrite a compliance report JSON in place with passing rows stripped."""
    raw = json.loads(path.read_bytes().decode("utf-8", errors="surrogatepass"))
    if not isinstance(raw, dict) or not isinstance(raw.get("results"), list):
        return 0, 0
    before = path.stat().st_size
    raw["results"] = [strip_pass_row(r) for r in raw["results"]]
    text = json.dumps(raw, ensure_ascii=False, separators=(",", ":"))
    path.write_bytes(text.encode("utf-8", errors="surrogatepass"))
    return before, path.stat().st_size


def merge_part_files(
    parts_dir: Path,
    out_path: Path,
    language: str,
    *,
    pattern: str = "*.json",
) -> dict:
    parts = sorted(parts_dir.glob(pattern))
    rows: list[dict] = []
    errs: list = []
    fmts: set[str] = set()
    for p in parts:
        d = json.loads(p.read_text(encoding="utf-8"))
        part_rows = d.get("results") or []
        for r in part_rows:
            if isinstance(r, dict):
                if r.get("format"):
                    fmts.add(r["format"])
                rows.append(strip_pass_row(r))
        errs.extend(d.get("serializer_errors") or [])
    passed = sum(1 for r in rows if r.get("outcome") == "pass")
    failed = sum(1 for r in rows if r.get("outcome") == "fail")
    skipped = sum(1 for r in rows if r.get("outcome") == "skip")
    errors = len(rows) - passed - failed - skipped
    doc = {
        "schema": "gld.dashboard.compliance/1",
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "language": language,
        "languages": [language],
        "policy": "report-only",
        "scope": {"formats": sorted(fmts)},
        "passed": passed,
        "failed": failed,
        "skipped": skipped,
        "errors": errors,
        "catalog_errors": [],
        "serializer_errors": errs,
        "results": rows,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    n_sers = len({r.get("serializer") for r in rows})
    print(f"  {passed} pass  {failed} fail  {len(rows)} total  {n_sers} serializers")
    return doc


def split_mojo_catalogs(
    data_root: Path,
    dest_dir: Path,
    *,
    standards_path: Path | None = None,
    formats: list[str] | None = None,
) -> int:
    """Split compliance/data catalogs into Mojo-sized chunks.

    When *standards_path* is given, skips formats that Mojo has no registered
    adapter for (avoiding ~14 wasted empty invocations). When *formats* is
    given, restricts chunks to those format directories.
    """
    dest_dir.mkdir(parents=True, exist_ok=True)
    allowed_formats: set[str] | None = None
    if standards_path is not None and standards_path.is_file():
        standards = json.loads(standards_path.read_text(encoding="utf-8"))
        mojo_map = (standards.get("languages") or {}).get("mojo") or {}
        allowed_formats = {
            str(fmt).lower()
            for fmts in mojo_map.values()
            for fmt in (fmts or [])
            if fmt
        }
    if formats:
        req = {f.lower() for f in formats}
        allowed_formats = req if allowed_formats is None else (allowed_formats & req)

    written = 0
    for src in sorted(data_root.rglob("*.json")):
        if src.name.startswith("_"):
            continue
        rel = src.relative_to(data_root)
        if rel.as_posix() == "kiln/v2.json":
            continue
        fmt_dir = src.parent.name.lower()
        if allowed_formats is not None and fmt_dir not in allowed_formats:
            continue
        step = (
            20
            if fmt_dir == "yaml"
            else 4
            if fmt_dir == "toml"
            else 1
            if fmt_dir == "smile"
            else 0
        )
        if step:
            doc = json.loads(src.read_text(encoding="utf-8"))
            cases = doc.get("cases") or []
            meta = {k: v for k, v in doc.items() if k != "cases"}
            prefix = src.parent.name
            for i in range(0, len(cases), step):
                chunk = dict(meta)
                chunk["cases"] = cases[i : i + step]
                out = dest_dir / f"{prefix}-{src.stem}-{i:04d}.json"
                out.write_text(json.dumps(chunk, separators=(",", ":")), encoding="utf-8")
                written += 1
        else:
            (dest_dir / f"{rel.parent}-{src.stem}.json").write_text(
                src.read_text(encoding="utf-8"), encoding="utf-8"
            )
            written += 1
    print(f"mojo catalog chunks ready ({written} chunks)")
    return written


def record_mojo_timeout(
    chunk_path: Path,
    out_path: Path,
    standards_path: Path,
    *,
    timeout_sec: int = 5,
) -> list[dict]:
    suite = json.loads(chunk_path.read_text(encoding="utf-8"))
    standards = json.loads(standards_path.read_text(encoding="utf-8"))
    fmt = suite.get("format") or ""
    version = suite.get("version") or ""
    names = [
        name
        for name, fmts in (standards.get("languages") or {}).get("mojo", {}).items()
        if fmt in (fmts or [])
    ]
    rows: list[dict] = []
    for case in suite.get("cases") or []:
        for name in names or [""]:
            rows.append(
                {
                    "id": case.get("id") or "",
                    "language": "mojo",
                    "serializer": name,
                    "serializer_version": "0.2.0" if name == "gld-smile" else "",
                    "format": fmt,
                    "standard": suite.get("standard") or "",
                    "standard_url": suite.get("standard_url") or "",
                    "version": version,
                    "version_key": f"{fmt}.{version}" if fmt else "",
                    "requirement": case.get("requirement") or "",
                    "expect": case.get("expect") or "",
                    "section": "",
                    "section_title": "",
                    "section_url": case.get("section_url") or "",
                    "paragraph": "",
                    "title": "",
                    "input": "",
                    "input_encoding": "",
                    "detail": f"decoder did not finish within {timeout_sec}s",
                    "observed": "timeout",
                    "outcome": "error",
                }
            )
    out_path.write_text(json.dumps({"results": rows}, separators=(",", ":")), encoding="utf-8")
    print(f"  recorded {len(rows)} timeout error(s)")
    return rows


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    m = sub.add_parser("merge")
    m.add_argument("parts_dir", type=Path)
    m.add_argument("out_path", type=Path)
    m.add_argument("--lang", required=True)
    m.add_argument("--pattern", default="*.json")

    s = sub.add_parser("split-mojo")
    s.add_argument("data_root", type=Path)
    s.add_argument("dest_dir", type=Path)
    s.add_argument("--standards", type=Path, default=None)
    s.add_argument("--format", action="append", default=[])

    t = sub.add_parser("timeout-mojo")
    t.add_argument("chunk_path", type=Path)
    t.add_argument("out_path", type=Path)
    t.add_argument("standards_path", type=Path)
    t.add_argument("--timeout", type=int, default=5)

    sp = sub.add_parser("strip-pass")
    sp.add_argument("report_path", type=Path)

    args = ap.parse_args()
    if args.cmd == "merge":
        merge_part_files(args.parts_dir, args.out_path, args.lang, pattern=args.pattern)
        return 0
    if args.cmd == "split-mojo":
        split_mojo_catalogs(
            args.data_root,
            args.dest_dir,
            standards_path=args.standards,
            formats=args.format or None,
        )
        return 0
    if args.cmd == "timeout-mojo":
        record_mojo_timeout(
            args.chunk_path,
            args.out_path,
            args.standards_path,
            timeout_sec=args.timeout,
        )
        return 0
    if args.cmd == "strip-pass":
        strip_pass_rows_in_file(args.report_path)
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
