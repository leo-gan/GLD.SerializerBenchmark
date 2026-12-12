"""Load config/compliance-catalog.json and expand shared citations.

The file stores one row per serializer. Repeated docs URLs and evidence
sentences live once under ``libraries``. A ``corpus`` id appends the
standard validity-case sentence for that format. Callers receive the
flat ``(language, name, formats, docs, evidence)`` row the rest of the
suite already uses.
"""
from __future__ import annotations

import json
from pathlib import Path

CORPUS_TAIL = (
    " Validity cases live in compliance/data/{corpus}/."
    " This library's own reader decodes them."
)


def _require_libraries(raw: dict) -> dict[str, dict]:
    libraries = raw.get("libraries") or {}
    if not isinstance(libraries, dict):
        raise SystemExit("compliance catalog libraries must be an object")
    return libraries


def _rows(raw: object) -> tuple[dict[str, dict], list]:
    if isinstance(raw, list):
        return {}, raw
    if not isinstance(raw, dict):
        raise SystemExit("compliance catalog must be an object or an array")
    rows = raw.get("serializers")
    if not isinstance(rows, list):
        raise SystemExit("compliance catalog is missing serializers")
    return _require_libraries(raw), rows


def expand_entry(entry: dict, libraries: dict[str, dict]) -> tuple[str, str, list[str], str, str]:
    """Return language, name, formats, docs, evidence for one row."""
    lang = str(entry["language"])
    name = str(entry["name"])
    formats = [str(fmt) for fmt in (entry.get("formats") or [])]
    lib_name = entry.get("library")
    lib: dict | None = None
    if lib_name:
        lib = libraries.get(str(lib_name))
        if lib is None:
            raise SystemExit(f"unknown library {lib_name!r} for {lang}/{name}")
    if "docs" in entry and entry["docs"]:
        docs = str(entry["docs"])
    elif lib and lib.get("docs"):
        docs = str(lib["docs"])
    else:
        docs = ""
    if "evidence" in entry:
        evidence = str(entry.get("evidence") or "")
    elif lib and lib.get("evidence"):
        evidence = str(lib["evidence"])
    else:
        evidence = ""
    note = str(entry.get("evidence_note") or "")
    if note:
        evidence = f"{evidence} {note}".strip() if evidence else note
    corpus = entry.get("corpus")
    if corpus:
        evidence = evidence.rstrip() + CORPUS_TAIL.format(corpus=str(corpus))
    if not docs.startswith("http"):
        raise SystemExit(f"docs must be an http(s) URL: {lang}/{name}")
    if not evidence:
        raise SystemExit(f"evidence is empty: {lang}/{name}")
    return lang, name, formats, docs, evidence


def load_catalog(path: Path) -> list[tuple[str, str, list[str], str, str]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    libraries, rows = _rows(raw)
    seen: set[tuple[str, str]] = set()
    out: list[tuple[str, str, list[str], str, str]] = []
    for entry in rows:
        expanded = expand_entry(entry, libraries)
        key = (expanded[0], expanded[1])
        if key in seen:
            raise SystemExit(f"duplicate catalog entry: {key[0]}/{key[1]}")
        seen.add(key)
        out.append(expanded)
    return out
