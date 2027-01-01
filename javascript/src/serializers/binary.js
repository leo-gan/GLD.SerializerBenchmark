import { Packr, Unpackr } from 'msgpackr';
import * as msgpackOfficial from '@msgpack/msgpack';
import { Encoder as CborXEncoder, Decoder as CborXDecoder } from 'cbor-x';
import cbor from 'cbor';
import { BSON } from 'bson';
import bser from 'bser';
import { dumpBinary, load, IonTypes } from 'ion-js';
import { toAMF, fromAMF } from 'amf-codec';
import { encode as biorateEncode, decode as biorateDecode } from '@biorate/amf';
import { pkgVersion, baseSupports, asBuffer } from './common.js';

// Reuse encoder instances (msgpackr docs: Packr/Unpackr are stateful and reusable).
const packr = new Packr({ useRecords: false, structuredClone: false });
const unpackr = new Unpackr({ useRecords: false });

export const msgpackrSer = {
  name: 'msgpackr',
  version: pkgVersion('msgpackr'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  serialize(value) {
    return packr.pack(value);
  },
  deserialize(buf) {
    return unpackr.unpack(asBuffer(buf));
  },
};

export const msgpackOffSer = {
  name: '@msgpack/msgpack',
  version: pkgVersion('@msgpack/msgpack'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  serialize(value) {
    // encode returns Uint8Array; avoid Buffer.from copy (runner accepts length).
    return msgpackOfficial.encode(value);
  },
  deserialize(buf) {
    // decode accepts Uint8Array / ArrayBuffer views without requiring Buffer.
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    return msgpackOfficial.decode(u8);
  },
};

const cborxEnc = new CborXEncoder();
const cborxDec = new CborXDecoder();
export const cborxSer = {
  name: 'cbor-x',
  version: pkgVersion('cbor-x'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  serialize(value) {
    return cborxEnc.encode(value);
  },
  deserialize(buf) {
    return cborxDec.decode(buf instanceof Uint8Array ? buf : new Uint8Array(buf));
  },
};

export const cborSer = {
  name: 'cbor',
  version: pkgVersion('cbor'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  serialize(value) {
    // encodeOne: single-value encode (avoids accidental multi-value framing).
    // https://github.com/hildjj/node-cbor
    // Sync encode reads one chunk. On Node 20 that chunk stops at the default
    // 16 KiB highWaterMark, so a 100-item batch decodes as truncated.
    const options = { highWaterMark: 16 * 1024 * 1024 };
    return typeof cbor.encodeOne === 'function' ? cbor.encodeOne(value, options) : cbor.encode(value);
  },
  deserialize(buf) {
    const b = asBuffer(buf);
    // decodeFirstSync is the recommended sync path for a complete buffer.
    return cbor.decodeFirstSync(b);
  },
};

export const bsonSer = {
  name: 'bson',
  version: pkgVersion('bson'),
  category: 'binary',
  // BSON top-level must be a document (V2 types are always plain objects / arrays of objects).
  supports: baseSupports,
  _wrapped: false,
  prepare(_dataName, value) {
    this._wrapped = Array.isArray(value) || typeof value !== 'object' || value === null;
  },
  serialize(value) {
    const doc =
      typeof value === 'object' && value !== null && !Array.isArray(value) ? value : { v: value };
    return BSON.serialize(doc);
  },
  deserialize(buf) {
    // BSON.serialize returns Buffer; deserialize accepts Buffer/Uint8Array.
    const doc = BSON.deserialize(asBuffer(buf));
    if (this._wrapped && doc && Object.prototype.hasOwnProperty.call(doc, 'v')) {
      return doc.v;
    }
    return doc;
  },
};

export const bserSer = {
  name: 'bser',
  version: pkgVersion('bser'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  serialize(value) {
    return bser.dumpToBuffer(value);
  },
  deserialize(buf) {
    return bser.loadFromBuffer(asBuffer(buf));
  },
};

/** ion-js load() returns DOM values. Convert outside the timer (runner calls toDomain). */
function ionToPlain(v) {
  if (v == null || typeof v.getType !== 'function') return v;
  if (typeof v.isNull === 'function' && v.isNull()) return null;
  const t = v.getType();
  if (t === IonTypes.BOOL) return v.booleanValue();
  if (t === IonTypes.INT || t === IonTypes.FLOAT) return v.numberValue();
  if (t === IonTypes.STRING || t === IonTypes.SYMBOL) return v.stringValue();
  if (t === IonTypes.DECIMAL) {
    const d = v.decimalValue();
    if (d == null) return null;
    if (typeof d.numberValue === 'function') return d.numberValue();
    const n = Number(String(d));
    return Number.isFinite(n) ? n : String(d);
  }
  if (t === IonTypes.LIST || t === IonTypes.SEXP) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = ionToPlain(v.get(i));
    return out;
  }
  if (t === IonTypes.STRUCT) {
    const out = {};
    for (const name of v.fieldNames()) out[name] = ionToPlain(v.get(name));
    return out;
  }
  return v;
}

export const ionJsSer = {
  name: 'ion-js',
  version: pkgVersion('ion-js'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  // dumpBinary accepts plain objects (Value.from internally). Bytes-only runner.
  // https://github.com/amazon-ion/ion-js
  serialize(value) {
    return dumpBinary(value);
  },
  deserialize(buf) {
    return load(buf);
  },
  toDomain(native) {
    return ionToPlain(native);
  },
};

export const amfCodecSer = {
  name: 'amf-codec',
  version: pkgVersion('amf-codec'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  // toAMF / fromAMF encode one AMF0 value. https://www.npmjs.com/package/amf-codec
  serialize(value) {
    return toAMF(value);
  },
  deserialize(buf) {
    return fromAMF(asBuffer(buf));
  },
};

export const biorateAmfSer = {
  name: 'biorate-amf',
  version: pkgVersion('@biorate/amf'),
  category: 'binary',
  supports: baseSupports,
  prepare() {},
  // encode/decode write one AMF3 value. Function, XML, and Date are not in this package.
  // https://www.npmjs.com/package/@biorate/amf
  serialize(value) {
    return biorateEncode(value);
  },
  deserialize(buf) {
    return biorateDecode(asBuffer(buf));
  },
};

export function binarySerializers() {
  return [msgpackrSer, msgpackOffSer, cborxSer, cborSer, bsonSer, bserSer, ionJsSer, amfCodecSer, biorateAmfSer];
}
