"""
serpyco-rs benchmark wrapper.

prepare builds one typed Serializer (``T`` or ``list[T]`` for batch cells) bound
to the JSON codec, so ``dump`` writes JSON bytes and ``load`` parses bytes straight
into dataclasses, with no intermediate dict and no second JSON library.
Timed path:
  dump  /  load
"""

from __future__ import annotations

from typing import Any

from serpyco_rs import JSON
from serpyco_rs import Serializer as SerpycoCodec

from .base import Serializer


class SerpycoSerializer(Serializer):
    native_kind = "dataclass"
    stream_mode = "adapted"

    def __init__(self) -> None:
        super().__init__()
        self._codec: Any = None

    @property
    def name(self) -> str:
        return "serpyco-rs"

    def prepare(self, test_data_name: str, test_data_type: type) -> None:
        super().prepare(test_data_name, test_data_type)
        self._codec = SerpycoCodec(test_data_type, codec=JSON)

    def serialize_bytes(self, obj: Any) -> bytes:
        return self._codec.dump(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        return self._codec.load(data)
