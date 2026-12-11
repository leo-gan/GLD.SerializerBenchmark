"""
PyMongo bson benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed). A batch is a
list, and BSON's top-level value must be a document, so N>1 is wrapped as
{"items": [...]} outside the timer and unwrapped after decode. N=1 stays a
document. Timed path is bson.encode / bson.decode.
"""

from __future__ import annotations

from typing import Any

import bson

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class BsonSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "adapted"
    package_name = "pymongo"

    def __init__(self) -> None:
        super().__init__()
        self._wrapped = False

    @property
    def name(self) -> str:
        return "bson"

    def prepare(self, test_data_name: str, test_data_type: type) -> None:
        super().prepare(test_data_name, test_data_type)
        self._wrapped = False

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        native = to_dict(obj)
        if isinstance(native, list):
            self._wrapped = True
            return {"items": native}
        self._wrapped = False
        return native

    def serialize_bytes(self, obj: Any) -> bytes:
        return bson.encode(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        decoded = as_plain(bson.decode(data))
        if self._wrapped:
            return decoded["items"]
        return decoded
