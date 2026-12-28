"""Decode/encode adapters over libraries already in the Python runner."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Callable

DecodeFn = Callable[[bytes], Any]
EncodeFn = Callable[[Any], bytes]


def _package_version(distribution_name: str) -> str:
    if not distribution_name:
        return ""
    if distribution_name == "stdlib":
        import sys

        return sys.version.split()[0]
    if distribution_name == "gld-kiln-asm":
        return "0.2.0"
    try:
        from importlib.metadata import PackageNotFoundError, version

        return version(distribution_name)
    except PackageNotFoundError:
        return ""
    except Exception:
        return ""


@dataclass(frozen=True)
class Adapter:
    name: str
    format: str
    decode: DecodeFn
    encode: EncodeFn | None = None
    notes: str = ""
    package_name: str = ""

    @property
    def version(self) -> str:
        return _package_version(self.package_name)


def _pydantic_decode(data: bytes) -> Any:
    from typing import Any as TypingAny

    from pydantic import TypeAdapter

    return TypeAdapter(TypingAny).validate_json(data)


def _mashumaro_decode(data: bytes) -> Any:
    from typing import Any as TypingAny

    from mashumaro.codecs.orjson import ORJSONDecoder

    return ORJSONDecoder(TypingAny).decode(data)


@lru_cache(maxsize=1)
def _serpyco_any() -> Any:
    from serpyco_rs import JSON, Serializer

    return Serializer(Any, codec=JSON)


def _serpyco_decode(data: bytes) -> Any:
    return _serpyco_any().load(data)


@lru_cache(maxsize=1)
def _serpyco_msgpack_any() -> Any:
    from serpyco_rs import MSGPACK, Serializer

    return Serializer(Any, codec=MSGPACK)


def _serpyco_msgpack_decode(data: bytes) -> Any:
    return _serpyco_msgpack_any().load(data)


def _plist_decode(data: bytes) -> Any:
    import plistlib

    return plistlib.loads(data)


def _json_stdlib_decode(data: bytes) -> Any:
    import json

    return json.loads(data)


def _json_stdlib_encode(obj: Any) -> bytes:
    import json

    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode(
        "utf-8"
    )


def _orjson_decode(data: bytes) -> Any:
    import orjson

    return orjson.loads(data)


def _orjson_encode(obj: Any) -> bytes:
    import orjson

    return orjson.dumps(obj)


def _ujson_decode(data: bytes) -> Any:
    import ujson

    return ujson.loads(data)


def _ujson_encode(obj: Any) -> bytes:
    import ujson

    return ujson.dumps(obj, ensure_ascii=False).encode("utf-8")


def _ormsgpack_decode(data: bytes) -> Any:
    import ormsgpack

    return ormsgpack.unpackb(data)


def _ormsgpack_encode(obj: Any) -> bytes:
    import ormsgpack

    return ormsgpack.packb(obj)


def _tomlkit_decode(data: bytes) -> Any:
    import tomlkit

    return tomlkit.loads(data.decode("utf-8"))


def _msgspec_json_decode(data: bytes) -> Any:
    import msgspec

    return msgspec.json.decode(data)


def _msgspec_json_encode(obj: Any) -> bytes:
    import msgspec

    return msgspec.json.encode(obj)


def _rapidjson_decode(data: bytes) -> Any:
    import rapidjson

    return rapidjson.loads(data)


def _rapidjson_encode(obj: Any) -> bytes:
    import rapidjson

    return rapidjson.dumps(obj, ensure_ascii=False).encode("utf-8")


def _yaml_decode(data: bytes) -> Any:
    import yaml

    return yaml.safe_load(data)


def _toon_format_decode(data: bytes) -> Any:
    from toon_format import decode

    return decode(data.decode("utf-8"))


def _toons_decode(data: bytes) -> Any:
    import toons

    return toons.loads(data.decode("utf-8"))


def _ctoon_decode(data: bytes) -> Any:
    import ctoon

    return ctoon.loads(data.decode("utf-8"))


def _yaml_encode(obj: Any) -> bytes:
    import yaml

    return yaml.safe_dump(obj, allow_unicode=True, default_flow_style=False, sort_keys=False).encode(
        "utf-8"
    )


def _toml_decode(data: bytes) -> Any:
    import tomllib

    return tomllib.loads(data.decode("utf-8"))


def _cbor2_decode(data: bytes) -> Any:
    import cbor2

    return cbor2.loads(data)


def _cbor2_encode(obj: Any) -> bytes:
    import cbor2

    return cbor2.dumps(obj)


def _msgpack_decode(data: bytes) -> Any:
    import msgpack

    return msgpack.unpackb(data, raw=False, strict_map_key=False)


def _msgpack_encode(obj: Any) -> bytes:
    import msgpack

    return msgpack.packb(obj, use_bin_type=True)


def _msgspec_msgpack_decode(data: bytes) -> Any:
    import msgspec

    return msgspec.msgpack.decode(data)


def _msgspec_msgpack_encode(obj: Any) -> bytes:
    import msgspec

    return msgspec.msgpack.encode(obj)


_PROTO_CLS = None


def _proto_doc_class():
    global _PROTO_CLS
    if _PROTO_CLS is not None:
        return _PROTO_CLS
    from google.protobuf import descriptor_pb2, descriptor_pool, message_factory

    file_proto = descriptor_pb2.FileDescriptorProto()
    file_proto.name = "compliance_doc.proto"
    file_proto.package = "cmp"
    file_proto.syntax = "proto3"
    msg = file_proto.message_type.add()
    msg.name = "Doc"
    for name, number, typ in (("n", 1, 5), ("s", 2, 9), ("ok", 3, 8), ("tags", 4, 5)):
        field = msg.field.add()
        field.name = name
        field.number = number
        field.type = typ
        field.label = 3 if name == "tags" else 1
    pool = descriptor_pool.DescriptorPool()
    pool.Add(file_proto)
    _PROTO_CLS = message_factory.GetMessageClass(pool.FindMessageTypeByName("cmp.Doc"))
    return _PROTO_CLS


def _protobuf_decode(data: bytes) -> Any:
    from .context import current_schema

    schema = current_schema.get()
    cls = _proto_doc_class()
    if schema == "json":
        from google.protobuf.json_format import Parse

        msg = cls()
        Parse(data.decode("utf-8"), msg, ignore_unknown_fields=True)
        return {"n": msg.n, "s": msg.s, "ok": msg.ok, "tags": list(msg.tags)}
    msg = cls()
    msg.ParseFromString(data)
    return {"n": msg.n, "s": msg.s, "ok": msg.ok, "tags": list(msg.tags)}


def _avro_decode(data: bytes) -> Any:
    import io

    import fastavro

    from .context import current_schema

    schema = current_schema.get() or "int"
    return fastavro.schemaless_reader(io.BytesIO(data), schema)


def _bson_decode(data: bytes) -> Any:
    try:
        import bson
    except ImportError as exc:
        raise ImportError("bson") from exc
    if hasattr(bson, "decode"):
        return bson.decode(data)
    return bson.BSON(data).decode()


def _flexbuffers_decode(data: bytes) -> Any:
    from flatbuffers import flexbuffers

    root = flexbuffers.GetRoot(bytearray(data))
    return root.Value


def _ion_decode(data: bytes) -> Any:
    from amazon.ion.simpleion import loads

    return loads(data, single_value=False)


def _ubjson_decode(data: bytes) -> Any:
    import ubjson

    return ubjson.loadb(data)


def _smile_decode(data: bytes) -> Any:
    from newsmile import SmileDecoder

    return SmileDecoder().decode(data)


def _amf_plain(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): _amf_plain(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_amf_plain(item) for item in value]
    return value


def _pyamf_decode(encoding: int):
    def decode(data: bytes) -> Any:
        import pyamf

        try:
            value = next(pyamf.decode(data, encoding=encoding))
        except StopIteration as exc:
            raise ValueError("empty AMF value") from exc
        return _amf_plain(value)

    return decode


def _pyamf0_decode(data: bytes) -> Any:
    import pyamf

    return _pyamf_decode(pyamf.AMF0)(data)


def _pyamf3_decode(data: bytes) -> Any:
    import pyamf

    return _pyamf_decode(pyamf.AMF3)(data)


def _arrow_ipc_decode(data: bytes) -> Any:
    import pyarrow as pa

    with pa.ipc.open_stream(pa.BufferReader(data)) as reader:
        return reader.read_all().to_pylist()


def _parquet_decode(data: bytes) -> Any:
    import pyarrow as pa
    import pyarrow.parquet as pq

    return pq.read_table(pa.BufferReader(data)).to_pylist()


def _orc_decode(data: bytes) -> Any:
    import pyarrow as pa
    import pyarrow.orc as orc

    return orc.read_table(pa.BufferReader(data)).to_pylist()


def _write_temp(data: bytes, suffix: str) -> str:
    import os
    import tempfile

    fd, path = tempfile.mkstemp(prefix="gld-cmp-", suffix=suffix)
    os.close(fd)
    try:
        with open(path, "wb") as handle:
            handle.write(data)
    except Exception:
        os.unlink(path)
        raise
    return path


def _safetensors_decode(data: bytes) -> Any:
    """Accept a buffer the safetensors deserializer can open."""
    from safetensors import deserialize

    loaded = deserialize(data)
    if not loaded:
        raise ValueError("safetensors document has no tensors")
    return loaded


def _h5py_decode(data: bytes) -> Any:
    """Accept only what h5py.is_hdf5 accepts. Not a hand-rolled magic check."""
    import os

    import h5py

    path = _write_temp(data, ".h5")
    try:
        if not h5py.is_hdf5(path):
            raise ValueError("h5py.is_hdf5 rejected the file")
        return True
    finally:
        os.unlink(path)


def _netcdf4_decode(data: bytes) -> Any:
    """Open the bytes with netCDF4.Dataset. A short header is not a file."""
    import os

    import netCDF4

    path = _write_temp(data, ".nc")
    dataset = None
    try:
        dataset = netCDF4.Dataset(path, "r")
        return str(dataset.data_model)
    finally:
        if dataset is not None:
            dataset.close()
        os.unlink(path)


def _adios2_decode(data: bytes) -> Any:
    """Score adios2.Stream on a directory, not another library's BP5 bytes.

    The catalog input is a directory entry name. An empty name is an empty
    directory, which this library must refuse. Any other name must be a file
    this library writes in a one-step BP5 directory, and this library must
    read that directory back. Official BP5 is not opened with gld-adios2.
    """
    import os
    import shutil
    import tempfile

    import adios2

    marker = data.decode("utf-8")
    if marker == "":
        path = tempfile.mkdtemp(prefix="gld-cmp-adios-empty-")
        try:
            with adios2.Stream(path, "r") as stream:
                return {"steps": sum(1 for _ in stream.steps())}
        finally:
            shutil.rmtree(path, ignore_errors=True)
    if marker != os.path.basename(marker) or marker in {".", ".."}:
        raise ValueError("adios2 marker must be one file name")
    root = tempfile.mkdtemp(prefix="gld-cmp-adios-")
    try:
        with adios2.Stream(root, "w") as stream:
            stream.write("grid", [1.0])
        if not os.path.isfile(os.path.join(root, marker)):
            raise ValueError(f"adios2 did not write {marker}")
        got = None
        with adios2.Stream(root, "r") as stream:
            for _ in stream.steps():
                got = stream.read("grid")
                break
        if got is None:
            raise ValueError("adios2 read produced no step")
        return marker
    finally:
        shutil.rmtree(root, ignore_errors=True)


def _kiln_asm_decode(data: bytes) -> Any:
    """Decode Kiln wire v2 compliance vectors via the CPython C extension."""
    import json

    from benchmark.serializers import _kiln_asm_ext  # type: ignore[import-not-found]
    from .context import current_schema

    schema = current_schema.get()
    if schema == "tensor-v2" or schema is None:
        tag = 0
    elif schema == "frame":
        tag = 1
    elif isinstance(schema, dict):
        typ = schema.get("type")
        if typ == "struct":
            tag = 2
        elif typ == "list":
            elem = schema.get("element")
            if elem == "f32":
                tag = 3
            elif elem == "str":
                tag = 4
            elif elem == "struct{a:i64}":
                tag = 5
            else:
                raise ValueError(f"unsupported kiln list element: {elem!r}")
        else:
            raise ValueError(f"unsupported kiln schema type: {typ!r}")
    else:
        raise ValueError(f"unsupported kiln schema: {schema!r}")
    return json.loads(_kiln_asm_ext.compliance_decode_json(data, tag))


def builtin_adapters() -> list[Adapter]:
    """Adapters that can be constructed; missing optional imports are skipped."""
    specs: list[tuple[str, str, DecodeFn, EncodeFn | None, str, str]] = [
        ("json", "json", _json_stdlib_decode, _json_stdlib_encode, "Python stdlib json", "stdlib"),
        ("orjson", "json", _orjson_decode, _orjson_encode, "orjson", "orjson"),
        ("ujson", "json", _ujson_decode, _ujson_encode, "ujson", "ujson"),
        ("msgspec", "json", _msgspec_json_decode, _msgspec_json_encode, "msgspec.json", "msgspec"),
        (
            "msgspec-object",
            "json",
            _msgspec_json_decode,
            _msgspec_json_encode,
            "msgspec.json (same codec as msgspec; benchmark row uses default Structs)",
            "msgspec",
        ),
        ("rapidjson", "json", _rapidjson_decode, _rapidjson_encode, "python-rapidjson", "python-rapidjson"),
        ("pydantic", "json", _pydantic_decode, None, "pydantic TypeAdapter(Any).validate_json", "pydantic"),
        ("mashumaro", "json", _mashumaro_decode, None, "mashumaro ORJSONDecoder(Any)", "mashumaro"),
        ("serpyco-rs", "json", _serpyco_decode, None, "serpyco-rs Serializer(Any, codec=JSON)", "serpyco-rs"),
        ("yaml", "yaml", _yaml_decode, _yaml_encode, "PyYAML safe_load (YAML 1.1)", "PyYAML"),
        ("toon-format", "toon", _toon_format_decode, None, "toon_format.decode", "toon-format"),
        ("toons", "toon", _toons_decode, None, "toons.loads", "toons"),
        ("ctoon", "toon", _ctoon_decode, None, "ctoon.loads", "ctoon"),
        ("tomllib", "toml", _toml_decode, None, "Python 3.11+ tomllib (TOML 1.0)", "stdlib"),
        ("tomlkit", "toml", _tomlkit_decode, None, "tomlkit TOML 1.0", "tomlkit"),
        ("cbor2", "cbor", _cbor2_decode, _cbor2_encode, "cbor2", "cbor2"),
        ("msgpack", "msgpack", _msgpack_decode, _msgpack_encode, "msgpack (use_bin_type=True)", "msgpack"),
        ("ormsgpack", "msgpack", _ormsgpack_decode, _ormsgpack_encode, "ormsgpack", "ormsgpack"),
        (
            "msgspec-msgpack",
            "msgpack",
            _msgspec_msgpack_decode,
            _msgspec_msgpack_encode,
            "msgspec.msgpack",
            "msgspec",
        ),
        (
            "serpyco-rs-msgpack",
            "msgpack",
            _serpyco_msgpack_decode,
            None,
            "serpyco-rs Serializer(Any, codec=MSGPACK)",
            "serpyco-rs",
        ),
        ("protobuf", "protobuf", _protobuf_decode, None, "google.protobuf wire / JSON mapping", "protobuf"),
        ("avro", "avro", _avro_decode, None, "fastavro schemaless binary", "fastavro"),
        ("bson", "bson", _bson_decode, None, "pymongo bson", "pymongo"),
        (
            "flexbuffers",
            "flatbuffers",
            _flexbuffers_decode,
            None,
            "flatbuffers.flexbuffers",
            "flatbuffers",
        ),
        (
            "flatbuffers",
            "flatbuffers",
            _flexbuffers_decode,
            None,
            "flatbuffers table/flexbuffers (same package)",
            "flatbuffers",
        ),
        ("amazon-ion", "ion", _ion_decode, None, "amazon.ion simpleion", "amazon-ion"),
        ("py-ubjson", "ubjson", _ubjson_decode, None, "py-ubjson (Draft 12)", "py-ubjson"),
        ("newsmile", "smile", _smile_decode, None, "newsmile SmileDecoder", "newsmile"),
        ("py3amf-amf0", "amf0", _pyamf0_decode, None, "Py3AMF AMF0", "Py3AMF"),
        ("py3amf-amf3", "amf3", _pyamf3_decode, None, "Py3AMF AMF3", "Py3AMF"),
        ("plistlib", "plist", _plist_decode, None, "Python stdlib plistlib", "stdlib"),
        ("arrow-ipc", "arrow", _arrow_ipc_decode, None, "pyarrow IPC stream reader", "pyarrow"),
        ("parquet", "parquet", _parquet_decode, None, "pyarrow Parquet reader", "pyarrow"),
        ("parquet-uncompressed", "parquet", _parquet_decode, None, "pyarrow Parquet reader", "pyarrow"),
        ("orc", "orc", _orc_decode, None, "pyarrow ORC reader", "pyarrow"),
        ("orc-uncompressed", "orc", _orc_decode, None, "pyarrow ORC reader", "pyarrow"),
        ("h5py", "hdf5", _h5py_decode, None, "h5py.is_hdf5", "h5py"),
        ("safetensors", "safetensors", _safetensors_decode, None, "safetensors.deserialize", "safetensors"),
        ("netCDF4", "netcdf", _netcdf4_decode, None, "netCDF4.Dataset open", "netCDF4"),
        ("adios2", "adios2", _adios2_decode, None, "adios2.Stream BP5 write then read", "adios2"),
        (
            "gld-kiln-asm",
            "kiln",
            _kiln_asm_decode,
            None,
            "gld-kiln-asm 0.2.0 CPython C extension over libkiln_asm_bench.a",
            "gld-kiln-asm",
        ),
    ]
    out: list[Adapter] = []
    for name, fmt, dec, enc, notes, package in specs:
        try:
            # Probe decode with empty input so import errors surface here.
            dec(b"")
        except Exception as exc:  # noqa: BLE001 — probe only
            if isinstance(exc, (ImportError, ModuleNotFoundError)):
                continue
        out.append(
            Adapter(
                name=name,
                format=fmt,
                decode=dec,
                encode=enc,
                notes=notes,
                package_name=package,
            )
        )
    return out
