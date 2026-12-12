#!/usr/bin/env python3
"""Author config/serializer-sources.json and the dashboard symlink.

Each registered serializer gets a source URL (GitHub / stdlib tree / this
repo for in-tree baselines) and the last measured SerializerVersion from
the latest bench JSON. Origin paragraphs stay in
config/serializer-specifics.json. This script checks that every row has
one, and does not copy the paragraph into the generated file.

The compliance catalog supplies the registered (language, name) list.
URL overrides come from config/serializer-specifics.json. Versions are
filled from dashboard/public/data/<lang>_latest.json.gz.

    python3 dashboard/scripts/write-serializer-sources.py
"""
from __future__ import annotations

import gzip
import json
import os
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_SCRIPTS = Path(__file__).resolve().parent
if str(_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS))

from compliance_catalog import load_catalog  # noqa: E402

CATALOG_JSON = ROOT / "config" / "compliance-catalog.json"
SPECIFICS_JSON = ROOT / "config" / "serializer-specifics.json"
CONFIG_OUT = ROOT / "config" / "serializer-sources.json"
DASH_OUT = ROOT / "dashboard" / "public" / "data" / "serializer-sources.json"

GITHUB_RE = re.compile(r"https?://github\.com/([^/]+)/([^/#?]+)")
CODEBERG_RE = re.compile(r"https?://codeberg\.org/([^/]+)/([^/#?]+)")


def _split_key(key: str) -> tuple[str, str]:
    lang, name = key.split("/", 1)
    return lang, name


def _load_specifics_config() -> tuple[
    dict[tuple[str, str], str],
    list[tuple[str, str, str]],
    dict[tuple[str, str], str],
    dict[str, str],
    dict[tuple[str, str], str],
]:
    raw = json.loads(SPECIFICS_JSON.read_text(encoding="utf-8"))
    url_override = {_split_key(k): str(v) for k, v in (raw.get("url_override") or {}).items()}
    extra_rows = [(str(r[0]), str(r[1]), str(r[2])) for r in (raw.get("extra_rows") or [])]
    spec_key = {_split_key(k): str(v) for k, v in (raw.get("spec_key") or {}).items()}
    specifics = {str(k): str(v) for k, v in (raw.get("specifics") or {}).items()}
    extra = {_split_key(k): str(v) for k, v in (raw.get("extra") or {}).items()}
    return url_override, extra_rows, spec_key, specifics, extra


URL_OVERRIDE, EXTRA_ROWS, SPEC_KEY, SPECIFICS, EXTRA = _load_specifics_config()


def _repo_root_from_url(url: str) -> str | None:
    m = GITHUB_RE.search(url)
    if m:
        owner, repo = m.group(1), m.group(2)
        if repo.endswith(".git"):
            repo = repo[:-4]
        if "/tree/" in url or "/blob/" in url:
            return url.split("#")[0].rstrip("/")
        return f"https://github.com/{owner}/{repo}"
    m = CODEBERG_RE.search(url)
    if m:
        owner, repo = m.group(1), m.group(2)
        if repo.endswith(".git"):
            repo = repo[:-4]
        return f"https://codeberg.org/{owner}/{repo}"
    return None


def load_measured_versions() -> dict[tuple[str, str], str]:
    """Map (language, SerializerName) → SerializerVersion from latest benches."""
    out: dict[tuple[str, str], str] = {}
    data_dir = ROOT / "dashboard" / "public" / "data"

    # Fast path: tiny sidecar <lang>_latest.json.gz configs first (highest priority).
    for path in sorted(data_dir.glob("*_latest.json.gz")):
        stem = path.name.removesuffix("_latest.json.gz")
        if stem.startswith("stats_"):
            continue
        try:
            with gzip.open(path, "rt", encoding="utf-8") as fh:
                payload = json.load(fh)
        except (OSError, json.JSONDecodeError) as exc:
            print(f"WARN skip versions in {path.name}: {exc}", file=sys.stderr)
            continue
        serializers = (payload.get("configs") or {}).get("serializers") or {}
        # python_latest.json.gz stores serializers as a list. Other languages use {items: [...]}.
        if isinstance(serializers, list):
            items = serializers
        elif isinstance(serializers, dict):
            items = serializers.get("items") or []
        else:
            items = []
        for it in items:
            name = it.get("name")
            ver = it.get("version")
            if name and ver:
                out[(stem, str(name))] = str(ver)

    # Supplement from bench-versions.json (9.7 KB) instead of decompressing 14 stats_*.json.gz.
    roster_path = data_dir / "bench-versions.json"
    if roster_path.is_file():
        roster = json.loads(roster_path.read_text(encoding="utf-8"))
        for lang, mapping in roster.items():
            if not isinstance(mapping, dict):
                continue
            for name, ver in mapping.items():
                if name and ver:
                    out.setdefault((str(lang), str(name)), str(ver))
        return out

    # Fallback if bench-versions.json is absent.
    for path in sorted(data_dir.glob("stats_*_latest.json.gz")):
        lang = path.name.removeprefix("stats_").removesuffix("_latest.json.gz")
        try:
            with gzip.open(path, "rt", encoding="utf-8") as fh:
                payload = json.load(fh)
        except (OSError, json.JSONDecodeError) as exc:
            print(f"WARN skip versions in {path.name}: {exc}", file=sys.stderr)
            continue
        for g in payload.get("groups") or []:
            name = g.get("serializer")
            ver = g.get("serializer_version")
            if name and ver:
                out.setdefault((lang, str(name)), str(ver))
    return out


def source_url(lang: str, name: str, docs: str) -> str:
    if (lang, name) in URL_OVERRIDE:
        return URL_OVERRIDE[(lang, name)]
    repo = _repo_root_from_url(docs)
    if repo:
        return repo
    return docs


def specifics_text(lang: str, name: str) -> str:
    key = SPEC_KEY.get((lang, name))
    base = SPECIFICS.get(key or "", "")
    extra = EXTRA.get((lang, name), "")
    parts = [p for p in (base, extra) if p]
    if parts:
        return " ".join(parts)
    return (
        f"{name} is a registered serializer in the {lang} suite. "
        "This page links its upstream source; the language inventory table "
        "describes the timed call path."
    )


def _record(lang: str, name: str, docs: str, versions: dict[tuple[str, str], str]) -> dict[str, str]:
    rec = {"source_url": source_url(lang, name, docs)}
    ver = versions.get((lang, name))
    if ver:
        rec["version"] = ver
    return rec


def build() -> dict:
    versions = load_measured_versions()
    languages: dict[str, dict[str, dict[str, str]]] = defaultdict(dict)
    for lang, name, _formats, docs, _evidence in load_catalog(CATALOG_JSON):
        languages[lang][name] = _record(lang, name, docs, versions)
    for lang, name, url in EXTRA_ROWS:
        languages[lang].setdefault(name, _record(lang, name, url, versions))
    missing_keys = []
    n_ver = 0
    for lang, items in languages.items():
        for name, rec in items.items():
            text = specifics_text(lang, name)
            if text.startswith(f"{name} is a registered"):
                missing_keys.append(f"{lang}/{name}")
            if rec.get("version"):
                n_ver += 1
    if missing_keys:
        raise SystemExit(
            "missing origin text in config/serializer-specifics.json: "
            + ", ".join(missing_keys)
        )
    print(f"attached SerializerVersion to {n_ver} / {sum(len(v) for v in languages.values())} rows")
    return {
        "version": 1,
        "description": (
            "Source repository (or stdlib / in-tree path) and last measured "
            "SerializerVersion from the latest bench for every registered "
            "serializer. Origin paragraphs live in config/serializer-specifics.json. "
            "Dashboard name links use the URL in this file."
        ),
        "languages": {k: dict(sorted(v.items())) for k, v in sorted(languages.items())},
    }


def dumps_serializer_sources(data: dict) -> str:
    """Format serializer-sources.json with 2-space outer indent and one line per serializer."""
    lines = ["{"]
    top_items = list(data.items())
    for ti, (k, v) in enumerate(top_items):
        comma = "," if ti + 1 < len(top_items) else ""
        if k == "languages" and isinstance(v, dict):
            lines.append('  "languages": {')
            lang_items = list(v.items())
            for li, (lang, items) in enumerate(lang_items):
                lcomma = "," if li + 1 < len(lang_items) else ""
                if not isinstance(items, dict) or not items:
                    lines.append(f"    {json.dumps(lang, ensure_ascii=False)}: {{}}{lcomma}")
                    continue
                lines.append(f"    {json.dumps(lang, ensure_ascii=False)}: {{")
                ser_items = list(items.items())
                for si, (name, rec) in enumerate(ser_items):
                    scomma = "," if si + 1 < len(ser_items) else ""
                    rec_s = json.dumps(rec, separators=(",", ":"), ensure_ascii=False)
                    lines.append(f"      {json.dumps(name, ensure_ascii=False)}: {rec_s}{scomma}")
                lines.append(f"    }}{lcomma}")
            lines.append(f"  }}{comma}")
        else:
            val_s = json.dumps(v, ensure_ascii=False)
            lines.append(f"  {json.dumps(k, ensure_ascii=False)}: {val_s}{comma}")
    lines.append("}")
    return "\n".join(lines) + "\n"


def ensure_dashboard_symlink() -> None:
    DASH_OUT.parent.mkdir(parents=True, exist_ok=True)
    rel_target = os.path.relpath(CONFIG_OUT, DASH_OUT.parent)
    if DASH_OUT.is_symlink() and os.readlink(DASH_OUT) == rel_target:
        return
    if DASH_OUT.exists() or DASH_OUT.is_symlink():
        DASH_OUT.unlink()
    DASH_OUT.symlink_to(rel_target)


def main() -> int:
    data = build()
    text = dumps_serializer_sources(data)
    CONFIG_OUT.parent.mkdir(parents=True, exist_ok=True)
    CONFIG_OUT.write_text(text, encoding="utf-8")
    ensure_dashboard_symlink()
    n = sum(len(v) for v in data["languages"].values())
    print(f"wrote {n} serializers → {CONFIG_OUT.relative_to(ROOT)} (symlinked at {DASH_OUT.relative_to(ROOT)})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
