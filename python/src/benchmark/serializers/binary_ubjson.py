"""
py-ubjson benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed).
Timed path is ubjson.dumpb / loadb. Stream uses dump / load on the buffer.
"""

from __future__ import annotations

import io
from typing import Any

import ubjson

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class UbjsonSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "native"
    package_name = "py-ubjson"

    @property
    def name(self) -> str:
        return "py-ubjson"

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        return to_dict(obj)

    def serialize_bytes(self, obj: Any) -> bytes:
        return ubjson.dumpb(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        return as_plain(ubjson.loadb(data))

    def serialize_stream(self, obj: Any, stream: io.BytesIO) -> None:
        ubjson.dump(obj, stream)

    def deserialize_stream(self, stream: io.BytesIO) -> Any:
        stream.seek(0)
        return as_plain(ubjson.load(stream))
