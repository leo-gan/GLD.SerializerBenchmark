#!/usr/bin/env python3
"""Author compliance/serializer-standards.json from the compliance catalog.

Runtime source of truth for Standard membership is
compliance/serializer-standards.json. The dashboard classifier and every
language compliance runner read that file. This script authors it from
config/compliance-catalog.json. Shared library citations and corpus tails
in the catalog are expanded before the formats map is written.

    python3 dashboard/scripts/write-compliance-catalog.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_SCRIPTS = Path(__file__).resolve().parent
if str(_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS))

from compliance_catalog import load_catalog  # noqa: E402

CATALOG_JSON = ROOT / "config" / "compliance-catalog.json"
CATALOG: list[tuple[str, str, list[str], str, str]] = load_catalog(CATALOG_JSON)


def main() -> int:
    by_lang: dict[str, dict[str, list[str]]] = {}
    for lang, name, formats, _docs, _evidence in CATALOG:
        by_lang.setdefault(lang, {})[name] = list(formats)
    json_path = ROOT / "compliance" / "serializer-standards.json"
    json_path.write_text(
        json.dumps(
            {"schema": "gld.compliance.serializer-standards/1", "languages": by_lang},
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {json_path.relative_to(ROOT)} ({len(CATALOG)} entries)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
