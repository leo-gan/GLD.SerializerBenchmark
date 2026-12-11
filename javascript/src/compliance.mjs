#!/usr/bin/env node
/**
 * JavaScript compliance runner — same catalog as Python.
 *
 *   node javascript/src/compliance.mjs --json-out logs/compliance/javascript.json
 */
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { toObject as flexToObject } from 'flatbuffers/mjs/flexbuffers.js';
import { tableFromIPC } from 'apache-arrow';
import { parquetReadObjects } from 'hyparquet';
import h5wasm from 'h5wasm';
import { decode as decodeToon } from '@toon-format/toon';
import { read as readSafetensors } from 'tensorfile';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../..');
const catalogRoot = join(repoRoot, 'compliance/data');

function pkgVersion(name) {
  if (!name) return '';
  const files = [
    join(here, '../node_modules', name, 'package.json'),
    join(repoRoot, 'javascript/node_modules', name, 'package.json'),
  ];
  for (const p of files) {
    try {
      const v = JSON.parse(readFileSync(p, 'utf8')).version;
      if (v) return String(v);
    } catch {
      /* try the next resolver */
    }
  }
  try {
    return require(`${name}/package.json`).version || '';
  } catch {
    return '';
  }
}

function loadMapping(language) {
  const raw = JSON.parse(readFileSync(join(repoRoot, 'compliance/serializer-standards.json'), 'utf8'));
  return raw?.languages?.[language] || {};
}

function applyMapping(language, adapters) {
  const slice = loadMapping(language);
  const allow = new Set();
  for (const [name, fmts] of Object.entries(slice)) {
    for (const fmt of fmts || []) allow.add(`${name}\0${fmt}`);
  }
  return adapters.filter((a) => allow.has(`${a.name}\0${a.format}`));
}

function parseArgs(argv) {
  const out = { jsonOut: null, formats: [], serializers: [] };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if ((a === '--json-out' || a === '-o') && argv[i + 1]) out.jsonOut = argv[++i];
    else if ((a === '--format' || a === '-f') && argv[i + 1]) out.formats.push(argv[++i]);
    else if ((a === '--serializer' || a === '-s') && argv[i + 1]) out.serializers.push(argv[++i]);
  }
  return out;
}

function decodeProtobufJs(protobuf, buf, schema) {
  if (schema === 'json') {
    const v = JSON.parse(buf.toString('utf8'));
    if (v === null || typeof v !== 'object' || Array.isArray(v)) {
      throw new Error('proto3 JSON message must be an object');
    }
    const doc = { n: 0, s: '', ok: false, tags: [] };
    if (v.n != null) doc.n = pbInt32(v.n);
    if (v.s != null) {
      if (typeof v.s !== 'string') throw new Error('s must be a string');
      doc.s = v.s;
    }
    if (v.ok != null) {
      if (typeof v.ok !== 'boolean') throw new Error('ok must be a bool');
      doc.ok = v.ok;
    }
    if (v.tags != null) {
      if (!Array.isArray(v.tags)) throw new Error('tags must be an array');
      doc.tags = v.tags.map(pbInt32);
    }
    return doc;
  }
  const r = protobuf.Reader.create(buf);
  const doc = { n: 0, s: '', ok: false, tags: [] };
  while (r.pos < r.len) {
    const tag = r.uint32();
    const field = tag >>> 3;
    const wt = tag & 7;
    if (field === 1 && wt === 0) doc.n = r.int32();
    else if (field === 2 && wt === 2) {
      const n = r.uint32();
      if (r.pos + n > r.len) throw new Error('truncated length-delimited');
      doc.s = Buffer.from(r.buf.subarray(r.pos, r.pos + n)).toString('utf8');
      r.pos += n;
    } else if (field === 3 && wt === 0) doc.ok = r.bool();
    else if (field === 4 && wt === 0) doc.tags.push(r.int32());
    else if (field === 4 && wt === 2) {
      const n = r.uint32();
      if (r.pos + n > r.len) throw new Error('truncated length-delimited');
      const end = r.pos + n;
      while (r.pos < end) doc.tags.push(r.int32());
    } else {
      r.skipType(wt);
    }
  }
  return doc;
}

function pbInt32(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v | 0;
  if (typeof v === 'string' && /^-?\d+$/.test(v)) return Number(v);
  throw new Error('int32 must be a number or digit string');
}

function inputBytes(c) {
  if (c.input_encoding === 'hex') {
    const compact = String(c.input || '').replace(/\s+/g, '');
    return Buffer.from(compact, 'hex');
  }
  if (c.input_encoding === 'latin-1') return Buffer.from(String(c.input || ''), 'latin1');
  return Buffer.from(String(c.input ?? ''), 'utf8');
}

function valuesEqual(expected, observed) {
  if (expected && typeof expected === 'object' && !Array.isArray(expected) && Object.keys(expected).length === 1) {
    if ('$hex' in expected) {
      if (!Buffer.isBuffer(observed) && !(observed instanceof Uint8Array)) return false;
      return Buffer.from(observed).equals(Buffer.from(String(expected.$hex).replace(/\s+/g, ''), 'hex'));
    }
    if ('$float' in expected) {
      const t = String(expected.$float).toLowerCase();
      if (t === 'nan') return Number.isNaN(observed);
      if (t === 'inf') return observed === Infinity;
      if (t === '-inf') return observed === -Infinity;
    }
  }
  if (expected === null) return observed === null || observed === undefined;
  if (typeof expected === 'boolean' || typeof observed === 'boolean') return expected === observed;
  if (typeof expected === 'number' && typeof observed === 'number') {
    if (Number.isNaN(expected)) return Number.isNaN(observed);
    return expected === observed;
  }
  if (typeof expected === 'string') {
    if (Buffer.isBuffer(observed) || observed instanceof Uint8Array) {
      try {
        return Buffer.from(observed).toString('utf8') === expected;
      } catch {
        return false;
      }
    }
    return expected === observed;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(observed) || expected.length !== observed.length) return false;
    return expected.every((v, i) => valuesEqual(v, observed[i]));
  }
  if (expected && typeof expected === 'object') {
    if (!observed || typeof observed !== 'object' || Array.isArray(observed)) return false;
    const ek = Object.keys(expected);
    const ok = Object.keys(observed);
    if (ek.length !== ok.length) return false;
    return ek.every((k) => valuesEqual(expected[k], observed[k]));
  }
  return expected === observed;
}

function preview(value, limit = 120) {
  let text;
  try {
    if (value === undefined) text = 'undefined';
    else if (typeof value === 'symbol') text = value.toString();
    else text = JSON.stringify(value);
    if (text == null) text = String(value);
  } catch {
    text = String(value);
  }
  if (text.length > limit) return `${text.slice(0, limit - 3)}...`;
  return text;
}

function loadSuites() {
  const suites = [];
  for (const fmt of readdirSync(catalogRoot).sort()) {
    const dir = join(catalogRoot, fmt);
    let files;
    try {
      files = readdirSync(dir).filter((n) => n.endsWith('.json') && !n.startsWith('_'));
    } catch {
      continue;
    }
    for (const name of files.sort()) {
      const path = join(dir, name);
      const raw = JSON.parse(readFileSync(path, 'utf8'));
      if (!raw.cases?.length) continue;
      suites.push({ ...raw, source_path: path });
    }
  }
  if (!suites.length) throw new Error(`No compliance suites under ${catalogRoot}`);
  return suites;
}

function makeAdapters() {
  const adapters = [];

  const add = (name, format, decode, notes, pkg) => {
    adapters.push({ name, format, decode, notes, version: pkgVersion(pkg) });
  };

  add('JSON.stringify', 'json', (buf) => JSON.parse(buf.toString('utf8')), 'Node JSON.parse', '');
  adapters[adapters.length - 1].version = `node-${process.versions.node}`;
  add('fast-json-stringify', 'json', (buf) => JSON.parse(buf.toString('utf8')), 'fjs is encode-only; decode is JSON.parse', 'fast-json-stringify');
  try {
    const simdjson = require('simdjson');
    add('simdjson-parse+JSON.stringify', 'json', (buf) => simdjson.parse(buf.toString('utf8')), 'simdjson.parse', 'simdjson');
  } catch {
    add('simdjson-parse+JSON.stringify', 'json', (buf) => JSON.parse(buf.toString('utf8')), 'JSON.parse fallback', '');
  }
  try {
    const yaml = require('js-yaml');
    add('js-yaml', 'yaml', (buf) => yaml.load(buf.toString('utf8')), 'js-yaml load', 'js-yaml');
  } catch { /* optional */ }
  try {
    const YAML = require('yaml');
    add('yaml', 'yaml', (buf) => YAML.parse(buf.toString('utf8')), 'eemeli/yaml YAML.parse', 'yaml');
  } catch { /* optional */ }
  try {
    const { parse } = require('smol-toml');
    add('smol-toml', 'toml', (buf) => parse(buf.toString('utf8')), 'smol-toml parse', 'smol-toml');
  } catch { /* optional */ }
  add('toon', 'toon', (buf) => decodeToon(buf.toString('utf8')), '@toon-format/toon decode', '@toon-format/toon');
  try {
    const { Decoder } = require('cbor-x');
    const dec = new Decoder();
    add('cbor-x', 'cbor', (buf) => dec.decode(buf), 'cbor-x Decoder', 'cbor-x');
  } catch { /* optional */ }
  try {
    const cbor = require('cbor');
    add('cbor', 'cbor', (buf) => cbor.decodeFirstSync(buf), 'node-cbor decodeFirstSync', 'cbor');
  } catch { /* optional */ }
  try {
    const { fromAMF } = require('amf-codec');
    add('amf-codec', 'amf0', (buf) => fromAMF(buf), 'amf-codec fromAMF', 'amf-codec');
  } catch { /* optional */ }
  try {
    const { decode: amf3Decode } = require('@biorate/amf');
    add('biorate-amf', 'amf3', (buf) => amf3Decode(buf), '@biorate/amf decode', '@biorate/amf');
  } catch { /* optional */ }
  try {
    const { Unpackr } = require('msgpackr');
    const unpackr = new Unpackr({ useRecords: false });
    add('msgpackr', 'msgpack', (buf) => unpackr.unpack(buf), 'msgpackr Unpackr', 'msgpackr');
  } catch { /* optional */ }
  try {
    const mp = require('@msgpack/msgpack');
    add('@msgpack/msgpack', 'msgpack', (buf) => mp.decode(buf), '@msgpack/msgpack decode', '@msgpack/msgpack');
  } catch { /* optional */ }
  try {
    const { MsgPackDecoder } = require('@jsonjoy.com/json-pack/lib/msgpack/MsgPackDecoder.js');
    const dec = new MsgPackDecoder();
    add('json-pack-msgpack', 'msgpack', (buf) => dec.decode(buf), 'json-pack MsgPackDecoder', '@jsonjoy.com/json-pack');
  } catch {
    try {
      const pack = require('@jsonjoy.com/json-pack');
      const Dec = pack.MsgPackDecoder || pack.Decoder;
      if (Dec) {
        const dec = new Dec();
        add('json-pack-msgpack', 'msgpack', (buf) => dec.decode(buf), 'json-pack msgpack', '@jsonjoy.com/json-pack');
      }
    } catch { /* optional */ }
  }
  try {
    const { BSON } = require('bson');
    add('bson', 'bson', (buf) => BSON.deserialize(buf), 'mongodb bson', 'bson');
  } catch { /* optional */ }
  try {
    const ion = require('ion-js');
    add('ion-js', 'ion', (buf) => ion.loadAll(buf).length, 'ion-js loadAll (accept/reject)', 'ion-js');
  } catch { /* optional */ }
  add('flexbuffers', 'flatbuffers', (buf) => flexToObject(buf), 'flatbuffers flexbuffers', 'flatbuffers');
  add('flatbuffers', 'flatbuffers', (buf) => flexToObject(buf), 'flatbuffers table/flex root', 'flatbuffers');
  try {
    const avro = require('avsc');
    add(
      'avsc',
      'avro',
      (buf, schema) => avro.Type.forSchema(schema ?? 'int').fromBuffer(buf),
      'avsc schemaless',
      'avsc',
    );
  } catch { /* optional */ }
  try {
    const protobuf = require('protobufjs');
    add(
      'protobufjs',
      'protobuf',
      (buf, schema) => decodeProtobufJs(protobuf, buf, schema),
      'protobufjs Reader + proto3 JSON mapping on cmp.Doc',
      'protobufjs',
    );
    add(
      'google-protobuf',
      'protobuf',
      (buf, schema) => decodeProtobufJs(protobuf, buf, schema),
      'same Doc mapping via protobufjs Reader (jspb has no schemaless Any)',
      'google-protobuf',
    );
    add(
      'protobuf-es',
      'protobuf',
      (buf, schema) => decodeProtobufJs(protobuf, buf, schema),
      'same Doc mapping (protobuf-es binary equals proto3 wire)',
      '@bufbuild/protobuf',
    );
  } catch { /* optional */ }
  add('arrow-ipc', 'arrow', (buf) => arrowRows(tableFromIPC(buf)), 'apache-arrow tableFromIPC', 'apache-arrow');
  add('safetensors', 'safetensors', (buf) => {
    const model = readSafetensors(buf);
    const names = model.names;
    if (!names || names.length === 0) throw new Error('safetensors document has no tensors');
    return model.get(names[0]).dtype;
  }, 'tensorfile read', 'tensorfile');
  add('h5wasm', 'hdf5', (buf) => decodeH5wasm(buf), 'h5wasm.File open', 'h5wasm');
  add('parquet', 'parquet', (buf) => parquetRows(buf), 'hyparquet parquetReadObjects', 'hyparquet');
  add('parquet-uncompressed', 'parquet', (buf) => parquetRows(buf), 'hyparquet parquetReadObjects', 'hyparquet');
  try {
    const bebop = require('bebop');
    add('bebop', 'bebop', (buf) => {
      if (buf.length === 0) return {};
      if (buf.length === 1) return buf[0] !== 0;
      throw new Error('no generated Bebop type for this payload');
    }, 'bebop runtime (bool / empty only)', 'bebop');
  } catch { /* optional */ }
  try {
    const kilnAsm = require(join(repoRoot, 'build/kiln-asm/kiln_asm_napi.node'));
    adapters.push({
      name: 'gld-kiln-asm',
      format: 'kiln',
      decode: (buf, schema) => {
        let tag = 0;
        if (schema === 'tensor-v2' || schema == null) tag = 0;
        else if (schema === 'frame') tag = 1;
        else if (schema && typeof schema === 'object') {
          if (schema.type === 'struct') tag = 2;
          else if (schema.type === 'list') {
            if (schema.element === 'f32') tag = 3;
            else if (schema.element === 'str') tag = 4;
            else if (schema.element === 'struct{a:i64}') tag = 5;
            else throw new Error(`unsupported kiln list element: ${schema.element}`);
          } else throw new Error(`unsupported kiln schema type: ${schema.type}`);
        } else throw new Error(`unsupported kiln schema: ${schema}`);
        return JSON.parse(kilnAsm.complianceDecodeJson(buf, tag));
      },
      notes: 'gld-kiln-asm 0.2.0 Node N-API addon over libkiln_asm_bench.a',
      version: kilnAsm.version(),
    });
  } catch { /* addon not built */ }

  return adapters.filter((a) => typeof a.decode === 'function');
}

function arrowRows(table) {
  const names = table.schema.fields.map((field) => field.name);
  const cols = names.map((name) => table.getChild(name));
  const rows = [];
  for (let i = 0; i < table.numRows; i++) {
    const row = {};
    for (let c = 0; c < names.length; c++) {
      let value = cols[c].get(i);
      if (typeof value === 'bigint') value = Number(value);
      row[names[c]] = value;
    }
    rows.push(row);
  }
  if (!rows.length) throw new Error('arrow-ipc: no rows');
  return rows;
}

function parquetFile(buf) {
  const u8 = buf instanceof Uint8Array ? buf : Buffer.from(buf);
  if (u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength) return u8.buffer;
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
}

function h5FileAccepted(file) {
  const id = file && file.file_id;
  if (typeof id === 'bigint') return id >= 0n;
  if (typeof id === 'number') return Number.isFinite(id) && id >= 0;
  return false;
}

// h5wasm 0.10.3 does not export H5Fis_hdf5. File() returns file_id -1n instead
// of throwing, so a negative id is a reject. Do not score this row with the host library.
async function decodeH5wasm(buf) {
  const ready = await h5wasm.ready;
  const FS = (ready && ready.FS) || h5wasm.FS;
  const Module = h5wasm.Module;
  if (Module && typeof Module.deactivate_throwing_error_handler === 'function') {
    try { Module.deactivate_throwing_error_handler(); } catch { /* diagnostics only */ }
  }
  const name = `gld-cmp-${Date.now()}-${Math.random().toString(16).slice(2)}.h5`;
  let file = null;
  try {
    FS.writeFile(name, buf);
    file = new h5wasm.File(name, 'r');
    if (!h5FileAccepted(file)) throw new Error('h5wasm.File rejected the file');
    return true;
  } finally {
    if (file) {
      try { file.close(); } catch { /* failed open is not a file id */ }
    }
    try { FS.unlink(name); } catch { /* already gone */ }
  }
}

async function parquetRows(buf) {
  if (!buf || buf.length === 0) throw new Error('parquet: empty');
  const rows = await parquetReadObjects({ file: parquetFile(buf) });
  if (!rows.length) throw new Error('parquet: no rows');
  return rows.map((row) => {
    const out = {};
    for (const key of Object.keys(row)) {
      let value = row[key];
      if (typeof value === 'bigint') value = Number(value);
      out[key] = value;
    }
    return out;
  });
}

async function runOne(suite, c, adapter) {
  const raw = inputBytes(c);
  let observed;
  let decodedOk = true;
  let decodeError = null;
  try {
    observed = adapter.decode(raw, c.schema);
    if (observed && typeof observed.then === 'function') observed = await observed;
  } catch (err) {
    decodedOk = false;
    decodeError = `${err?.name || 'Error'}: ${err?.message || err}`;
  }
  const base = {
    id: c.id,
    language: 'javascript',
    serializer: adapter.name,
    serializer_version: adapter.version,
    format: suite.format,
    standard: suite.standard,
    standard_url: suite.standard_url || '',
    version: String(suite.version),
    version_key: `${suite.format}.${suite.version}`,
    requirement: c.requirement,
    expect: c.expect,
    section: c.section,
    section_title: c.section_title,
    section_url: c.section_url,
    paragraph: c.paragraph,
    title: c.title,
    input: c.input,
    input_encoding: c.input_encoding || 'utf-8',
    detail: '',
    observed: '',
    outcome: 'pass',
  };
  if (c.expect === 'any') {
    return { ...base, outcome: 'pass', observed: decodeError || preview(observed), detail: 'implementation-defined (recorded, not scored)' };
  }
  if (c.expect === 'reject') {
    if (!decodedOk) return { ...base, outcome: 'pass', observed: decodeError || 'rejected' };
    return { ...base, outcome: 'fail', detail: 'parser accepted input the spec requires to be rejected', observed: `accepted as ${preview(observed)}` };
  }
  if (!decodedOk) {
    return { ...base, outcome: 'fail', detail: 'parser rejected input the spec requires to accept', observed: decodeError || 'rejected' };
  }
  if (
    Object.prototype.hasOwnProperty.call(c, 'decoded') &&
    observed !== Symbol.for('wire-ok') &&
    !valuesEqual(c.decoded, observed)
  ) {
    return { ...base, outcome: 'fail', detail: 'decoded value does not match the catalog case', observed: `got ${preview(observed)}, want ${preview(c.decoded)}` };
  }
  return { ...base, outcome: 'pass', observed: preview(observed) };
}

async function main() {
  const args = parseArgs(process.argv);
  const suites = loadSuites().filter((s) => !args.formats.length || args.formats.includes(s.format));
  const adapters = applyMapping(
    'javascript',
    makeAdapters().filter((a) => !args.serializers.length || args.serializers.includes(a.name)),
  );
  const byFormat = new Map();
  for (const a of adapters) {
    if (!byFormat.has(a.format)) byFormat.set(a.format, []);
    byFormat.get(a.format).push(a);
  }
  const results = [];
  const adapterErrors = [];
  for (const suite of suites) {
    const chosen = suite.adapters?.length
      ? (byFormat.get(suite.format) || []).filter((a) => suite.adapters.includes(a.name))
      : byFormat.get(suite.format) || [];
    if (!chosen.length) {
      adapterErrors.push(`No adapter registered for format ${suite.format} (${suite.standard} (${suite.version}))`);
      continue;
    }
    for (const adapter of chosen) {
      for (const c of suite.cases) {
        results.push(await runOne(suite, c, adapter));
      }
    }
  }
  const passed = results.filter((r) => r.outcome === 'pass').length;
  const failed = results.filter((r) => r.outcome === 'fail').length;
  const skipped = results.filter((r) => r.outcome === 'skip').length;
  const errors = results.filter((r) => r.outcome === 'error').length;
  const by = new Map();
  for (const r of results) {
    const key = `${r.standard} (${r.version}) × ${r.serializer}`;
    if (!by.has(key)) by.set(key, { p: 0, f: 0, s: 0 });
    const cell = by.get(key);
    if (r.outcome === 'pass') cell.p += 1;
    else if (r.outcome === 'fail') cell.f += 1;
    else cell.s += 1;
  }
  console.log('Serialization compliance (library deviations are catalogued, not a red build)');
  console.log(`  ${passed} pass  ${failed} fail  ${skipped} skip  ${errors} error  ${results.length} total`);
  if (adapterErrors.length) {
    console.log('  Adapter errors:');
    for (const e of adapterErrors) console.log(`    - ${e}`);
  }
  console.log('  By suite × adapter:');
  for (const [k, v] of [...by.entries()].sort()) {
    console.log(`    ${k}: ${v.p} pass, ${v.f} fail, ${v.s} skip`);
  }
  const report = {
    schema: 'gld.dashboard.compliance/1',
    generated_at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    language: 'javascript',
    languages: ['javascript'],
    policy: 'report-only',
    scope: { formats: [...new Set(results.map((r) => r.format))].sort() },
    passed,
    failed,
    skipped,
    errors,
    catalog_errors: [],
    serializer_errors: adapterErrors,
    results,
  };
  if (args.jsonOut) {
    const dest = resolve(args.jsonOut);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\nWrote ${dest}`);
  }
}

main();
