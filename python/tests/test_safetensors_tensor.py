"""Safetensors round trip on the tensor types it can carry."""

import struct

from benchmark.data_v2.fidelity import fidelity_tensor
from benchmark.data_v2.models import Prompt, Shard, TensorMatrix
from benchmark.serializers.binary_safetensors import SafetensorsSerializer


def _neg0() -> float:
    return struct.unpack("<f", struct.pack("<I", 0x80000000))[0]


def _qnan() -> float:
    return struct.unpack("<f", struct.pack("<I", 0x7FC00000))[0]


def test_safetensors_tensor_prompt_and_shard_roundtrip():
    ser = SafetensorsSerializer()
    assert ser.supports("tensor")
    assert not ser.supports("tensor_view")
    assert not ser.supports("request")
    assert not ser.supports("message")

    matrix = TensorMatrix(rows=2, cols=2, values=[_neg0(), _qnan(), 1.5, -2.0])
    ser.prepare("tensor", TensorMatrix)
    raw = ser.serialize_bytes(ser.prepare_data(matrix, "tensor", TensorMatrix))
    assert fidelity_tensor(matrix, ser.deserialize_bytes(raw)) == 1.0

    prompt = Prompt(
        batch=1, seq=3, input_ids=[1, 2, 0], attention_mask=[1, 1, 0], position_ids=[0, 1, 2]
    )
    ser.prepare("prompt", Prompt)
    raw = ser.serialize_bytes(ser.prepare_data(prompt, "prompt", Prompt))
    assert fidelity_tensor(prompt, ser.deserialize_bytes(raw)) == 1.0

    shard = Shard(
        vocab=2,
        hidden=2,
        ffn=1,
        tok_emb=[_neg0(), _qnan(), 1.0, 2.0],
        attn=[0.0, 1.0, 2.0, 3.0],
        ffn_weight=[4.0, 5.0],
        norm=[_neg0(), 1.0],
    )
    ser.prepare("shard", Shard)
    raw = ser.serialize_bytes(ser.prepare_data(shard, "shard", Shard))
    assert fidelity_tensor(shard, ser.deserialize_bytes(raw)) == 1.0
