"""
marshal benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed). Timed path is
stdlib marshal.dumps / loads. marshal is a CPython memory format, not a public
interchange spec, and loads executes no code but is still version-fragile.
Stream uses marshal.dump / load.
"""

from __future__ import annotations

import io
import marshal
from typing import Any

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class MarshalSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "native"

    @property
    def name(self) -> str:
        return "marshal"

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        return to_dict(obj)

    def serialize_bytes(self, obj: Any) -> bytes:
        return marshal.dumps(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        return as_plain(marshal.loads(data))

    def serialize_stream(self, obj: Any, stream: io.BytesIO) -> None:
        marshal.dump(obj, stream)

    def deserialize_stream(self, stream: io.BytesIO) -> Any:
        stream.seek(0)
        return as_plain(marshal.load(stream))
