"""
ujson benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed).
Timed path is ujson.dumps / ujson.loads only.
"""

from __future__ import annotations

from typing import Any

import ujson

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class UjsonSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "adapted"
    package_name = "ujson"

    @property
    def name(self) -> str:
        return "ujson"

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        return to_dict(obj)

    def serialize_bytes(self, obj: Any) -> bytes:
        # ujson.dumps returns str. UTF-8 bytes are the measured size.
        return ujson.dumps(obj, ensure_ascii=False).encode("utf-8")

    def deserialize_bytes(self, data: bytes) -> Any:
        return as_plain(ujson.loads(data))
