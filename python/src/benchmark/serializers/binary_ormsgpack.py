"""
ormsgpack benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed).
Timed path is ormsgpack.packb / unpackb (the documented dict API, same
shape as orjson). There is no separate stream encoder.
"""

from __future__ import annotations

from typing import Any

import ormsgpack

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class OrmsgpackSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "adapted"
    package_name = "ormsgpack"

    @property
    def name(self) -> str:
        return "ormsgpack"

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        return to_dict(obj)

    def serialize_bytes(self, obj: Any) -> bytes:
        return ormsgpack.packb(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        return as_plain(ormsgpack.unpackb(data))
