"""Round-trip the new schemaless Python rows on suite records and batches."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from benchmark.comparer import compare
from benchmark.data_v2 import make_one
from benchmark.runner_v2 import ALL_SERIALIZERS

NEW = {
    "ujson",
    "ormsgpack",
    "bson",
    "py-ubjson",
    "newsmile",
    "flexbuffers",
    "plistlib",
    "tomlkit",
    "marshal",
}
SUITE = ("message", "document", "telemetry", "strings", "event")


def _serializers():
    found = [ser for ser in ALL_SERIALIZERS if ser.name in NEW]
    assert {ser.name for ser in found} == NEW
    return found


@pytest.mark.parametrize("type_id", SUITE)
def test_new_rows_roundtrip_one_record(type_id: str):
    original = make_one(type_id, {}, 42)
    for ser in _serializers():
        ser.prepare(type_id, type(original))
        native = ser.prepare_data(original, type_id, type(original))
        out = ser.deserialize_bytes(ser.serialize_bytes(native))
        ok, err = compare(original, out)
        assert ok, f"{ser.name}/{type_id}: {err}"
        assert ser.version, ser.name


@pytest.mark.parametrize("type_id", SUITE)
def test_new_rows_roundtrip_a_batch(type_id: str):
    batch = [make_one(type_id, {}, 42, instance_index=i) for i in range(3)]
    for ser in _serializers():
        ser.prepare(type_id, list)
        native = ser.prepare_data(batch, type_id, list)
        out = ser.deserialize_bytes(ser.serialize_bytes(native))
        ok, err = compare(batch, out)
        assert ok, f"{ser.name}/{type_id} batch: {err}"
