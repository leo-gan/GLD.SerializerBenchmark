"""
plistlib benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed).
Timed path is plistlib.dumps / loads. Stream uses dump / load.
The format is the stdlib default (binary plist).
"""

from __future__ import annotations

import io
import plistlib
from typing import Any

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class PlistlibSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "native"

    @property
    def name(self) -> str:
        return "plistlib"

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        return to_dict(obj)

    def serialize_bytes(self, obj: Any) -> bytes:
        return plistlib.dumps(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        return as_plain(plistlib.loads(data))

    def serialize_stream(self, obj: Any, stream: io.BytesIO) -> None:
        plistlib.dump(obj, stream)

    def deserialize_stream(self, stream: io.BytesIO) -> Any:
        stream.seek(0)
        return as_plain(plistlib.load(stream))
