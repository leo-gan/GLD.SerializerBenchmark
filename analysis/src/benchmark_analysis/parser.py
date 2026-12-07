"""CSV parsing utilities for benchmark data."""

from __future__ import annotations

import csv
import os
from typing import Dict, List, Optional, Tuple

from .config_loader import infer_language_from_path


def parse_csv_file(filepath: str, language_hint: Optional[str] = None) -> Tuple[List[Dict], int]:
    """Parse benchmark CSV file and return (records, skipped_count).

    Supports legacy headers (no Language column) and v1.1+ with Language,
    MemoryPeakBytes, FidelityScore, SerializerVersion.

    The second return value makes skipped/malformed rows auditable by callers.
    """
    records: List[Dict] = []
    skipped = 0
    if not filepath or not os.path.exists(filepath):
        return records, 0

    if language_hint is None:
        language_hint = infer_language_from_path(filepath)
    fallback_lang = (language_hint or "").strip()

    with open(filepath, "r", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        header = next(reader, None)
        if not header:
            return records, 0
        col = {name: i for i, name in enumerate(header)}
        i_lang = col.get("Language", -1)
        i_sos = col.get("StringOrStream", -1)
        i_td = col.get("TestDataName", -1)
        i_reps = col.get("Repetitions", -1)
        i_rep_i = col.get("RepetitionIndex", -1)
        i_ser = col.get("SerializerName", -1)
        i_tser = col.get("TimeSer", -1)
        i_tdes = col.get("TimeDeser", -1)
        i_size = col.get("Size", -1)
        i_ttot = col.get("TimeSerAndDeser", -1)
        i_oser = col.get("OpPerSecSer", -1)
        i_odes = col.get("OpPerSecDeser", -1)
        i_otot = col.get("OpPerSecSerAndDeser", -1)

        opt_int = [
            (name, col[name])
            for name in (
                "MemoryPeakBytes",
                "DataTypeInstanceCount",
                "SizeGzip",
                "SizeZstd",
                "RunOrder",
                "SchedulePosition",
            )
            if name in col
        ]
        i_fid = col.get("FidelityScore", -1)
        i_ver = col.get("SerializerVersion", -1)
        opt_str = [
            (name, col[name])
            for name in ("NativeKind", "StreamMode", "TypeConfigHash")
            if name in col
        ]

        append = records.append
        for row in reader:
            n = len(row)
            try:
                raw_lang = row[i_lang] if 0 <= i_lang < n else ""
                lang = raw_lang.strip() if raw_lang else fallback_lang
                record: Dict = {
                    "Language": lang,
                    "StringOrStream": row[i_sos] if 0 <= i_sos < n else "",
                    "TestDataName": row[i_td] if 0 <= i_td < n else "",
                    "Repetitions": int(row[i_reps] or 0) if 0 <= i_reps < n else 0,
                    "RepetitionIndex": int(row[i_rep_i] or 0) if 0 <= i_rep_i < n else 0,
                    "SerializerName": row[i_ser] if 0 <= i_ser < n else "",
                    "TimeSer": int(float(row[i_tser] or 0)) if 0 <= i_tser < n else 0,
                    "TimeDeser": int(float(row[i_tdes] or 0)) if 0 <= i_tdes < n else 0,
                    "Size": int(float(row[i_size] or 0)) if 0 <= i_size < n else 0,
                    "TimeSerAndDeser": int(float(row[i_ttot] or 0)) if 0 <= i_ttot < n else 0,
                    "OpPerSecSer": float(row[i_oser] or 0) if 0 <= i_oser < n else 0.0,
                    "OpPerSecDeser": float(row[i_odes] or 0) if 0 <= i_odes < n else 0.0,
                    "OpPerSecSerAndDeser": float(row[i_otot] or 0) if 0 <= i_otot < n else 0.0,
                }
                if 0 <= i_fid < n and row[i_fid]:
                    record["FidelityScore"] = float(row[i_fid])
                if 0 <= i_ver < n and row[i_ver]:
                    record["SerializerVersion"] = row[i_ver]
                for name, idx in opt_int:
                    if idx < n and row[idx]:
                        record[name] = int(float(row[idx]))
                for name, idx in opt_str:
                    if idx < n and row[idx]:
                        record[name] = row[idx].strip()
                append(record)
            except (ValueError, KeyError, TypeError) as e:
                skipped += 1
                print(f"Warning: Skipping malformed row: {row}, error: {e}")
    if skipped:
        print(f"Parser: skipped {skipped} malformed row(s) from {filepath}")
    return records, skipped

