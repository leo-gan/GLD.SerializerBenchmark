"""Turn library containers into plain dict/list/scalar values."""

from __future__ import annotations

from typing import Any


def as_plain(value: Any) -> Any:
    """Copy tomlkit, SON, and similar dict subclasses into builtins."""
    if isinstance(value, dict):
        return {str(key): as_plain(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [as_plain(item) for item in value]
    if isinstance(value, bool):
        return bool(value)
    if isinstance(value, int):
        return int(value)
    if isinstance(value, float):
        return float(value)
    if isinstance(value, str):
        return str(value)
    return value
