"""
serpyco-rs benchmark wrappers.

prepare builds one typed Serializer (``T`` or ``list[T]`` for batch cells) bound
to a codec, so ``dump`` writes bytes and ``load`` parses bytes straight into
dataclasses, with no intermediate dict and no second library.
``serpyco-rs`` uses the JSON codec. ``serpyco-rs-msgpack`` uses the MessagePack
codec on the same types (maps with field names, like ``msgpack`` and ``ormsgpack``).
Timed path:
  dump  /  load
"""

from __future__ import annotations

from typing import Any

from serpyco_rs import JSON, MSGPACK
from serpyco_rs import Serializer as SerpycoCodec

from .base import Serializer


class SerpycoSerializer(Serializer):
    native_kind = "dataclass"
    stream_mode = "adapted"
    package_name = "serpyco-rs"
    codec: Any = JSON

    def __init__(self) -> None:
        super().__init__()
        self._codec: Any = None

    @property
    def name(self) -> str:
        return "serpyco-rs"

    def prepare(self, test_data_name: str, test_data_type: type) -> None:
        super().prepare(test_data_name, test_data_type)
        self._codec = SerpycoCodec(test_data_type, codec=self.codec)

    def serialize_bytes(self, obj: Any) -> bytes:
        return self._codec.dump(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        return self._codec.load(data)


class SerpycoMsgpackSerializer(SerpycoSerializer):
    codec = MSGPACK

    @property
    def name(self) -> str:
        return "serpyco-rs-msgpack"
