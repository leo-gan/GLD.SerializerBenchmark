/**
 * tensorfile reads and writes Safetensors bytes.
 * prepare builds the named tensors. serialize calls write. deserialize calls read.
 * tensor_view keeps the Float32Array only when it is a subarray of the payload.
 * request is not a tensor document.
 */

import { read, write } from 'tensorfile';
import { pkgVersion } from './common.js';

const TYPES = new Set(['tensor', 'tensor_view', 'prompt', 'shard']);

function f32Bytes(values) {
  const out = new Uint8Array(values.length * 4);
  const view = new DataView(out.buffer);
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (value != null && typeof value === 'object' && value.kind === 'f32') {
      view.setUint32(i * 4, Number(value.bits & 0xffffffffn), true);
    } else {
      view.setFloat32(i * 4, value, true);
    }
  }
  return out;
}

function i64Bytes(values) {
  const out = new BigInt64Array(values.length);
  for (let i = 0; i < values.length; i++) out[i] = BigInt(values[i]);
  return new Uint8Array(out.buffer);
}

function nativeOf(typeId, value) {
  if (typeId === 'tensor' || typeId === 'tensor_view') {
    return {
      values: { dtype: 'F32', shape: [value.rows, value.cols], data: f32Bytes(value.values) },
    };
  }
  if (typeId === 'prompt') {
    const shape = [value.batch, value.seq];
    return {
      input_ids: { dtype: 'I64', shape, data: i64Bytes(value.input_ids) },
      attention_mask: { dtype: 'I64', shape, data: i64Bytes(value.attention_mask) },
      position_ids: { dtype: 'I64', shape, data: i64Bytes(value.position_ids) },
    };
  }
  if (typeId === 'shard') {
    return {
      tok_emb: { dtype: 'F32', shape: [value.vocab, value.hidden], data: f32Bytes(value.tok_emb) },
      attn: { dtype: 'F32', shape: [value.hidden, value.hidden], data: f32Bytes(value.attn) },
      ffn: { dtype: 'F32', shape: [value.ffn, value.hidden], data: f32Bytes(value.ffn_weight) },
      norm: { dtype: 'F32', shape: [value.hidden], data: f32Bytes(value.norm) },
    };
  }
  throw new Error(`safetensors has no native form for ${typeId}`);
}

function asF32View(bytes, length) {
  if (!(bytes instanceof Uint8Array) || bytes.length < length * 4) {
    throw new Error('safetensors f32 width');
  }
  // The byte span may start off a 4-byte boundary. Fidelity reads it as bytes.
  return { f32Bytes: bytes.subarray(0, length * 4), length };
}

function i64List(bytes, length) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, length * 8);
  const out = new Array(length);
  for (let i = 0; i < length; i++) out[i] = Number(view.getBigInt64(i * 8, true));
  return out;
}

function domainOf(typeId, model, payload) {
  if (typeId === 'tensor' || typeId === 'tensor_view') {
    const tensor = model.get('values');
    const count = tensor.shape[0] * tensor.shape[1];
    const raw = tensor.bytes instanceof Uint8Array ? tensor.bytes : tensor.view;
    if (!(raw instanceof Uint8Array)) throw new Error('safetensors values');
    if (typeId === 'tensor_view') {
      if (raw.buffer !== payload.buffer) throw new Error('safetensors tensor_view copied the matrix');
    }
    return {
      rows: tensor.shape[0],
      cols: tensor.shape[1],
      values: asF32View(raw, count),
    };
  }
  if (typeId === 'prompt') {
    const ids = model.get('input_ids');
    const mask = model.get('attention_mask');
    const pos = model.get('position_ids');
    const count = ids.shape[0] * ids.shape[1];
    return {
      batch: ids.shape[0],
      seq: ids.shape[1],
      input_ids: i64List(ids.bytes, count),
      attention_mask: i64List(mask.bytes, count),
      position_ids: i64List(pos.bytes, count),
    };
  }
  const tok = model.get('tok_emb');
  const attn = model.get('attn');
  const ffn = model.get('ffn');
  const norm = model.get('norm');
  return {
    vocab: tok.shape[0],
    hidden: tok.shape[1],
    ffn: ffn.shape[0],
    tok_emb: asF32View(tok.bytes, tok.shape[0] * tok.shape[1]),
    attn: asF32View(attn.bytes, attn.shape[0] * attn.shape[1]),
    ffn_weight: asF32View(ffn.bytes, ffn.shape[0] * ffn.shape[1]),
    norm: asF32View(norm.bytes, norm.shape[0]),
  };
}

let kind = '';
let native = null;

export const safetensorsSer = {
  name: 'safetensors',
  version: pkgVersion('tensorfile') || '0.1.0',
  category: 'binary',
  supports(name) {
    return TYPES.has(name);
  },
  prepare(dataName, value) {
    if (Array.isArray(value)) throw new Error('safetensors tensor N is 1');
    kind = dataName;
    native = nativeOf(dataName, value);
  },
  serialize() {
    if (native == null) throw new Error('safetensors prepare was not called');
    const bytes = write(native);
    return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  },
  deserialize(buf) {
    const payload = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    return domainOf(kind, read(payload), payload);
  },
};

export function safetensorsSerializers() {
  return [safetensorsSer];
}
