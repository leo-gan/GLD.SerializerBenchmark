"""
FlexBuffers benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed).
Timed path is flatbuffers.flexbuffers.Dumps / Loads. No schema.
"""

from __future__ import annotations

from typing import Any

from flatbuffers import flexbuffers

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class FlexbuffersSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "adapted"
    package_name = "flatbuffers"

    @property
    def name(self) -> str:
        return "flexbuffers"

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        return to_dict(obj)

    def serialize_bytes(self, obj: Any) -> bytes:
        raw = flexbuffers.Dumps(obj)
        return raw if isinstance(raw, bytes) else bytes(raw)

    def deserialize_bytes(self, data: bytes) -> Any:
        return as_plain(flexbuffers.Loads(data))
