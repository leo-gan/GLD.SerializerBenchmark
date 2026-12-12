import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { heatmapFromMatrix, parseRowIdentity } from '../compliance-matrix.js';
import { loadComplianceCatalog } from './load-catalog.js';
import { catalogMissing, classifyByName, classifySerializer, registeredEntries } from '../compliance-classify.js';
import { serializerDisplayName } from '../format.js';
import { missingRegisteredRows } from '../dimension-labels.js';
import {
  EMPTY_STANDARDS_SEP,
  EMPTY_STANDARDS_SEP_ID,
  NO_SPEC,
  NO_SPEC_LABEL,
  SERIALIZER_ALIASES,
  attachFormats,
  auditComplianceGroups,
  benchMapFromGroups,
  canonicalSerializer,
  complianceHeatmap,
  entriesFromRegistered,
  formatLabel,
  formatSubset,
  formatsBySerializer,
  noSpecEntries,
  padHeatmap,
  rosterEntries,
  standardMenuOptions,
  standardOptionIds,
} from '../compliance-groups.js';

const CATALOG = loadComplianceCatalog();

function cell(language, serializer, format, standard = format, total = 4) {
  return {
    language,
    serializer,
    format,
    standard,
    version: '1',
    passed: total,
    failed: 0,
    total,
  };
}

const csharpBench = {
  csharp: {
    'System.Text.Json': '8.0',
    'Json.Net': '13.0',
    'ShapeShift.Json': '0.1.1068-alpha',
    ProtoBuf: '3.2',
    'MS Binary': '8.0',
    YamlDotNet: '16.0',
    SpanJson: '1.0',
  },
};

const csharpMatrix = [
  cell('csharp', 'System.Text.Json', 'json', 'RFC 8259'),
  cell('csharp', 'Json.Net', 'json', 'RFC 8259'),
  cell('csharp', 'YamlDotNet', 'yaml', 'YAML 1.2'),
  cell('csharp', 'protobuf-net', 'protobuf', 'Protocol Buffers'),
];

function loadJsonGz(name) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
  const buf = readFileSync(join(dir, name));
  const raw = buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf;
  return JSON.parse(raw.toString('utf8'));
}

function benchMapFromStats(doc) {
  return benchMapFromGroups(doc.groups);
}

test('No public spec uses one label and sits after populated Standards', () => {
  const ids = standardOptionIds();
  assert.ok(ids.includes(NO_SPEC));
  assert.equal(ids.filter((id) => id === NO_SPEC).length, 1);
  assert.equal(NO_SPEC_LABEL, 'No public spec');
  assert.equal(formatLabel(NO_SPEC), NO_SPEC_LABEL);
  assert.equal(formatLabel('custom'), NO_SPEC_LABEL);
  assert.ok(ids.includes('json'));
  assert.ok(ids.indexOf('json') < ids.indexOf(NO_SPEC));
});

test('Standard menu is populated families, No public spec, separator, then empty families', () => {
  const cBench = {
    c: Object.fromEntries(CATALOG.filter((e) => e.language === 'c').map((e) => [e.name, '1'])),
  };
  const items = standardMenuOptions({ language: 'c', benchVersions: cBench, matrix: [] });
  const ids = items.map((item) => item.id);
  const sepAt = ids.indexOf(EMPTY_STANDARDS_SEP_ID);
  const noSpecAt = ids.indexOf(NO_SPEC);
  assert.ok(noSpecAt >= 0);
  assert.ok(sepAt > noSpecAt);
  assert.equal(items[sepAt].disabled, true);
  assert.equal(items[sepAt].label, EMPTY_STANDARDS_SEP);
  const populated = ids.slice(0, noSpecAt);
  const empty = ids.slice(sepAt + 1);
  assert.ok(populated.includes('json'));
  assert.ok(populated.includes('cbor'));
  assert.ok(populated.includes('avro'));
  assert.ok(populated.includes('bson'));
  assert.ok(populated.includes('flatbuffers'));
  assert.ok(populated.includes('yaml'));
  assert.ok(!empty.includes('yaml'));
  assert.ok(empty.includes('toml'));
  const labels = populated.map(formatLabel);
  assert.deepEqual(labels, [...labels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
  const emptyLabels = empty.map(formatLabel);
  assert.deepEqual(
    emptyLabels,
    [...emptyLabels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })),
  );
  for (const item of items.slice(0, sepAt)) assert.equal(item.disabled, false);
  for (const item of items.slice(sepAt + 1)) assert.equal(item.disabled, false);
});

test('bench roster keeps serializers that have no published version', () => {
  const map = benchMapFromGroups([
    { serializer: 'ShapeShift.Json', serializer_version: '0.1.1068-alpha' },
    { serializer: 'SpanJson' },
    { serializer: 'ShapeShift.Json', serializer_version: 'ignored-dup' },
    { serializer: '' },
  ]);
  assert.deepEqual(map, { 'ShapeShift.Json': '0.1.1068-alpha', SpanJson: '' });
  const all = rosterEntries({
    language: 'csharp',
    benchVersions: { csharp: map },
    matrix: [],
  });
  assert.deepEqual(all.map((e) => e.serializer), ['ShapeShift.Json', 'SpanJson']);
});

test('aliases map compliance adapter names onto Overview names', () => {
  assert.equal(canonicalSerializer('csharp', 'protobuf-net'), 'ProtoBuf');
  assert.equal(canonicalSerializer('csharp', 'ProtoBuf'), 'ProtoBuf');
  assert.equal(canonicalSerializer('javascript', 'JSON.parse'), 'JSON.stringify');
  assert.equal(canonicalSerializer('python', 'fastavro'), 'avro');
  assert.equal(canonicalSerializer('swift', 'Foundation.JSONSerialization'), 'Foundation.JSONSerialization');
  assert.equal(canonicalSerializer('swift', 'Foundation.JSONEncoder'), 'Foundation.JSONEncoder');
});

test('C# All is the full language roster, not the scored subset', () => {
  const all = rosterEntries({ language: 'csharp', benchVersions: csharpBench, matrix: csharpMatrix });
  const names = all.map((e) => e.serializer);
  assert.deepEqual(names.sort(), [
    'Json.Net',
    'MS Binary',
    'ProtoBuf',
    'ShapeShift.Json',
    'SpanJson',
    'System.Text.Json',
    'YamlDotNet',
  ]);
  assert.equal(names.includes('protobuf-net'), false);
  assert.ok(names.length > formatSubset(csharpMatrix, 'json', 'csharp').length);
});

test('No public spec is All minus every classified Standard', () => {
  const args = { language: 'csharp', benchVersions: csharpBench, matrix: csharpMatrix };
  const all = new Set(rosterEntries(args).map((e) => e.serializer));
  const scored = new Set();
  for (const fmt of ['json', 'yaml', 'protobuf']) {
    for (const e of formatSubset(csharpMatrix, fmt, 'csharp', csharpBench)) scored.add(e.serializer);
  }
  const noSpec = new Set(noSpecEntries(args).map((e) => e.serializer));
  for (const name of all) {
    assert.equal(scored.has(name), !noSpec.has(name), name);
  }
  assert.deepEqual([...noSpec].sort(), ['MS Binary']);
  assert.equal(noSpec.has('ShapeShift.Json'), false);
  assert.equal(noSpec.has('SpanJson'), false);
  assert.equal(noSpec.has('System.Text.Json'), false);
  assert.equal(noSpec.has('ProtoBuf'), false);
});

test('one serializer may belong to several Standards and still appear once in All', () => {
  const bench = { python: { msgspec: '0.18', pickle: '3.12' } };
  const matrix = [
    cell('python', 'msgspec', 'json', 'RFC 8259', 8),
    cell('python', 'msgspec', 'msgpack', 'MessagePack 2013', 6),
  ];
  const args = { language: 'python', benchVersions: bench, matrix };
  const { all, scored, noSpec, membership, issues } = auditComplianceGroups(args);
  assert.deepEqual(issues, []);
  assert.equal(all.length, 2);
  assert.equal(scored.length, 1);
  assert.equal(noSpec.map((e) => e.serializer).join(), 'pickle');
  const json = formatSubset(matrix, 'json', 'python').map((e) => e.serializer);
  const pack = formatSubset(matrix, 'msgpack', 'python').map((e) => e.serializer);
  assert.deepEqual(json, ['msgspec']);
  assert.deepEqual(pack, ['msgspec']);
  assert.ok(json.length + pack.length > scored.length, 'overlap makes subset sizes exceed the union');
  const key = scored[0].key;
  assert.deepEqual([...membership.get(key)].sort(), ['json', 'msgpack']);
  assert.equal(noSpec.some((e) => e.serializer === 'msgspec'), false);

  const extras = rosterEntries(args);
  const { rows } = attachFormats(
    padHeatmap(
      heatmapFromMatrix(matrix, { format: '' }),
      extras,
    ),
    matrix,
    'python',
  );
  const dual = rows.filter((r) => r.serializer === 'msgspec');
  assert.equal(dual.length, 1, 'All keeps a single row for a multi-standard serializer');
  assert.deepEqual(dual[0].formats, ['json', 'msgpack']);
  assert.equal(dual[0].byStandard.size, 2);
  assert.equal(dual[0].byStandard.get('RFC 8259').total, 8);
  assert.equal(dual[0].byStandard.get('MessagePack 2013').total, 6);
});

test('auditComplianceGroups reports a clean partition', () => {
  const { all, scored, noSpec, issues } = auditComplianceGroups({
    language: 'csharp',
    benchVersions: csharpBench,
    matrix: csharpMatrix,
  });
  assert.deepEqual(issues, []);
  assert.equal(all.length, scored.length + noSpec.length);
});

test('All heatmap pads every language serializer, including ungraded ones', () => {
  const extras = rosterEntries({
    language: 'csharp',
    benchVersions: csharpBench,
    matrix: csharpMatrix,
  });
  const { rows } = padHeatmap(
    heatmapFromMatrix(csharpMatrix.map((c) => ({
      ...c,
      serializer: canonicalSerializer(c.language, c.serializer),
    })), { format: '' }),
    extras,
  );
  const names = rows.map((r) => r.serializer);
  assert.ok(names.includes('ShapeShift.Json'));
  assert.ok(names.includes('MS Binary'));
  assert.ok(names.includes('SpanJson'));
  assert.ok(names.includes('ProtoBuf'));
  assert.equal(names.includes('protobuf-net'), false);
  assert.equal(rows.length, extras.length);
  const shapeShiftJson = rows.find((r) => r.serializer === 'ShapeShift.Json');
  assert.equal(shapeShiftJson.byStandard.size, 0);
  const jsonNet = rows.find((r) => r.serializer === 'Json.Net');
  assert.ok(jsonNet.byStandard.size > 0);
});

test('dashboard classification is compliance/serializer-standards.json', () => {
  const mapping = JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'compliance', 'serializer-standards.json'), 'utf8'),
  );
  let n = 0;
  for (const [lang, rows] of Object.entries(mapping.languages)) {
    for (const [name, fmts] of Object.entries(rows)) {
      n += 1;
      assert.deepEqual(classifySerializer(lang, name), fmts, `${lang}/${name}`);
      assert.equal(catalogMissing(lang, name), false);
    }
  }
  assert.ok(n >= 200, `expected a full mapping, got ${n} rows`);
  assert.deepEqual(classifySerializer('csharp', 'not-a-real-library'), []);
  for (const e of CATALOG) {
    assert.deepEqual(e.formats, mapping.languages[e.language][e.name], `catalog.js drifted from JSON: ${e.language}/${e.name}`);
  }
});

test('classification comes from official docs, not the spelling of the name', () => {
  assert.deepEqual(classifySerializer('c', 'cJSON'), ['json']);
  assert.deepEqual(classifySerializer('c', 'jansson'), ['json']);
  assert.deepEqual(classifySerializer('c', 'yyjson'), ['json']);
  assert.deepEqual(classifySerializer('c', 'json-c'), ['json']);
  assert.deepEqual(classifySerializer('c', 'parson'), ['json']);
  assert.deepEqual(classifySerializer('c', 'mpack'), ['msgpack']);
  assert.deepEqual(classifySerializer('c', 'msgpack-c'), ['msgpack']);
  assert.deepEqual(classifySerializer('csharp', 'MessagePack-CSharp'), ['msgpack']);
  assert.deepEqual(classifySerializer('javascript', 'json-pack-msgpack'), ['msgpack']);
  assert.deepEqual(classifySerializer('python', 'msgspec'), ['json']);
  assert.deepEqual(classifySerializer('python', 'msgspec-msgpack'), ['msgpack']);
  assert.deepEqual(classifySerializer('csharp', 'MS Bond Json'), ['json', 'bond']);
  assert.deepEqual(classifySerializer('csharp', 'ShapeShift.Json'), ['json']);
  assert.deepEqual(classifySerializer('c', 'custom-binary'), []);
  const jansson = CATALOG.find((e) => e.language === 'c' && e.name === 'jansson');
  assert.ok(jansson.docs.startsWith('https://'));
  assert.match(jansson.evidence, /JSON/i);
  assert.equal(classifyByName('json-pack-msgpack')[0], 'msgpack');
});

test('every Overview serializer has a documented catalog row', () => {
  const langs = [
    'python', 'javascript', 'go', 'java', 'kotlin', 'csharp', 'rust',
    'c', 'cpp', 'swift', 'php', 'zig', 'mojo',
  ];
  const missing = [];
  for (const lang of langs) {
    let stats;
    try {
      stats = loadJsonGz(`stats_${lang}_latest.json.gz`);
    } catch {
      continue;
    }
    const names = new Set();
    for (const g of stats.groups || []) {
      if (g.serializer) names.add(g.serializer);
    }
    for (const name of names) {
      if (catalogMissing(lang, name)) missing.push(`${lang}/${name}`);
    }
  }
  assert.deepEqual(missing, [], `undocumented serializers:\n${missing.join('\n')}`);
});

test('live C payload scores mapped Avro / MessagePack / JSON libraries', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const cells = (compliance.matrix || []).filter((c) => c.language === 'c');
  const by = new Map();
  for (const c of cells) {
    by.set(`${c.format}:${c.serializer}`, (Number(c.total) || 0) + (by.get(`${c.format}:${c.serializer}`) || 0));
  }
  assert.ok((by.get('avro:avro-c') || 0) > 0, 'C avro-c must have live Avro cells');
  assert.ok((by.get('msgpack:mpack') || 0) > 0, 'C mpack must have live MessagePack cells');
  assert.ok((by.get('json:jansson') || 0) > 0, 'C jansson must have live JSON cells');
  assert.ok((by.get('json:yyjson') || 0) > 0, 'C yyjson must have live JSON cells');
  const mpackCells = cells.filter((c) => c.format === 'msgpack' && c.serializer === 'mpack');
  assert.equal(mpackCells.length, 3, 'C mpack must cover all 3 MessagePack spec profiles');
  for (const c of mpackCells) {
    assert.equal(c.failed, 0, `C mpack ${c.standard} must pass with MPACK_EXTENSIONS=1`);
  }
});

test('C JSON and MessagePack subsets include ungraded libraries', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const benchVersions = { c: benchMapFromStats(loadJsonGz('stats_c_latest.json.gz')) };
  const json = formatSubset(compliance.matrix, 'json', 'c', benchVersions).map((e) => e.serializer);
  const pack = formatSubset(compliance.matrix, 'msgpack', 'c', benchVersions).map((e) => e.serializer);
  for (const name of ['cJSON', 'jansson', 'json-c', 'parson', 'yyjson']) {
    assert.ok(json.includes(name), `C JSON missing ${name}`);
  }
  for (const name of ['mpack', 'msgpack-c']) {
    assert.ok(pack.includes(name), `C MessagePack missing ${name}`);
  }
  const noSpec = noSpecEntries({
    language: 'c',
    benchVersions,
    matrix: compliance.matrix,
  }).map((e) => e.serializer);
  assert.ok(noSpec.includes('custom-binary'));
  assert.equal(noSpec.includes('mpack'), false);
  assert.equal(noSpec.includes('jansson'), false);
});

test('live C# payload: All includes every Overview serializer', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const stats = loadJsonGz('stats_csharp_latest.json.gz');
  const benchVersions = { csharp: benchMapFromStats(stats) };
  const benchNames = Object.keys(benchVersions.csharp);
  assert.ok(benchNames.length >= 30, `expected a full C# roster, got ${benchNames.length}`);

  const { all, scored, noSpec, issues } = auditComplianceGroups({
    language: 'csharp',
    benchVersions,
    matrix: compliance.matrix,
  });
  assert.deepEqual(issues, []);
  const allNames = new Set(all.map((e) => e.serializer));
  for (const name of benchNames) {
    assert.ok(allNames.has(name), `C# All is missing Overview serializer ${name}`);
  }
  assert.ok(all.length > scored.length, 'All must be larger than the scored C# subset');
  assert.ok(!allNames.has('protobuf-net'));
  assert.ok(allNames.has('ProtoBuf'));
  assert.equal(allNames.has('Jil'), false);
  assert.equal(noSpec.some((e) => e.serializer === 'ShapeShift.Json'), false);
  assert.ok(scored.some((e) => e.serializer === 'ShapeShift.Json'));
  assert.equal(
    scored.some((e) => e.serializer === 'System.Text.Json'),
    true,
  );
  assert.equal(
    noSpec.some((e) => e.serializer === 'System.Text.Json'),
    false,
  );
});

test('live C# JSON payload scores NetJSON, SpanJson, and ShapeShift', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const totals = new Map();
  for (const cell of compliance.matrix || []) {
    if (cell.language !== 'csharp' || cell.format !== 'json') continue;
    totals.set(cell.serializer, (totals.get(cell.serializer) || 0) + (Number(cell.total) || 0));
  }
  for (const name of ['NetJSON', 'SpanJson', 'ShapeShift.Json', 'System.Text.Json']) {
    assert.ok((totals.get(name) || 0) > 0, `${name} must have JSON compliance cells`);
  }
});

test('live C++ and Zig payloads score real JSON, MessagePack, CBOR, BSON, and ZON adapters', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const totals = new Map();
  for (const cell of compliance.matrix || []) {
    const key = `${cell.language}:${cell.format}:${cell.serializer}`;
    totals.set(key, (totals.get(key) || 0) + (Number(cell.total) || 0));
  }
  for (const key of [
    'cpp:json:arduinojson',
    'cpp:json:glaze',
    'cpp:json:rapidjson',
    'cpp:json:simdjson',
    'cpp:json:yyjson',
    'cpp:msgpack:jsoncons_msgpack',
    'cpp:cbor:jsoncons_cbor',
    'cpp:bson:jsoncons_bson',
    'zig:msgpack:serde.msgpack',
    'zig:zon:serde.zon',
  ]) {
    assert.ok((totals.get(key) || 0) > 0, `${key} must have live compliance cells`);
  }
});

test('live payload: every language All = scored ∪ No public spec', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const langs = [...new Set((compliance.languages || []).map(String))];
  const benchVersions = {};
  for (const lang of langs) {
    try {
      benchVersions[lang] = benchMapFromStats(loadJsonGz(`stats_${lang}_latest.json.gz`));
    } catch {
      benchVersions[lang] = {};
    }
  }
  const { issues } = auditComplianceGroups({
    language: '',
    benchVersions,
    matrix: compliance.matrix,
  });
  assert.deepEqual(issues, []);
  for (const lang of langs) {
    const report = auditComplianceGroups({
      language: lang,
      benchVersions,
      matrix: compliance.matrix,
    });
    assert.deepEqual(report.issues, [], lang);
    const benchNames = Object.keys(benchVersions[lang] || {});
    const allNames = new Set(report.all.map((e) => e.serializer));
    for (const name of benchNames) {
      assert.ok(allNames.has(canonicalSerializer(lang, name)), `${lang} All missing ${name}`);
    }
  }
});

test('live payload allows overlapping Standard subsets', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const membership = formatsBySerializer(compliance.matrix);
  let multi = 0;
  for (const [key, fmts] of membership) {
    if (fmts.size < 2) continue;
    multi += 1;
    const { language, serializer } = parseRowIdentity(key);
    for (const fmt of fmts) {
      const hit = formatSubset(compliance.matrix, fmt, language).some((e) => e.serializer === serializer);
      assert.ok(hit, `${language}/${serializer} missing from ${fmt}`);
    }
    const noSpec = noSpecEntries({
      language,
      benchVersions: {},
      matrix: compliance.matrix,
    });
    assert.equal(
      noSpec.some((e) => e.serializer === serializer && e.language === language),
      false,
      `${language}/${serializer} must not land in No public spec`,
    );
  }
  // Today most languages register one bench name per family (jackson vs jackson-yaml).
  // Overlap must stay legal even when the live count is zero.
  assert.ok(multi >= 0);
});

const DAGR_NAMES = ['dagr-frozen', 'dagr-frozen-packed', 'dagr-packed', 'dagr-regular'];

test('registered catalog names join the roster when the bench has no row', () => {
  const bench = { cpp: { bitsery: '5', nlohmann_json: '3.12' }, rust: { serde_json: '1' } };
  const cppNoSpec = noSpecEntries({
    language: 'cpp',
    benchVersions: bench,
    matrix: [],
    registered: CATALOG,
  }).map((e) => e.serializer);
  for (const name of DAGR_NAMES) {
    assert.ok(cppNoSpec.includes(name), `C++ No public spec missing ${name}`);
  }
  assert.equal(cppNoSpec.includes('nlohmann_json'), false);
  assert.equal(cppNoSpec.includes('glaze'), false);
  const json = formatSubset([], 'json', 'cpp', bench, CATALOG).map((e) => e.serializer);
  assert.ok(json.includes('glaze'), 'catalog-only JSON library stays on JSON');
  assert.ok(json.includes('nlohmann_json'));
  for (const name of DAGR_NAMES) assert.equal(json.includes(name), false, name);

  const allNoSpec = noSpecEntries({ language: '', benchVersions: bench, matrix: [], registered: CATALOG });
  for (const lang of ['cpp', 'rust']) {
    const got = allNoSpec
      .filter((e) => e.language === lang && DAGR_NAMES.includes(e.serializer))
      .map((e) => e.serializer)
      .sort();
    assert.deepEqual(got, [...DAGR_NAMES].sort(), lang);
  }

  const fromName = entriesFromRegistered(
    [{ language: 'cpp', name: 'dagr-packed' }],
    'cpp',
  );
  assert.equal(fromName.length, 1);
  assert.equal(fromName[0].serializer, 'dagr-packed');

  const audit = auditComplianceGroups({
    language: 'cpp',
    benchVersions: bench,
    matrix: [],
    registered: CATALOG,
  });
  assert.deepEqual(audit.issues, []);
});

test('live C++ and All rosters list Dagr under No public spec', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const langs = ['cpp', 'rust', 'go', 'python', 'javascript', 'swift', 'mojo'];
  const benchVersions = {};
  for (const lang of langs) {
    benchVersions[lang] = benchMapFromStats(loadJsonGz(`stats_${lang}_latest.json.gz`));
    for (const name of DAGR_NAMES) {
      assert.equal(benchVersions[lang][name], '2026.10.1', `${lang} ${name}`);
    }
  }
  const cppNoSpec = noSpecEntries({
    language: 'cpp',
    benchVersions,
    matrix: compliance.matrix,
    registered: CATALOG,
  }).map((e) => e.serializer);
  for (const name of DAGR_NAMES) assert.ok(cppNoSpec.includes(name), name);
  const cppJson = formatSubset(compliance.matrix, 'json', 'cpp', benchVersions, CATALOG).map((e) => e.serializer);
  for (const name of DAGR_NAMES) assert.equal(cppJson.includes(name), false, name);

  const allNoSpec = noSpecEntries({
    language: '',
    benchVersions,
    matrix: compliance.matrix,
    registered: CATALOG,
  });
  for (const lang of ['cpp', 'rust']) {
    for (const name of DAGR_NAMES) {
      assert.ok(
        allNoSpec.some((e) => e.language === lang && e.serializer === name),
        `All No public spec missing ${lang}/${name}`,
      );
    }
  }
  for (const lang of ['', 'cpp']) {
    const report = auditComplianceGroups({
      language: lang,
      benchVersions,
      matrix: compliance.matrix,
      registered: CATALOG,
    });
    assert.deepEqual(report.issues, [], lang || 'all');
  }
});

test('registeredEntries lists Dagr with an empty format list', () => {
  for (const lang of ['cpp', 'rust', 'go', 'python', 'javascript', 'swift', 'mojo']) {
    const rows = registeredEntries(lang).filter((row) => row.serializer.startsWith('dagr-'));
    assert.deepEqual(rows.map((row) => row.serializer).sort(), [...DAGR_NAMES].sort(), lang);
    for (const row of rows) assert.deepEqual(row.formats, [], `${lang}/${row.serializer}`);
  }
});

test('mojo gld-kiln is measured as gld-kiln:0.2.0 under the Kiln spec', () => {
  const stats = loadJsonGz('stats_mojo_latest.json.gz');
  const payload = loadJsonGz('mojo_latest.json.gz');
  const names = new Set(stats.groups.map((g) => g.serializer));
  assert.equal(names.has('kiln'), false);
  assert.equal(names.has('gld-kiln'), true);
  const rows = stats.groups.filter((g) => g.serializer === 'gld-kiln');
  assert.equal(rows.length, 15);
  const seen = new Set();
  for (const row of rows) {
    assert.equal(row.serializer_version, '0.2.0');
    assert.equal(row.language, 'mojo');
    assert.equal(row.standard, 'kiln');
    assert.ok(row.data_set === 'suite' || row.data_set === 'tensor');
    assert.equal(serializerDisplayName(row.serializer, row.serializer_version), 'gld-kiln:0.2.0');
    const metrics = row.variants['iqr_1.5'];
    assert.ok(metrics.ser_median_ns > 0);
    assert.ok(metrics.deser_median_ns > 0);
    assert.ok(metrics.median_size_bytes > 0);
    seen.add(`${row.data_set}:${row.test_data}@${row.data_type_instance_count}`);
  }
  assert.deepEqual(
    [...seen].sort(),
    [
      'suite:document@1',
      'suite:document@100',
      'suite:event@1',
      'suite:event@100',
      'suite:message@1',
      'suite:message@100',
      'suite:strings@1',
      'suite:strings@100',
      'suite:telemetry@1',
      'suite:telemetry@100',
      'tensor:prompt@1',
      'tensor:request@1',
      'tensor:shard@1',
      'tensor:tensor@1',
      'tensor:tensor_view@1',
    ],
  );
  const message = rows.find((g) => g.test_data === 'message' && g.data_type_instance_count === 1);
  const messageMetrics = message.variants['iqr_1.5'];
  assert.equal(messageMetrics.median_size_bytes, 57);
  assert.equal(formatLabel('kiln'), 'Kiln');
  assert.deepEqual(classifySerializer('mojo', 'gld-kiln'), ['kiln']);
  assert.equal(catalogMissing('mojo', 'gld-kiln'), false);
  assert.equal(catalogMissing('mojo', 'kiln'), true);
  const registered = registeredEntries('mojo').find((row) => row.serializer === 'gld-kiln');
  assert.deepEqual(registered.formats, ['kiln']);
  const placeholders = missingRegisteredRows({
    language: 'mojo',
    measuredNames: [...names],
    registrations: registeredEntries('mojo').filter((row) => !row.formats.length),
    testData: 'message@n=1',
  });
  assert.equal(placeholders.some((row) => row.serializer === 'gld-kiln' || row.serializer === 'kiln'), false);
  const listed = payload.configs.serializers.items.find((item) => item.name === 'gld-kiln');
  assert.deepEqual(listed, { name: 'gld-kiln', version: '0.2.0' });
});

test('live gld-kiln ports and Fortran gld-arrow have compliance cells', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const kilnLangs = ['c', 'cpp', 'csharp', 'go', 'java', 'javascript', 'python', 'rust', 'swift', 'zig'];
  for (const language of kilnLangs) {
    const cells = compliance.matrix.filter(
      (row) => row.language === language && row.serializer === 'gld-kiln' && row.format === 'kiln',
    );
    assert.equal(cells.length, 1, language);
    assert.equal(cells[0].standard, 'Kiln wire v2');
    assert.equal(cells[0].version, 'v2');
    assert.equal(cells[0].serializer_version, '0.2.0', language);
    assert.equal(cells[0].passed, 46, language);
    assert.equal(cells[0].failed, 0, language);
    assert.equal(cells[0].total, 46, language);
  }
  const arrow = compliance.matrix.filter(
    (row) => row.language === 'fortran' && row.serializer === 'gld-arrow' && row.format === 'arrow',
  );
  assert.equal(arrow.length, 1);
  assert.equal(arrow[0].standard, 'Arrow IPC stream');
  assert.equal(arrow[0].passed, 3);
  assert.equal(arrow[0].failed, 1);
  assert.equal(arrow[0].total, 4);
  assert.equal(arrow[0].serializer_version, '0.2.0');
});

test('live mojo gld-kiln has a scored Kiln wire v2 cell', () => {
  const compliance = loadJsonGz('compliance.json.gz');
  const cells = compliance.matrix.filter(
    (row) => row.language === 'mojo' && row.serializer === 'gld-kiln' && row.format === 'kiln',
  );
  assert.equal(cells.length, 1);
  assert.equal(cells[0].standard, 'Kiln wire v2');
  assert.equal(cells[0].version, 'v2');
  assert.equal(cells[0].serializer_version, '0.3.0');
  assert.equal(cells[0].passed, 46);
  assert.equal(cells[0].failed, 0);
  assert.equal(cells[0].total, 46);
  const heat = complianceHeatmap(compliance.matrix, { format: 'kiln', language: 'mojo' });
  assert.deepEqual(heat.columns.map((column) => column.standard), ['Kiln wire v2']);
  assert.equal(heat.columns[0].unscored, undefined);
  assert.ok(heat.rows.some((row) => row.serializer === 'gld-kiln'));
});

test('compliance publishes failures beside the matrix and keeps pass counts there', () => {
  const doc = loadJsonGz('compliance.json.gz');
  const failures = loadJsonGz('compliance-failures.json.gz');
  assert.equal(doc.results, undefined);
  assert.ok(Array.isArray(failures));
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let errors = 0;
  for (const cell of doc.matrix) {
    passed += Number(cell.passed) || 0;
    failed += Number(cell.failed) || 0;
    skipped += Number(cell.skipped) || 0;
    errors += Number(cell.errors) || 0;
  }
  assert.equal(passed, doc.passed);
  assert.equal(failed, doc.failed);
  assert.equal(skipped, doc.skipped);
  assert.equal(errors, doc.errors);
  const outcomes = {};
  for (const row of failures) {
    outcomes[row.outcome] = (outcomes[row.outcome] || 0) + 1;
  }
  assert.equal(outcomes.pass || 0, 0);
  assert.equal(outcomes.fail || 0, failed);
  assert.equal(outcomes.skip || 0, skipped);
  assert.equal(outcomes.error || 0, errors);
});

test('blank runner sources are filled from the JSON catalog fixture', () => {
  // Issue 298: NetJSON and json-fortran showed Source "" for these fixtures.
  // The page quotes the first row's input with JSON.stringify.
  const failures = loadJsonGz('compliance-failures.json.gz');
  const want = {
    'jts-8259-n_array_colon_instead_of_comma': '["": 1]',
    'jts-8259-n_number_minus_space_1': '[- 1]',
  };
  for (const [id, input] of Object.entries(want)) {
    const rows = failures.filter((row) => row.id === id && row.standard === 'RFC 8259');
    assert.ok(rows.length >= 2, id);
    assert.equal(rows[0].input, input, id);
    assert.equal(rows[0].outcome, 'fail', id);
    assert.ok(rows.some((row) => row.language === 'csharp' && row.serializer === 'NetJSON'), id);
    for (const row of rows) {
      if (row.input != null) assert.equal(row.input, input, `${id} ${row.serializer}`);
    }
  }
});

test('bench-versions.json is the stats roster without the stats bodies', () => {
  const published = loadJsonGz('bench-versions.json');
  for (const [lang, versions] of Object.entries(published)) {
    const stats = loadJsonGz(`stats_${lang}_latest.json.gz`);
    assert.deepEqual(versions, benchMapFromGroups(stats.groups), lang);
  }
  assert.ok(Object.keys(published).length >= 14);
});

test('alias table only remaps known split names', () => {
  for (const [lang, map] of Object.entries(SERIALIZER_ALIASES)) {
    for (const [from, to] of Object.entries(map)) {
      assert.notEqual(from, to, `${lang} ${from}`);
      assert.equal(canonicalSerializer(lang, from), to);
    }
  }
});
