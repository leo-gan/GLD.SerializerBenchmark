"""Safetensors on the tensor data set.

The timed calls are ``safetensors.numpy.save`` and ``load``. ``prepare_data``
builds the named contiguous arrays. ``load`` copies into a new array and the
returned matrix keeps that array, so the clock is the library copy.
``tensor_view`` is not this row. ``request`` is not a tensor document.
"""

from __future__ import annotations

import struct
from typing import Any

import numpy as np

from ..data_v2.models import Prompt, Shard, TensorMatrix
from .base import Serializer

_TYPES = frozenset({"tensor", "prompt", "shard"})


def _f32_bits(value: float) -> int:
    return struct.unpack("<I", struct.pack("<f", float(value)))[0]


def _f32(values: list[float], shape: tuple[int, ...]) -> np.ndarray:
    raw = b"".join(struct.pack("<I", _f32_bits(value)) for value in values)
    return np.frombuffer(raw, dtype="<f4").reshape(shape).copy()


def _i64(values: list[int], shape: tuple[int, ...]) -> np.ndarray:
    raw = b"".join(struct.pack("<q", int(value)) for value in values)
    return np.frombuffer(raw, dtype="<i8").reshape(shape).copy()


def _kept(arr: np.ndarray, dtype: str) -> np.ndarray:
    """The array ``load`` already copied. Do not walk it into Python scalars."""
    out = np.asarray(arr)
    want = np.dtype(dtype)
    if out.dtype != want or not out.flags.c_contiguous:
        return np.ascontiguousarray(out, dtype=want)
    return out


def native_tensors(obj: Any, type_id: str) -> dict[str, np.ndarray]:
    """Named arrays for one tensor type. Called from ``prepare_data``."""
    if type_id == "tensor":
        matrix = obj if isinstance(obj, TensorMatrix) else None
        if matrix is None:
            raise TypeError(f"safetensors tensor expects TensorMatrix, got {type(obj)!r}")
        return {"values": _f32(matrix.values, (matrix.rows, matrix.cols))}
    if type_id == "prompt":
        prompt = obj if isinstance(obj, Prompt) else None
        if prompt is None:
            raise TypeError(f"safetensors prompt expects Prompt, got {type(obj)!r}")
        shape = (prompt.batch, prompt.seq)
        return {
            "input_ids": _i64(prompt.input_ids, shape),
            "attention_mask": _i64(prompt.attention_mask, shape),
            "position_ids": _i64(prompt.position_ids, shape),
        }
    if type_id == "shard":
        shard = obj if isinstance(obj, Shard) else None
        if shard is None:
            raise TypeError(f"safetensors shard expects Shard, got {type(obj)!r}")
        return {
            "tok_emb": _f32(shard.tok_emb, (shard.vocab, shard.hidden)),
            "attn": _f32(shard.attn, (shard.hidden, shard.hidden)),
            "ffn": _f32(shard.ffn_weight, (shard.ffn, shard.hidden)),
            "norm": _f32(shard.norm, (shard.hidden,)),
        }
    raise TypeError(f"safetensors has no native form for {type_id}")


def domain_tensors(loaded: dict[str, np.ndarray], type_id: str) -> Any:
    """Wrap the arrays ``load`` returned. The copy already happened in ``load``."""
    if type_id == "tensor":
        values = _kept(loaded["values"], "<f4")
        if values.ndim != 2:
            values = values.reshape(1, -1)
        return TensorMatrix(rows=int(values.shape[0]), cols=int(values.shape[1]), values=values)
    if type_id == "prompt":
        ids = _kept(loaded["input_ids"], "<i8")
        mask = _kept(loaded["attention_mask"], "<i8")
        pos = _kept(loaded["position_ids"], "<i8")
        if ids.ndim != 2:
            raise ValueError("safetensors prompt rank")
        return Prompt(
            batch=int(ids.shape[0]),
            seq=int(ids.shape[1]),
            input_ids=ids,
            attention_mask=mask,
            position_ids=pos,
        )
    if type_id == "shard":
        tok = _kept(loaded["tok_emb"], "<f4")
        attn = _kept(loaded["attn"], "<f4")
        ffn = _kept(loaded["ffn"], "<f4")
        norm = _kept(loaded["norm"], "<f4")
        if tok.ndim != 2 or ffn.ndim != 2:
            raise ValueError("safetensors shard rank")
        return Shard(
            vocab=int(tok.shape[0]),
            hidden=int(tok.shape[1]),
            ffn=int(ffn.shape[0]),
            tok_emb=tok,
            attn=attn,
            ffn_weight=ffn,
            norm=norm,
        )
    raise TypeError(f"safetensors has no domain form for {type_id}")


class SafetensorsSerializer(Serializer):
    """Hugging Face ``safetensors`` NumPy bytes API. Tensor set only."""

    package_name = "safetensors"
    stream_mode = "adapted"
    native_kind = "dict"

    def __init__(self) -> None:
        self._type_id = ""

    @property
    def name(self) -> str:
        return "safetensors"

    def supports(self, test_data_name: str) -> bool:
        return test_data_name in _TYPES

    def prepare(self, test_data_name: str, test_data_type: type) -> None:
        super().prepare(test_data_name, test_data_type)
        self._type_id = test_data_name

    def prepare_data(self, obj: Any, test_data_name: str, test_data_type: type) -> Any:
        self._type_id = test_data_name
        return native_tensors(obj, test_data_name)

    def serialize_bytes(self, obj: Any) -> bytes:
        from safetensors.numpy import save

        return save(obj)

    def deserialize_bytes(self, data: bytes) -> Any:
        from safetensors.numpy import load

        return domain_tensors(load(data), self._type_id)
