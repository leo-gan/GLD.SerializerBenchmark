/**
 * Compliance view — spec-quality counterpart to Overview timings.
 *
 * Data: public/data/compliance.json.gz from dashboard/scripts/sync-compliance.py
 * (fed by ./scripts/run-compliance.sh). Pass counts live on the matrix.
 * Case rows are the failures the page can open.
 */
import './compliance.css';
import { LANG_LABELS, escapeHtml, fetchJsonMaybeGzip, langLabel as sharedLangLabel, unique } from './page.js';
import { serializerDisplayName, serializerSelectLabel } from './format.js';
import {
  loadSerializerSources,
  serializerNameHtml,
} from './serializer-sources.js';
import {
  languageOf as languageOfCell,
  matchesRow as matrixMatchesRow,
  parseRowIdentity,
  rowIdentity,
  serializerOf,
} from './compliance-matrix.js';
import {
  EMPTY_STANDARDS_SEP_ID,
  NO_SPEC,
  formatLabel,
  noSpecEntries as computeNoSpecEntries,
  normalizeMatrixCell,
  complianceHeatmap,
  formatSubset,
  rosterEntries,
  rowIsUnscored,
  standardMenuOptions,
} from './compliance-groups.js';
import { registeredEntries } from './compliance-classify.js';
import { formatComplianceHash, parseComplianceHash } from './dash-hash.js';

const DATA_URL = 'data/compliance.json.gz';
const DATA_URL_PLAIN = 'data/compliance.json';
const ALL_LANG = 'all';
const REGISTERED = registeredEntries();

let payload = null;
let loadError = null;
let normalizedMatrix = [];
/** @type {Map<string, object[]>} */
let matrixByLang = new Map();
/** @type {Map<string, object[]>} key = `${lang}\0${ser}\0${std}` */
let matrixByCell = new Map();
/** @type {Map<string, string>} key = `${lang}\0${ser}` */
let versionByRowKey = new Map();
/** @type {Map<string, string>} */
let versionBySer = new Map();
/** @type {Map<string, string>} */
let specUrlByStd = new Map();
let failureRows = null;
let failurePromise = null;
/** @type {Map<string, object[]>} key = `${lang}\0${ser}\0${std}` */
let failuresByCell = new Map();
/** @type {Map<string, object[]>} key = `${ser}\0${std}` */
let failuresBySerStd = new Map();
let rootBound = false;
/** language → { serializer name → version from latest bench stats } */
let benchVersions = null;
let ui = {
  lang: '',
  format: 'json',
  serializer: '',
  panel: null,
};

function langLabel(id) {
  return sharedLangLabel(id, 'All');
}

function isMultiLang() {
  return ui.lang === ALL_LANG && languageIds().length > 1;
}

function languageOf(row) {
  return languageOfCell(row, ui.lang === ALL_LANG ? '' : ui.lang);
}

function matchesRow(row, key) {
  return matrixMatchesRow(row, key, ui.lang === ALL_LANG ? '' : ui.lang);
}

function versionForLabel(row) {
  const fromRow = row?.serializer_version == null ? '' : String(row.serializer_version).trim();
  if (fromRow && fromRow !== 'unknown' && fromRow !== '—') return fromRow;
  return benchVersion(String(row?.language || payload?.language || ''), serializerOf(row));
}

function serializerLabel(row) {
  return serializerDisplayName(serializerOf(row), versionForLabel(row));
}

function benchVersion(language, name) {
  return benchVersions?.[language]?.[name] || '';
}

function noSpecLabel(entry, { withLang = false } = {}) {
  const name = serializerDisplayName(entry.serializer, benchVersion(entry.language, entry.serializer));
  return withLang ? `${langLabel(entry.language)} · ${name}` : name;
}

function groupingArgs(lang = ui.lang) {
  return {
    language: !lang || lang === ALL_LANG ? '' : lang,
    benchVersions: benchVersions || {},
    matrix: normalizedMatrix,
    registered: REGISTERED,
  };
}

function resolveSerializerKey(lang, name) {
  if (!name) return '';
  const parsed = parseRowIdentity(name);
  const ser = parsed.serializer || name;
  const serLang = parsed.language || (lang && lang !== ALL_LANG ? lang : '');
  if (serLang && ser) return rowIdentity({ language: serLang, serializer: ser });
  return ser;
}

function serializerNameFromUi() {
  return parseRowIdentity(ui.serializer).serializer || '';
}

function applyHashToUi(loc) {
  if (loc.lang) ui.lang = loc.lang;
  if (loc.serializer) {
    ui.serializer = resolveSerializerKey(loc.lang, loc.serializer);
    ui.format = loc.format === undefined ? '' : loc.format;
    return;
  }
  ui.serializer = '';
  if (!loc.lang) ui.format = 'json';
  else if (loc.format !== undefined) ui.format = loc.format;
}

function complianceHref() {
  const ser = serializerNameFromUi();
  return formatComplianceHash({
    lang: ui.lang,
    serializer: ser,
    format: ser ? ui.format : '',
  });
}

function setHashFromUi() {
  const next = complianceHref();
  if (window.location.hash !== next) window.location.hash = next;
  else render();
}

function syncHashQuiet() {
  const next = complianceHref();
  if (window.location.hash === next) return;
  const url = `${window.location.pathname}${window.location.search}${next}`;
  try {
    window.history.replaceState(null, '', url);
  } catch {
    window.location.hash = next;
  }
}

function parseHash() {
  return parseComplianceHash(window.location.hash);
}

function setComplianceView(on) {
  document.body.classList.toggle('dash-view-compliance', on);
  if (on) {
    document.body.classList.remove('dash-view-overview', 'dash-view-compare', 'dash-view-experiments');
  }
  const link = document.getElementById('nav-compliance-link');
  if (link) link.parentElement?.classList.toggle('active', on);
  if (on) {
    document.querySelectorAll('.section-nav li').forEach((li) => {
      if (li.querySelector('#nav-compliance-link')) return;
      li.classList.remove('active');
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

async function loadBenchVersions() {
  if (benchVersions) return benchVersions;
  // Name → version only. The stats files are the measurements, tens of megabytes,
  // and the table does not read them.
  try {
    const res = await fetch('data/bench-versions.json');
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    benchVersions = data && typeof data === 'object' ? data : {};
  } catch (err) {
    console.warn('bench versions unavailable', err);
    benchVersions = {};
  }
  return benchVersions;
}

function recordRowMeta(row, fallbackLang) {
  if (!row || typeof row !== 'object') return;
  const lang = String(row.language || fallbackLang || 'python');
  const ser = serializerOf(row);
  const ver = row.serializer_version == null ? '' : String(row.serializer_version).trim();
  if (ver && ver !== 'unknown' && ver !== '—' && ser) {
    const rk = `${lang}\0${ser}`;
    if (!versionByRowKey.has(rk)) versionByRowKey.set(rk, ver);
    if (!versionBySer.has(ser)) versionBySer.set(ser, ver);
  }
  const std = row.standard == null ? '' : String(row.standard);
  if (std && !specUrlByStd.has(std)) {
    if (String(row.standard_url || '').startsWith('http')) {
      specUrlByStd.set(std, String(row.standard_url));
    } else if (String(row.section_url || '').startsWith('http')) {
      const docUrl = documentUrl(row.section_url);
      if (docUrl) specUrlByStd.set(std, docUrl);
    }
  }
}

function indexMatrixPayload(doc) {
  const fallback = doc?.language || '';
  normalizedMatrix = (Array.isArray(doc?.matrix) ? doc.matrix : []).map((cell) =>
    normalizeMatrixCell(cell, fallback),
  );
  matrixByLang = new Map();
  matrixByCell = new Map();
  versionByRowKey = new Map();
  versionBySer = new Map();
  specUrlByStd = new Map();
  for (const cell of normalizedMatrix) {
    const lang = String(cell.language || fallback || 'python');
    let langList = matrixByLang.get(lang);
    if (!langList) {
      langList = [];
      matrixByLang.set(lang, langList);
    }
    langList.push(cell);
    const ck = `${lang}\0${serializerOf(cell)}\0${String(cell.standard || '')}`;
    let cellList = matrixByCell.get(ck);
    if (!cellList) {
      cellList = [];
      matrixByCell.set(ck, cellList);
    }
    cellList.push(cell);
    recordRowMeta(cell, fallback);
  }
  if (Array.isArray(doc?.results)) {
    failureRows = indexFailureRows(hydrateFailureRows(doc.results), fallback);
  }
}

function indexFailureRows(rows, fallback = payload?.language || '') {
  const normalized = rows.map((row) => normalizeMatrixCell(row, fallback));
  failuresByCell = new Map();
  failuresBySerStd = new Map();
  for (const row of normalized) {
    const lang = String(row.language || fallback || 'python');
    const ser = serializerOf(row);
    const std = String(row.standard || '');
    const ck = `${lang}\0${ser}\0${std}`;
    let list = failuresByCell.get(ck);
    if (!list) {
      list = [];
      failuresByCell.set(ck, list);
    }
    list.push(row);
    const sk = `${ser}\0${std}`;
    let slist = failuresBySerStd.get(sk);
    if (!slist) {
      slist = [];
      failuresBySerStd.set(sk, slist);
    }
    slist.push(row);
    recordRowMeta(row, fallback);
  }
  return normalized;
}

async function loadPayload() {
  if (payload || loadError) return;
  try {
    try {
      payload = await fetchJsonMaybeGzip(DATA_URL);
    } catch (err) {
      payload = await fetchJsonMaybeGzip(DATA_URL_PLAIN);
    }
    indexMatrixPayload(payload);
  } catch (err) {
    loadError = err;
  }
}

const CASE_METADATA_KEYS = [
  'title',
  'paragraph',
  'section',
  'section_title',
  'section_url',
  'input',
  'input_encoding',
  'requirement',
  'expect',
];

function hydrateFailureRows(rows) {
  const caseById = new Map();
  return rows.map((row) => {
    if (!row || row.outcome === 'skip') return row;
    const ckey = `${row.format || ''}\0${row.standard || ''}\0${row.id || ''}`;
    let meta = caseById.get(ckey);
    if (!meta) {
      meta = {};
      for (const k of CASE_METADATA_KEYS) {
        if (row[k] != null) meta[k] = row[k];
      }
      caseById.set(ckey, meta);
      return row;
    }
    return { ...meta, ...row };
  });
}

function loadFailures() {
  if (failureRows) return Promise.resolve(failureRows);
  if (Array.isArray(payload?.results)) {
    failureRows = indexFailureRows(hydrateFailureRows(payload.results));
    return Promise.resolve(failureRows);
  }
  if (!failurePromise) {
    failurePromise = fetchJsonMaybeGzip('data/compliance-failures.json.gz')
      .then((doc) => {
        const rows = Array.isArray(doc) ? doc : doc?.results;
        if (!Array.isArray(rows)) throw new Error('failure payload is empty');
        failureRows = indexFailureRows(hydrateFailureRows(rows));
        return failureRows;
      })
      .catch((err) => {
        failurePromise = null;
        throw err;
      });
  }
  return failurePromise;
}

function rateClass(rate) {
  if (rate == null) return 'cmp-cell-empty';
  if (rate >= 0.999) return 'cmp-cell-ok';
  if (rate >= 0.85) return 'cmp-cell-warn';
  return 'cmp-cell-bad';
}

function pct(rate) {
  if (rate == null) return '—';
  return `${Math.round(rate * 100)}%`;
}

function languageIds() {
  const fromPayload = Array.isArray(payload?.languages) ? payload.languages.map(String) : [];
  const fromRows = unique(payload?.results || [], 'language');
  const fromBench = Object.keys(benchVersions || {});
  const fromSuite = Object.keys(LANG_LABELS);
  const ids = [];
  const have = new Set();
  for (const id of [...fromPayload, ...fromRows, ...fromBench, ...fromSuite]) {
    if (!id || have.has(id)) continue;
    have.add(id);
    ids.push(id);
  }
  return ids.length ? ids : ['python'];
}

function noSpecEntries(lang) {
  return computeNoSpecEntries(groupingArgs(lang));
}

function matrixForLang() {
  if (!ui.lang || ui.lang === ALL_LANG) return normalizedMatrix;
  return matrixByLang.get(ui.lang) || [];
}

function cellFailureRows(serializer, standard) {
  const parsed = parseRowIdentity(serializer);
  const ser = parsed.serializer || serializer;
  const lang = parsed.language || (ui.lang && ui.lang !== ALL_LANG ? ui.lang : '');
  const list = lang
    ? failuresByCell.get(`${lang}\0${ser}\0${standard}`) || []
    : failuresBySerStd.get(`${ser}\0${standard}`) || [];
  if (!ui.format) return list;
  return list.filter((row) => String(row.format) === ui.format);
}

function cellMatrixRows(serializer, standard) {
  const parsed = parseRowIdentity(serializer);
  const ser = parsed.serializer || serializer;
  const lang = parsed.language || (ui.lang && ui.lang !== ALL_LANG ? ui.lang : '');
  if (lang) return matrixByCell.get(`${lang}\0${ser}\0${standard}`) || [];
  return matrixForLang().filter(
    (cell) => matchesRow(cell, serializer) && String(cell.standard) === standard,
  );
}

function selectHtml(id, label, values, current, labelFn) {
  const standardMenu = id === 'cmp-filter-standard';
  const opts = [
    standardMenu
      ? '<option value="" class="std-opt-all">ALL</option>'
      : '<option value="">All</option>',
  ];
  for (const v of values) {
    const item = v && typeof v === 'object' ? v : { id: v };
    const value = item.id ?? '';
    const text = item.label || (labelFn ? labelFn(value) : value);
    const sel = !item.disabled && value === current ? ' selected' : '';
    const disabled = item.disabled ? ' disabled' : '';
    const cls = [];
    if (standardMenu && value === NO_SPEC) cls.push('std-opt-nospec', 'cmp-opt-nospec');
    if (item.disabled) cls.push('cmp-opt-sep');
    if (standardMenu && item.disabled) cls.push('std-opt-sep');
    const extra = cls.length ? ` class="${cls.join(' ')}"` : '';
    opts.push(
      `<option value="${escapeHtml(value)}"${sel}${disabled}${extra}>${escapeHtml(text)}</option>`,
    );
  }
  const selectCls = [];
  if (standardMenu && !current) selectCls.push('std-select-all');
  if (standardMenu && current === NO_SPEC) selectCls.push('std-select-nospec');
  const filterClass = current === NO_SPEC ? 'cmp-filter cmp-filter-nospec' : 'cmp-filter';
  const selectClass = selectCls.length ? ` class="${selectCls.join(' ')}"` : '';
  return `<label class="${filterClass}">${escapeHtml(label)}
    <select id="${id}"${selectClass}>${opts.join('')}</select></label>`;
}

function renderEmpty(root, message) {
  root.innerHTML = `
    <div class="cmp-header">
      <h2 class="chart-title">Compliance</h2>
      <p class="section-help">${message}</p>
    </div>`;
}

function quoteSource(row) {
  const raw = row.input == null ? '' : String(row.input);
  if (row.input_encoding === 'hex') return `hex ${raw}`;
  return JSON.stringify(raw);
}

function failureText(row) {
  const expect = row.expect;
  const observed = row.observed || row.detail || '';
  if (expect === 'reject' && row.outcome === 'fail') {
    return `The serializer accepted this input. The spec requires a reject (${row.requirement || 'MUST NOT'}).`;
  }
  if (expect === 'accept' && row.outcome === 'fail') {
    if (/Error|error/.test(observed)) {
      return `The serializer rejected this input. The spec requires accept (${row.requirement || 'MUST'}).`;
    }
    return `Decoded value does not match the catalog. ${observed}`;
  }
  return row.detail || observed || 'Did not match the cited rule.';
}

function specHtml(row) {
  const label = [row.section, row.section_title].filter(Boolean).join(' — ') || 'Spec';
  if (!row.section_url) return escapeHtml(label);
  return `<a href="${escapeHtml(row.section_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

function documentUrl(url) {
  const raw = String(url || '').trim();
  if (!raw.startsWith('http')) return '';
  const hash = raw.indexOf('#');
  return hash === -1 ? raw : raw.slice(0, hash);
}

function columnSpecUrl(column) {
  if (column.standard_url && String(column.standard_url).startsWith('http')) {
    return String(column.standard_url);
  }
  return specUrlByStd.get(String(column.key)) || '';
}

function columnTitleHtml(column) {
  const label = escapeHtml(column.standard);
  const href = columnSpecUrl(column);
  if (!href) return label;
  return `<a class="cmp-col-spec" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="Open the published standard">${label}</a>`;
}

function renderFailCard(row) {
  return `
    <article class="cmp-fail-card">
      <h4 class="cmp-fail-id">${escapeHtml(row.title || row.id)}</h4>
      <p class="cmp-fail-meta">${escapeHtml(row.id)} · ${serializerNameHtml(row.language, serializerOf(row), serializerLabel(row))} · ${escapeHtml(row.standard || '')}</p>
      <dl class="cmp-fail-dl">
        <dt>Source</dt>
        <dd><pre>${escapeHtml(quoteSource(row))}</pre></dd>
        <dt>Output</dt>
        <dd><pre>${escapeHtml(row.observed || row.detail || '—')}</pre></dd>
        <dt>Failure</dt>
        <dd>${escapeHtml(failureText(row))}${row.paragraph ? ` <span class="cmp-rule">${escapeHtml(row.paragraph)}</span>` : ''}</dd>
        <dt>Spec</dt>
        <dd>${specHtml(row)}</dd>
      </dl>
    </article>`;
}

function renderNoSpecHeatmap() {
  const entries = noSpecEntries(ui.lang).filter((e) => {
    if (!ui.serializer) return true;
    return ui.serializer === e.serializer || ui.serializer === e.key || ui.serializer === rowIdentity(e);
  });
  if (!entries.length) {
    return '<p class="section-help">Every serializer for this language already appears under a scored standard.</p>';
  }
  const multiLang = ui.lang === ALL_LANG && languageIds().length > 1;
  const body = entries
    .map((e) => {
      const label = noSpecLabel(e, { withLang: multiLang });
      return `<tr><th scope="row">${escapeHtml(label)}</th></tr>`;
    })
    .join('');
  return `
    <div class="table-container cmp-heat-wrap">
      <table class="data-table cmp-heat cmp-heat-list">
        <thead><tr><th>Serializer</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
}

function renderHeatmap(matrix) {
  if (ui.format === NO_SPEC) return renderNoSpecHeatmap();
  const group = groupingArgs();
  const extras = ui.format
    ? formatSubset(matrix, ui.format, group.language, group.benchVersions, group.registered)
    : rosterEntries(group);
  const { columns, rows } = complianceHeatmap(matrix, {
    format: ui.format,
    serializerKey: ui.serializer,
    language: group.language,
    benchVersions: group.benchVersions,
    extras,
    registered: group.registered,
  });
  if (!rows.length) {
    return '<p class="section-help">No results for this standard.</p><div id="cmp-fail-panel" class="cmp-fail-panel" hidden></div>';
  }
  const head = columns.map((c) => `<th>${columnTitleHtml(c)}</th>`).join('');
  const multiLang = isMultiLang();
  const body = rows
    .map((row) => {
      const tds = columns
        .map((col) => {
          const acc = row.byStandard.get(col.key);
          if (!acc) {
            const title = col.unscored ? ' title="No validity corpus"' : '';
            return `<td class="cmp-cell-empty"${title}>—</td>`;
          }
          const judged = acc.passed + acc.failed;
          const rate = judged ? acc.passed / judged : null;
          return `<td class="${rateClass(rate)}">
            <button type="button" class="cmp-cell-btn" data-cmp-ser="${escapeHtml(row.key)}" data-cmp-std="${escapeHtml(col.key)}">
              ${escapeHtml(pct(rate))} / ${acc.passed}/${acc.total}
            </button>
          </td>`;
        })
        .join('');
      const serName = serializerOf(row.sample) || row.serializer || '';
      const serLang = row.language || languageOfCell(row.sample) || ui.lang;
      const linked = serializerNameHtml(serLang, serName, serializerLabel(row.sample));
      const label = multiLang ? `${escapeHtml(langLabel(row.language))} · ${linked}` : linked;
      const families = !ui.format && Array.isArray(row.formats) ? row.formats : [];
      const familyHtml = families.length
        ? ` <span class="cmp-row-formats">${escapeHtml(families.map(formatLabel).join(' · '))}</span>`
        : '';
      const rowClass = rowIsUnscored(row) ? ' class="cmp-row-unscored"' : '';
      return `<tr${rowClass}><th scope="row">${label}${familyHtml}</th>${tds}</tr>`;
    })
    .join('');
  return `
    <div class="table-container cmp-heat-wrap">
      <table class="data-table cmp-heat">
        <thead><tr><th>Serializer</th>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
    <div id="cmp-fail-panel" class="cmp-fail-panel" hidden></div>`;
}

let openToken = 0;

function paintCellPanel(serializer, standard) {
  const rows = cellFailureRows(serializer, standard);
  const fails = rows.filter((row) => row.outcome === 'fail' || row.outcome === 'error');
  const panel = document.getElementById('cmp-fail-panel');
  if (!panel) return;
  const sample = rows[0] || cellMatrixRows(serializer, standard)[0] || {};
  const heading = `${serializerLabel(sample) || serializer} × ${standard}`;
  if (!fails.length) {
    const quiet = quietCases(serializer, standard);
    panel.hidden = false;
    panel.innerHTML = `
      <div class="cmp-fail-head">
        <h3>${escapeHtml(heading)}</h3>
        <button type="button" class="tab-btn" id="cmp-fail-close">Close</button>
      </div>
      <p class="section-help">No failures in this cell (${quiet} case${quiet === 1 ? '' : 's'} passed or skipped).</p>`;
    document.getElementById('cmp-fail-close')?.addEventListener('click', closeCellPanel);
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    syncHashQuiet();
    return;
  }
  panel.hidden = false;
  panel.innerHTML = `
    <div class="cmp-fail-head">
      <h3>${escapeHtml(heading)} — ${fails.length} failure${fails.length === 1 ? '' : 's'}</h3>
      <button type="button" class="tab-btn" id="cmp-fail-close">Close</button>
    </div>
    ${fails.map(renderFailCard).join('')}`;
  document.getElementById('cmp-fail-close')?.addEventListener('click', closeCellPanel);
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  syncHashQuiet();
}

function openCellPanel(serializer, standard) {
  const panel = document.getElementById('cmp-fail-panel');
  if (!panel) return;
  ui.panel = { serializer, standard };
  ui.serializer = serializer;
  const token = ++openToken;
  if (failureRows || Array.isArray(payload?.results)) {
    paintCellPanel(serializer, standard);
    return;
  }
  panel.hidden = false;
  panel.innerHTML = '<p class="section-help">Loading failures…</p>';
  loadFailures()
    .then(() => {
      if (token !== openToken) return;
      paintCellPanel(serializer, standard);
    })
    .catch((err) => {
      if (token !== openToken) return;
      panel.hidden = false;
      panel.innerHTML = `<p class="section-help">Could not load failure cases (${escapeHtml(err.message)}).</p>`;
    });
}

function closeCellPanel() {
  openToken += 1;
  ui.panel = null;
  const panel = document.getElementById('cmp-fail-panel');
  if (panel) {
    panel.hidden = true;
    panel.innerHTML = '';
  }
}

function kpisFromMatrix(cells) {
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let errors = 0;
  for (const cell of cells || []) {
    passed += Number(cell.passed) || 0;
    failed += Number(cell.failed) || 0;
    skipped += Number(cell.skipped) || 0;
    errors += Number(cell.errors) || 0;
  }
  return { passed, failed, skipped, errors, total: passed + failed + skipped + errors };
}

/** Cases that passed or were skipped. Their text is not in the payload. */
function quietCases(serializer, standard) {
  let n = 0;
  for (const cell of cellMatrixRows(serializer, standard)) {
    if (ui.format && String(cell.format) !== ui.format) continue;
    n += (Number(cell.passed) || 0) + (Number(cell.skipped) || 0);
  }
  return n;
}

function renderLangTabs(tabIds) {
  if (!tabIds.length) return '';
  return `
    <div class="exp-lang-tabs lang-tabs tabs" role="tablist" aria-label="Language">
      ${tabIds
        .map((id) => {
          const active = id === ui.lang ? ' active' : '';
          const all = id === ALL_LANG ? ' lang-tab-all' : '';
          const label = id === ALL_LANG ? 'ALL' : langLabel(id);
          return `<button type="button" class="tab-btn${all}${active}" data-cmp-lang="${escapeHtml(id)}">${escapeHtml(label)}</button>`;
        })
        .join('')}
    </div>`;
}

function bindComplianceRoot(root) {
  if (rootBound || !root) return;
  rootBound = true;
  root.addEventListener('click', (e) => {
    const langBtn = e.target.closest?.('[data-cmp-lang]');
    if (langBtn && root.contains(langBtn)) {
      ui.lang = langBtn.getAttribute('data-cmp-lang') || '';
      ui.serializer = '';
      ui.panel = null;
      setHashFromUi();
      return;
    }
    const cellBtn = e.target.closest?.('.cmp-cell-btn');
    if (cellBtn && root.contains(cellBtn)) {
      openCellPanel(
        cellBtn.getAttribute('data-cmp-ser') || '',
        cellBtn.getAttribute('data-cmp-std') || '',
      );
    }
  });
  root.addEventListener('change', (e) => {
    const id = e.target?.id;
    if (id === 'cmp-filter-standard') {
      const next = e.target.value;
      if (next === EMPTY_STANDARDS_SEP_ID) return;
      ui.format = next;
      ui.serializer = '';
      ui.panel = null;
      setHashFromUi();
    } else if (id === 'cmp-filter-serializer') {
      ui.serializer = e.target.value;
      setHashFromUi();
    }
  });
}

function renderMain(root) {
  bindComplianceRoot(root);
  const langIds = languageIds();
  const tabIds = langIds.length ? [...langIds, ALL_LANG] : [ALL_LANG];
  if (!ui.lang || !tabIds.includes(ui.lang)) ui.lang = langIds[0] || ALL_LANG;

  const noSpec = ui.format === NO_SPEC;
  const allStandards = !ui.format;
  const matrix = matrixForLang();
  const kpis = noSpec ? { passed: 0, failed: 0, skipped: 0, errors: 0, total: 0 } : kpisFromMatrix(matrix);
  const judged = kpis.passed + kpis.failed;
  const rate = judged ? kpis.passed / judged : null;
  const group = groupingArgs();
  const roster = rosterEntries(group);
  const noSpecList = noSpecEntries(ui.lang);
  const noSpecByKey = new Map(noSpecList.map((e) => [e.key, e]));
  const formats = standardMenuOptions(group);
  const serializers = noSpec
    ? noSpecList.map((e) => e.key)
    : allStandards
      ? roster.map((e) => e.key)
      : formatSubset(matrix, ui.format, group.language, group.benchVersions, group.registered).map((e) => e.key);
  const namesInList = serializers.map((key) => parseRowIdentity(key).serializer || key);

  root.innerHTML = `
    <div class="cmp-header">
      <h2 class="chart-title">Compliance</h2>
      <p class="section-help">
        Registered serializers, including ones with no published timing run,
        scored against the published format spec instead of a stopwatch.
        <a href="../compliance/">How the catalog is built</a>
      </p>
    </div>
    <p class="cmp-scope">
      Each cell asks: did this library accept what the spec requires, and reject
      what it forbids? The inputs are the official parse tests for that format,
      plus cases written from the spec text. XML is not scored. Standard → All
      lists every registered serializer once. A library that speaks more than
      one family appears under each of those Standards and still only once
      in All. No public spec is All minus the union of those families.
    </p>
    ${renderLangTabs(tabIds)}
    <p class="cmp-meta">
      ${escapeHtml(ui.lang === ALL_LANG ? 'All languages' : langLabel(ui.lang))}
      ${
        noSpec
          ? ` · ${noSpecList.length} serializer${noSpecList.length === 1 ? '' : 's'} · not scored`
          : ` · ${roster.length} serializer${roster.length === 1 ? '' : 's'} · ${kpis.passed} pass · ${kpis.failed} fail · ${escapeHtml(pct(rate))} pass rate · ${kpis.total} checks`
      }
      · ${escapeHtml(payload.generated_at || '')}
      · source ${escapeHtml(payload.source || 'compliance.json')}
    </p>
    <div class="cmp-filters">
      ${selectHtml('cmp-filter-standard', 'Standard', formats, ui.format, formatLabel)}
      ${selectHtml('cmp-filter-serializer', 'Serializer', serializers, ui.serializer, (name) => {
        const qualified = parseRowIdentity(name);
        const language = qualified.language;
        const ser = qualified.serializer || name;
        if (noSpec) {
          const hit = noSpecByKey.get(name) || noSpecList.find((e) => e.serializer === ser && (!language || e.language === language));
          return hit ? noSpecLabel(hit, { withLang: isMultiLang() }) : name;
        }
        if (language) {
          const ver = versionByRowKey.get(`${language}\0${ser}`) || benchVersion(language, ser);
          const label = serializerSelectLabel(ser, ver, namesInList);
          return isMultiLang() ? `${langLabel(language)} · ${label}` : label;
        }
        const ver = versionBySer.get(name) || '';
        return ver ? serializerSelectLabel(name, ver, namesInList) : name;
      })}
    </div>
    <h3 class="cmp-kicker">${noSpec ? 'Serializers not scored under a public spec family' : 'Pass rate by serializer × standard version'}</h3>
    <p class="section-help">${
      noSpec
        ? 'All language serializers minus those that belong to JSON, YAML, MessagePack, Protocol Buffers, or another public family. Private and XML/CSV codecs land here. Group list only — no pass/fail cells.'
        : allStandards
          ? 'Every Overview serializer once. Family tags come from official docs. A scored cell means that language’s compliance runner decoded the catalog with that library. Empty cells mean the runner has no adapter for that pair yet, or this suite has no validity corpus for that standard. Click a scored cell to open failures.'
          : 'Serializers that implement this family (from official docs). Columns are versions. Empty cells mean this language’s runner does not yet decode that catalog, or the suite has no validity corpus for that standard. Click a scored cell to open failures.'
    }</p>
    ${renderHeatmap(matrix)}
  `;

  if (ui.serializer) {
    root.querySelector('.cmp-heat-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function render() {
  const root = document.getElementById('compliance');
  if (!root) return;
  const loc = parseHash();
  setComplianceView(loc.active);
  if (!loc.active) return;
  await Promise.all([loadSerializerSources(), loadPayload(), loadBenchVersions()]);
  if (loadError) {
    renderEmpty(
      root,
      `No compliance payload yet. From the repo root run <code>./scripts/run-compliance.sh</code>
      (${escapeHtml(loadError.message)}).`,
    );
    return;
  }
  if (!payload || !Array.isArray(payload.matrix)) {
    renderEmpty(root, 'Compliance payload is empty.');
    return;
  }
  applyHashToUi(loc);
  const langIds = languageIds();
  const tabIds = langIds.length ? [...langIds, ALL_LANG] : [ALL_LANG];
  if (ui.lang && !tabIds.includes(ui.lang)) ui.lang = langIds[0] || ALL_LANG;
  renderMain(root);
  if (loc.lang) syncHashQuiet();
}

function bindNav() {
  document.querySelectorAll('.section-nav a').forEach((link) => {
    link.addEventListener('click', () => {
      const href = link.getAttribute('href') || '';
      if (href === '#compliance' || href.startsWith('#compliance/')) {
        setComplianceView(true);
        if (window.location.hash !== href) window.location.hash = href;
        else queueMicrotask(render);
      } else {
        setComplianceView(false);
        if ((window.location.hash || '').startsWith('#compliance')) {
          history.replaceState(null, '', href);
        }
      }
    });
  });
  window.addEventListener('hashchange', render);
}

bindNav();
render();
