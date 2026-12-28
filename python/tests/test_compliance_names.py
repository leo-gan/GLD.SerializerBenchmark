"""Compliance adapter names must match Overview / bench display names."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

# Historical splits that made All look like a subset (adapter name ≠ bench name).
FORBIDDEN_ADAPTER_NAMES = {
    "fastavro",  # bench name is avro
    "protobuf-net",  # C# bench name is ProtoBuf
    "JSON.parse",  # JS bench name is JSON.stringify
}


def test_python_adapter_names_match_bench_when_both_exist():
    from benchmark.serializers.binary_cbor2 import Cbor2Serializer
    from benchmark.serializers.binary_msgpack import MsgpackSerializer
    from benchmark.serializers.human_yaml import PyYamlSerializer
    from benchmark.serializers.json_mashumaro import MashumaroSerializer
    from benchmark.serializers.json_msgspec import (
        MsgspecMessagePackSerializer,
        MsgspecObjectSerializer,
        MsgspecSerializer,
    )
    from benchmark.serializers.json_orjson import OrjsonSerializer
    from benchmark.serializers.json_pydantic import PydanticSerializer
    from benchmark.serializers.json_rapidjson import RapidjsonSerializer
    from benchmark.serializers.json_serpyco import SerpycoMsgpackSerializer, SerpycoSerializer
    from benchmark.serializers.json_stdlib import StdlibJsonSerializer
    from benchmark.serializers.schema_avro import AvroSerializer
    from benchmark.serializers.schema_protobuf import ProtobufSerializer
    from compliance.adapters import builtin_adapters

    bench = {
        StdlibJsonSerializer().name,
        OrjsonSerializer().name,
        MsgspecSerializer().name,
        MsgspecObjectSerializer().name,
        RapidjsonSerializer().name,
        PydanticSerializer().name,
        MashumaroSerializer().name,
        SerpycoSerializer().name,
        SerpycoMsgpackSerializer().name,
        PyYamlSerializer().name,
        Cbor2Serializer().name,
        MsgpackSerializer().name,
        MsgspecMessagePackSerializer().name,
        ProtobufSerializer().name,
        AvroSerializer().name,
    }
    adapters = builtin_adapters()
    names = {a.name for a in adapters}
    assert "fastavro" not in names
    assert "avro" in names
    overlap = names & bench
    assert overlap, "expected shared JSON/YAML/… libraries in both lists"
    # Every adapter that is also a bench library must use the bench spelling.
    assert overlap <= bench


def test_python_runner_filters_to_serializer_standards_json():
    from compliance.adapters import builtin_adapters
    from compliance.mapping import allowed_pairs, filter_adapters

    mapped = allowed_pairs("python")
    filtered = filter_adapters("python", builtin_adapters())
    have = {(a.name, a.format) for a in filtered}
    assert have <= mapped
    # Every mapped public-spec pair the runner can import must be kept.
    raw = {(a.name, a.format) for a in builtin_adapters()}
    assert have == (raw & mapped)


def test_columnar_corpus_is_scored_by_the_pyarrow_adapters():
    from compliance.adapters import builtin_adapters
    from compliance.mapping import allowed_pairs
    from compliance.models import Report
    from compliance.runner import _note_mapping_gaps, run_suites

    pairs = allowed_pairs("python")
    assert ("arrow-ipc", "arrow") in pairs
    assert ("parquet", "parquet") in pairs
    assert ("parquet-uncompressed", "parquet") in pairs
    assert ("orc", "orc") in pairs
    assert ("orc-uncompressed", "orc") in pairs
    assert ("sbe", "sbe") not in pairs

    report = Report()
    _note_mapping_gaps(report, [], formats=["arrow", "parquet", "orc"])
    assert any("arrow-ipc" in e for e in report.adapter_errors)
    assert any("parquet" in e for e in report.adapter_errors)
    assert any("orc" in e for e in report.adapter_errors)

    report = Report()
    _note_mapping_gaps(report, builtin_adapters(), formats=["arrow", "parquet", "orc", "sbe"])
    assert report.adapter_errors == []

    scored = run_suites(formats=["arrow", "parquet", "orc"])
    assert scored.catalog_errors == []
    assert scored.adapter_errors == []
    failed = [row for row in scored.results if row.outcome != "pass"]
    assert not failed, "\n".join(row.failure_block() for row in failed)
    assert len(scored.results) == 4 * 5

    report = Report()
    _note_mapping_gaps(report, [], formats=["json"])
    assert any("json" in e for e in report.adapter_errors)


def test_scientific_corpus_is_scored_by_the_python_libraries():
    from compliance.runner import run_suites

    scored = run_suites(formats=["hdf5", "netcdf", "adios2"])
    assert scored.catalog_errors == []
    assert scored.adapter_errors == []
    failed = [row for row in scored.results if row.outcome != "pass"]
    assert not failed, "\n".join(row.failure_block() for row in failed)
    by_name = {}
    for row in scored.results:
        by_name.setdefault(row.adapter, 0)
        by_name[row.adapter] += 1
    assert by_name == {"h5py": 4, "netCDF4": 4, "adios2": 3}


def test_forbidden_split_names_are_gone_from_python_adapters():
    from compliance.adapters import builtin_adapters

    names = {a.name for a in builtin_adapters()}
    leaked = names & FORBIDDEN_ADAPTER_NAMES
    assert not leaked, f"adapter names that split All from Overview: {sorted(leaked)}"
