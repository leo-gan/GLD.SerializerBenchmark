"""
newsmile benchmark wrapper.

Call-path: prepare builds one SmileEncoder and SmileDecoder (untimed).
prepare_data converts dataclasses to dicts. Timed path is encode / decode.

newsmile's SmileEncoder defaults shared_keys=True, and SmileDecoder then
raises "Shared References not setted for keys" on any object whose keys
repeat (a document, or any batch). The row turns shared keys and shared
values off so the same package can decode what it wrote.

float_precision=0 ("auto") stores a float64 as float32 when its 15-digit
text ends in 000. That dropped telemetry n=100 (49.043432448668 came back
as 49.043434143066406). 8 forces Smile double, which matches the suite floats.
"""

from __future__ import annotations

from typing import Any

from newsmile import SmileDecoder, SmileEncoder

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class NewsmileSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "adapted"
    package_name = "newsmile"

    def __init__(self) -> None:
        super().__init__()
        self._encoder = SmileEncoder(shared_keys=False, shared_values=False, float_precision=8)
        self._decoder = SmileDecoder()

    @property
    def name(self) -> str:
        return "newsmile"

    def prepare(self, test_data_name: str, test_data_type: type) -> None:
        super().prepare(test_data_name, test_data_type)
        self._encoder = SmileEncoder(shared_keys=False, shared_values=False, float_precision=8)
        self._decoder = SmileDecoder()

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        return to_dict(obj)

    def serialize_bytes(self, obj: Any) -> bytes:
        return self._encoder.encode(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        return as_plain(self._decoder.decode(data))
