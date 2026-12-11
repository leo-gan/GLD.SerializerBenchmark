"""
tomlkit benchmark wrapper.

Call-path: prepare_data converts dataclasses to dicts (untimed). TOML has no
top-level array, so N>1 is wrapped as {"items": [...]} outside the timer and
unwrapped after parse. N=1 stays a table. Timed path is tomlkit.dumps / loads.
"""

from __future__ import annotations

from typing import Any

import tomlkit

from .base import Serializer
from ..converters import to_dict
from .plain import as_plain


class TomlkitSerializer(Serializer):
    native_kind = "dict"
    stream_mode = "adapted"
    package_name = "tomlkit"

    def __init__(self) -> None:
        super().__init__()
        self._wrapped = False

    @property
    def name(self) -> str:
        return "tomlkit"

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
        return tomlkit.dumps(obj).encode("utf-8")

    def deserialize_bytes(self, data: bytes) -> Any:
        decoded = as_plain(tomlkit.loads(data.decode("utf-8")))
        if self._wrapped:
            return decoded["items"]
        return decoded
