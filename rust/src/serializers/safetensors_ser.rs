//! Official `safetensors` crate on the tensor data set.
//!
//! `serialize` writes the bytes. `SafeTensors::deserialize` borrows the input.
//! `tensor_view` keeps that borrow. `request` is not a tensor document.

use super::{ver, BenchSerializer, NativeKind, StreamMode};
use crate::data::{F32Payload, Fixture, Prompt, Shard, TensorMatrix};
use anyhow::{bail, Result};
use safetensors::tensor::{serialize, Dtype, SafeTensors, TensorView};
use std::collections::HashMap;

const TYPES: &[&str] = &["tensor", "tensor_view", "prompt", "shard"];

struct Named {
    name: &'static str,
    dtype: Dtype,
    shape: Vec<usize>,
    data: Vec<u8>,
}

pub struct SafetensorsSer {
    kind: &'static str,
    native: Vec<Named>,
}

impl Default for SafetensorsSer {
    fn default() -> Self {
        Self {
            kind: "",
            native: Vec::new(),
        }
    }
}

fn f32_le(values: &F32Payload) -> Vec<u8> {
    let mut out = Vec::with_capacity(values.len() * 4);
    for index in 0..values.len() {
        out.extend_from_slice(&values.bit(index).to_le_bytes());
    }
    out
}

fn i64_le(values: &[i64]) -> Vec<u8> {
    let mut out = Vec::with_capacity(values.len() * 8);
    for value in values {
        out.extend_from_slice(&value.to_le_bytes());
    }
    out
}

fn copy_le_pod<T: Copy>(data: &[u8], what: &str) -> Result<Vec<T>> {
    let width = std::mem::size_of::<T>();
    if width == 0 || data.len() % width != 0 {
        bail!("safetensors {what} width");
    }
    let n = data.len() / width;
    // The file is little-endian. One copy fills the owned tensor. Do not zero it first.
    if cfg!(target_endian = "little") {
        let mut out = Vec::<T>::with_capacity(n);
        if n != 0 {
            // Safety: capacity is `n` elements. Every byte is written before `set_len`.
            unsafe {
                std::ptr::copy_nonoverlapping(
                    data.as_ptr(),
                    out.as_mut_ptr().cast::<u8>(),
                    data.len(),
                );
                out.set_len(n);
            }
        }
        return Ok(out);
    }
    bail!("safetensors {what} needs a little-endian host");
}

fn f32s(data: &[u8]) -> Result<Vec<f32>> {
    copy_le_pod(data, "f32")
}

fn i64s(data: &[u8]) -> Result<Vec<i64>> {
    copy_le_pod(data, "i64")
}

fn prepare_native(fixture: &Fixture) -> Result<(&'static str, Vec<Named>)> {
    match fixture {
        Fixture::Tensor(matrix) | Fixture::TensorView(matrix) => Ok((
            if matches!(fixture, Fixture::TensorView(_)) {
                "tensor_view"
            } else {
                "tensor"
            },
            vec![Named {
                name: "values",
                dtype: Dtype::F32,
                shape: vec![matrix.rows as usize, matrix.cols as usize],
                data: f32_le(&matrix.values),
            }],
        )),
        Fixture::Prompt(prompt) => Ok((
            "prompt",
            vec![
                named_i64("input_ids", prompt),
                named_i64("attention_mask", prompt),
                named_i64("position_ids", prompt),
            ],
        )),
        Fixture::Shard(shard) => Ok(("shard", shard_named(shard))),
        _ => bail!("safetensors: {}", fixture.name()),
    }
}

fn named_i64(name: &'static str, prompt: &Prompt) -> Named {
    let values = match name {
        "input_ids" => &prompt.input_ids,
        "attention_mask" => &prompt.attention_mask,
        _ => &prompt.position_ids,
    };
    Named {
        name,
        dtype: Dtype::I64,
        shape: vec![prompt.batch as usize, prompt.seq as usize],
        data: i64_le(values),
    }
}

fn shard_named(shard: &Shard) -> Vec<Named> {
    vec![
        Named {
            name: "tok_emb",
            dtype: Dtype::F32,
            shape: vec![shard.vocab as usize, shard.hidden as usize],
            data: f32_le(&F32Payload::Owned(shard.tok_emb.clone())),
        },
        Named {
            name: "attn",
            dtype: Dtype::F32,
            shape: vec![shard.hidden as usize, shard.hidden as usize],
            data: f32_le(&F32Payload::Owned(shard.attn.clone())),
        },
        Named {
            name: "ffn",
            dtype: Dtype::F32,
            shape: vec![shard.ffn as usize, shard.hidden as usize],
            data: f32_le(&F32Payload::Owned(shard.ffn_weight.clone())),
        },
        Named {
            name: "norm",
            dtype: Dtype::F32,
            shape: vec![shard.hidden as usize],
            data: f32_le(&F32Payload::Owned(shard.norm.clone())),
        },
    ]
}

fn tensor_of(st: &SafeTensors<'_>, name: &str) -> Result<(Vec<usize>, Vec<f32>)> {
    let tensor = st.tensor(name)?;
    if tensor.dtype() != Dtype::F32 {
        bail!("safetensors {name} dtype");
    }
    Ok((tensor.shape().to_vec(), f32s(tensor.data())?))
}

fn prompt_of(st: &SafeTensors<'_>) -> Result<Prompt> {
    let ids = st.tensor("input_ids")?;
    let mask = st.tensor("attention_mask")?;
    let pos = st.tensor("position_ids")?;
    if ids.dtype() != Dtype::I64 || ids.shape().len() != 2 {
        bail!("safetensors prompt shape");
    }
    Ok(Prompt {
        batch: ids.shape()[0] as i32,
        seq: ids.shape()[1] as i32,
        input_ids: i64s(ids.data())?,
        attention_mask: i64s(mask.data())?,
        position_ids: i64s(pos.data())?,
    })
}

fn shard_of(st: &SafeTensors<'_>) -> Result<Shard> {
    let (tok_shape, tok_emb) = tensor_of(st, "tok_emb")?;
    let (_, attn) = tensor_of(st, "attn")?;
    let (ffn_shape, ffn_weight) = tensor_of(st, "ffn")?;
    let (_, norm) = tensor_of(st, "norm")?;
    if tok_shape.len() != 2 || ffn_shape.len() != 2 {
        bail!("safetensors shard shape");
    }
    Ok(Shard {
        vocab: tok_shape[0] as i32,
        hidden: tok_shape[1] as i32,
        ffn: ffn_shape[0] as i32,
        tok_emb,
        attn,
        ffn_weight,
        norm,
    })
}

impl BenchSerializer for SafetensorsSer {
    fn name(&self) -> &'static str {
        "safetensors"
    }

    fn version(&self) -> &'static str {
        ver("safetensors")
    }

    fn stream_mode(&self) -> StreamMode {
        StreamMode::Adapted
    }

    fn native_kind(&self) -> NativeKind {
        NativeKind::Archive
    }

    fn supports(&self, test_data_name: &str) -> bool {
        TYPES.contains(&test_data_name)
    }

    fn prepare(&mut self, fixture: &Fixture) -> Result<()> {
        let (kind, native) = prepare_native(fixture)?;
        self.kind = kind;
        self.native = native;
        Ok(())
    }

    fn serialize_into(&mut self, _fixture: &Fixture, out: &mut Vec<u8>) -> Result<()> {
        let mut views = Vec::with_capacity(self.native.len());
        for item in &self.native {
            let view = TensorView::new(item.dtype, item.shape.clone(), &item.data)
                .map_err(|err| anyhow::anyhow!("safetensors view: {err}"))?;
            views.push((item.name, view));
        }
        let metadata: Option<HashMap<String, String>> = None;
        // `serialize` already allocated the file. Move it. A second copy of the tensor is not the format.
        let bytes =
            serialize(views, metadata).map_err(|err| anyhow::anyhow!("safetensors: {err}"))?;
        if out.is_empty() {
            *out = bytes;
        } else {
            out.extend_from_slice(&bytes);
        }
        Ok(())
    }

    fn deserialize_bytes(&mut self, data: &[u8]) -> Result<Fixture> {
        let st = SafeTensors::deserialize(data)
            .map_err(|err| anyhow::anyhow!("safetensors decode: {err}"))?;
        match self.kind {
            "tensor" => {
                let (shape, values) = tensor_of(&st, "values")?;
                if shape.len() != 2 {
                    bail!("safetensors tensor rank");
                }
                Ok(Fixture::Tensor(TensorMatrix::owned(
                    shape[0] as i32,
                    shape[1] as i32,
                    values,
                )))
            }
            "tensor_view" => {
                let tensor = st
                    .tensor("values")
                    .map_err(|err| anyhow::anyhow!("{err}"))?;
                if tensor.dtype() != Dtype::F32 || tensor.shape().len() != 2 {
                    bail!("safetensors tensor_view");
                }
                let matrix = TensorMatrix::borrowed(
                    tensor.shape()[0] as i32,
                    tensor.shape()[1] as i32,
                    tensor.data(),
                );
                if !matrix.values.borrowed_in(data) {
                    bail!("safetensors tensor_view copied the matrix");
                }
                Ok(Fixture::TensorView(matrix))
            }
            "prompt" => Ok(Fixture::Prompt(prompt_of(&st)?)),
            "shard" => Ok(Fixture::Shard(shard_of(&st)?)),
            _ => bail!("safetensors prepare was not called"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::{make_one, TypeConfig};

    fn small(kind: &str) -> Fixture {
        let cfg = match kind {
            "tensor" | "tensor_view" => serde_json::json!({"rows": 4, "cols": 4}),
            "prompt" => serde_json::json!({"batch": 1, "seq": 4, "vocab": 50}),
            _ => serde_json::json!({"vocab": 4, "hidden": 4, "ffn": 4}),
        };
        make_one(kind, 42, 0, &TypeConfig::from_value(cfg)).unwrap()
    }

    #[test]
    fn tensor_set_roundtrip_and_view_borrows() {
        let mut ser = SafetensorsSer::default();
        assert!(ser.supports("shard"));
        assert!(!ser.supports("request"));
        assert!(!ser.supports("message"));
        for kind in ["tensor", "tensor_view", "prompt", "shard"] {
            let fx = small(kind);
            ser.prepare(&fx).unwrap();
            let bytes = ser.serialize_bytes(&fx).unwrap();
            let got = ser.deserialize_bytes(&bytes).unwrap();
            assert_eq!(got, fx, "{kind}");
            if kind == "tensor_view" {
                let Fixture::TensorView(matrix) = got else {
                    panic!("view");
                };
                assert!(matrix.values.borrowed_in(&bytes));
            }
        }
    }
}
