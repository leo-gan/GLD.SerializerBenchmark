/**
 * Dashboard UI terminology: always say **data type** (test_data control label).
 * Never use "fixture" in user-visible copy, notifications, KPIs, or export notes.
 * Internal helpers may still say fixture* in identifiers until renamed.
 */
import {
  initCharts,
  updateCharts,
  setChartLogScale,
  getChartLogScale,
  setRankSort,
  getRankSort,
  exportScatterPng,
  exportBarPng,
  resizeCharts,
} from './charts.js';
import { paretoOptimalGroups } from './pareto.js';
import { downloadDataUrl, escapeHtml, fetchJsonMaybeGzip } from './page.js';
import dimensionLabels from './public/data/dimension-labels.json' with { type: 'json' };
import {
  exampleIsSingleRecord,
  exampleSummary,
  exampleTypeIds,
  renderTypeExampleBody,
} from './type-examples.js';
import { aggregateCSVRecords, parseCSV } from './csv-upload.js';
import {
  formatSig,
  formatIntGrouped,
  formatMetricCell,
  formatRelativeCell,
  scalesFromGroups,
  metricHeaderLabel,
  metricKind,
  formatOpsCompact,
  formatTimeCompact,
  formatOpsCell,
  chooseLatencyUnit,
  chooseOpsUnit,
  serializerLabelFromGroup,
  serializerSelectLabel,
} from './format.js';
import {
  loadSerializerSources,
  serializerNameHtml,
  serializerSourceUrl,
} from './serializer-sources.js';
import {
  DATA_SET_ORDER,
  SUITE_TYPE_IDS,
  baseTypeId,
  instanceCount,
  compoundFixtureKey,
  dataSetForFixture,
  dataSetLabel,
  discoverFixtureOptions,
  groupMatchesDataSet,
  pickPreferredFixture,
  resolveStandardDataSet,
} from './fixture-types.js';
import {
  applyDimensionLabels,
  benchmarkStandardMenu,
  languagesForStandard,
  matchesStandard,
  missingRegisteredRows,
  NO_SERIALIZERS_SEP_ID,
} from './dimension-labels.js';
import { registeredEntries } from './compliance-classify.js';
import { NO_SPEC_LABEL, scoredFormatIds, standardMenuLabel } from './compliance-groups.js';
import { dashboardRunPanelOpen, dashboardViewFromHash } from './dash-hash.js';
import { foldIoGroups } from './fold-io.js';
import { compareFigurePng, mountCompareLatency, resizeCompareFigures } from './exp-charts.js';
import { normalizeShow, rowsForShow, toggleSeries } from './exp-export.js';
import {
  MAX_COMPARE_COLUMNS,
  ensureBaseline,
  orderedVisible,
  pickKey,
  resolvePickLanguages,
  togglePick,
  visiblePicks,
} from './compare-picks.js';
import {
  extractSpreadStats,
  isSpreadMetric,
  migrateSelectedMetrics,
  normalizeAvailableMetrics,
  renderDivergingRatioHtml,
  renderSpreadCellHtml,
  spreadLabel,
  spreadLatencyValues,
  spreadLegendHtml,
} from './table-visuals.js';
import { initTheme, onThemeChange } from './theme.js';

const SETTINGS_KEY = 'serializer-dashboard-settings-v2';
/** localStorage: hide first-visit orientation banner when set to "1". */
const ORIENTATION_KEY = 'serializer-dashboard-orientation-dismissed-v1';

const GROUP_META_KEYS = new Set([
  'serializer',
  'test_data',
  'mode',
  'language',
  'filter',
  'variants',
  'serializer_version',
  'type_config_hash',
  'StreamMode',
  'compounded',
  'compound_parts',
]);
/** Named sample-filter policies (must match analysis FILTER_POLICY_IDS). */
const FILTER_POLICY_FALLBACK = {
  all: {
    id: 'all',
    label: 'All trials (post-warmup)',
    description:
      'Every measured repetition after warmup. No IQR drop and no winsorization.',
  },
  'iqr_1.5': {
    id: 'iqr_1.5',
    label: 'IQR k=1.5 (strict / default)',
    description:
      'Paired Tukey fences (k=1.5) on ser/deser/total; drop if outlier on any.',
  },
  iqr_3: {
    id: 'iqr_3',
    label: 'IQR k=3 (loose)',
    description: 'Same paired IQR rule with k=3 (only extreme stalls removed).',
  },
  winsorize_5_95: {
    id: 'winsorize_5_95',
    label: 'Winsorize 5–95%',
    description: 'Clip ser/deser/total at 5th–95th percentiles; n unchanged.',
  },
};
const DEFAULT_FILTER_POLICY = 'iqr_1.5';
const FILTER_POLICY_ORDER = ['all', 'iqr_1.5', 'iqr_3', 'winsorize_5_95'];

function fixtureKey(g) {
  const raw = String(g?.test_data ?? '');
  const base = raw.replace(/(@n=\d+)+$/i, '') || raw;
  let n = g?.data_type_instance_count;
  if (n == null || n === '') {
    const m = raw.match(/@n=(\d+)(?:@n=\d+)*$/i);
    if (m) n = Number(m[1]);
  }
  if (n != null && n !== '' && Number(n) > 0) {
    return `${base}@n=${Number(n)}`;
  }
  return base;
}

const ALL_LANG = 'all';

const LANGUAGE_CATALOG = [
  { id: 'blood', label: 'Blood' },
  { id: 'c', label: 'C' },
  { id: 'csharp', label: 'C#' },
  { id: 'cpp', label: 'C++' },
  { id: 'fortran', label: 'Fortran' },
  { id: 'go', label: 'Go' },
  { id: 'java', label: 'Java' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'mojo', label: 'Mojo' },
  { id: 'php', label: 'PHP' },
  { id: 'python', label: 'Python' },
  { id: 'rattle', label: 'Rattle' },
  { id: 'rust', label: 'Rust' },
  { id: 'swift', label: 'Swift' },
  { id: 'zig', label: 'Zig' },
];

const DEFAULT_SELECTED_METRICS = [
  'avg_ops_per_sec',
  'total_spread_ns',
  'ser_spread_ns',
  'deser_spread_ns',
  'median_size_bytes',
  'mean_fidelity',
  'mean_memory_peak_bytes',
  'runs',
];

/** Metric presets for Compare catalog. */
const METRIC_PRESETS = {
  defaults: DEFAULT_SELECTED_METRICS,
  latency: [
    'total_spread_ns',
    'ser_spread_ns',
    'deser_spread_ns',
    'total_ci_low_ns',
    'total_ci_high_ns',
    'total_cv',
  ],
  size: ['median_size_bytes', 'mean_memory_peak_bytes', 'mean_fidelity', 'runs'],
};

/** Open metric accordion groups (name -> bool). */
const metricAccordionOpen = {};

const expandedParents = new Set();

let state = {
  currentLanguage: 'csharp',
  currentDataSet: 'suite',
  currentTestData: '',
  currentStandard: 'all',
  currentMode: '',
  displayMetric: 'ops', // charts / ranking toolbar
  /** Detailed Analytics only: 'ops' | 'time' (independent of displayMetric). */
  rosterMetric: 'ops',
  rankSort: 'speed', // 'speed' | 'size' for ranking chart
  searchQuery: '',
  sortKey: 'serializer',
  sortDirection: 'asc',
  allGroups: [],
  /** @type {Record<string, object[]>} policy id → lazily expanded group list for current language */
  groupsByPolicy: {},
  /** @type {string[]} available policy ids for current language */
  policyIds: [],
  /** @type {((pid: string) => object[]) | null} */
  policyLoader: null,
  /** @type {Record<string, object>} policy catalog from export or fallback */
  filterPolicies: { ...FILTER_POLICY_FALLBACK },
  filterPolicy: DEFAULT_FILTER_POLICY,
  defaultFilterPolicy: DEFAULT_FILTER_POLICY,
  filteredGroups: [],
  /** Registered suite serializers with no row in the published run. Not charted. */
  unmeasuredGroups: [],
  paretoSerializerNames: [],
  /** @type {Map<string, object>} O(1) lookup for current filtered/unmeasured groups */
  groupByKey: new Map(),
  serializerNames: [],
  detailSerializers: [],
  availableMetrics: [],
  selectedMetrics: [...DEFAULT_SELECTED_METRICS],
  compareBaseline: '',
  compareScope: 'same', // legacy 'same' | 'cross', read for migration only
  /** @type {{ lang: string, serializer: string }[]} */
  comparePicks: [],
  /** "lang|serializer" of the starred chip. Empty when nothing is selected. */
  comparePickBaseline: '',
  /** True once a saved list, a migrated list, or a seed owns comparePicks. */
  comparePicksSet: false,
  /** True after the one-time migration from legacy fields and the URL. */
  comparePicksReady: false,
  /** null until a saved comparePicks array is found, including an empty one. */
  savedComparePicks: null,
  savedComparePickBaseline: '',
  /** null until the URL has at least one ser param. */
  urlSers: null,
  urlScope: '',
  urlBaseline: '',
  urlCbase: '',
  /** Compare charts: which rows to draw, and which Write and Read series are on. */
  compareShow: 'top 10',
  compareWriteOn: true,
  compareReadOn: true,

  crossLangGroupsByLang: {},
  xlTestData: '',
  xlMode: '',
  xlSelected: [],
  xlSelectionMode: 'pareto',
  xlBaselineKey: '', // "lang|serializer"

  currentRunId: '',
  currentRunConfigs: {},
  currentRunErrors: '',
  currentRunCsv: '',
  historicalRuns: {},
  logsAvailable: null, // null unknown, true/false after probe
  chartLogScale: false,
  crossLangLoaded: false,
};

let languageLoadToken = 0;
let languageStatsPromise = null;
/** @type {Map<string, { meta: object | null, statsObj: object, normalized: object }>} */
const langDataCache = new Map();
let suiteInitialized = false;
let suiteInitPromise = null;
let typeExamplesPromise = null;
let historyLoaded = false;
let historyPromise = null;
let overviewDirty = false;
let compareDirty = false;

function languageLabel(langId) {
  if (langId === ALL_LANG) return 'ALL';
  return LANGUAGE_CATALOG.find((l) => l.id === langId)?.label || langId;
}

function isAllLanguages() {
  return state.currentLanguage === ALL_LANG;
}

function knownLanguage(langId) {
  return langId === ALL_LANG || LANGUAGE_CATALOG.some((lang) => lang.id === langId);
}

function catalogLanguageIds() {
  return LANGUAGE_CATALOG.map((lang) => lang.id);
}

/** Language implements this standard (labels, plus any loaded rows). ALL always matches. */
function languageImplementsStandard(lang, standard) {
  if (!standard || standard === 'all' || !lang || lang === ALL_LANG) return true;
  const langs = languagesForStandard({
    standard,
    labels: dimensionLabels,
    catalog: catalogLanguageIds(),
    groups: state.allGroups,
  });
  return langs.includes(lang);
}

function renderLanguageTabs() {
  const host = document.getElementById('lang-tabs');
  if (!host) return;
  const ids = [...catalogLanguageIds(), ALL_LANG];
  if (!knownLanguage(state.currentLanguage)) state.currentLanguage = ids[0] || ALL_LANG;
  host.innerHTML = ids
    .map((id) => {
      const active = id === state.currentLanguage ? ' active' : '';
      const all = id === ALL_LANG ? ' lang-tab-all' : '';
      const selected = id === state.currentLanguage ? 'true' : 'false';
      return `<button type="button" class="tab-btn${all}${active}" role="tab" aria-selected="${selected}" data-lang="${id}">${languageLabel(id)}</button>`;
    })
    .join('');
  host.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-lang') || '';
      if (next) setLanguage(next);
    });
  });
}

function syncLanguageSelects() {
  renderLanguageTabs();
}

function syncDatasetSelect(sets) {
  const sel = document.getElementById('dataset-select');
  if (!sel) return;
  const available = Array.isArray(sets) && sets.length ? sets : [state.currentDataSet || 'suite'];
  sel.innerHTML = '';
  for (const id of available) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = dataSetLabel(id);
    sel.appendChild(opt);
  }
  if (!available.includes(state.currentDataSet)) state.currentDataSet = available[0];
  sel.value = state.currentDataSet;
  sel.disabled = available.length <= 1;
}

async function setLanguage(lang) {
  if (!knownLanguage(lang) || lang === state.currentLanguage) return;
  state.currentLanguage = lang;
  renderLanguageTabs();
  saveSettings();
  await loadLanguageData(lang);
}

function syncFixtureModeSelects() {
  const el = document.getElementById('data-select');
  if (el && [...el.options].some((o) => o.value === state.currentTestData)) {
    el.value = state.currentTestData;
  }
}

function ensureSuiteInitialized() {
  if (suiteInitialized) return Promise.resolve();
  if (!suiteInitPromise) {
    suiteInitPromise = (async () => {
      await Promise.all([loadSerializerSources(), loadLanguageData(state.currentLanguage)]);
      suiteInitialized = true;
      syncUrlFromState();
    })().catch((err) => {
      suiteInitPromise = null;
      throw err;
    });
  }
  return suiteInitPromise;
}

function ensureHistoryLoaded() {
  if (historyLoaded) return Promise.resolve();
  if (!historyPromise) {
    historyPromise = (async () => {
      await loadHistoryList();
      await probeLogsAvailability();
      historyLoaded = true;
      updateHistoryUIForLanguage();
    })().catch(() => {
      historyPromise = null;
    });
  }
  return historyPromise;
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  onThemeChange(() => {
    if (dashViewName === 'overview' && state.filteredGroups.length) {
      updateCharts(state.filteredGroups, state.paretoSerializerNames, state.displayMetric);
    } else if (state.filteredGroups.length) {
      overviewDirty = true;
    }
    if (dashViewName === 'compare' && state.filteredGroups.length) {
      renderCompareFigures();
    } else if (state.filteredGroups.length) {
      compareDirty = true;
    }
  });
  renderLanguageTabs();
  applySavedSettings(loadSettings());
  applyUrlParams();
  setupEventListeners();
  setupOrientationBanner();
  initCharts();
  applyUiFromState();
  applyDashView();
  if (dashViewName === 'overview' || dashViewName === 'compare') {
    await ensureSuiteInitialized();
  }
});

/** Dismissible first-visit tip (visible by default; hidden after Got it). */
function setupOrientationBanner() {
  const banner = document.getElementById('orientation-banner');
  const btn = document.getElementById('orientation-dismiss');
  if (!banner) return;
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(ORIENTATION_KEY) === '1';
  } catch (_) {
    /* private mode */
  }
  if (dismissed) banner.hidden = true;
  btn?.addEventListener('click', () => {
    banner.hidden = true;
    try {
      localStorage.setItem(ORIENTATION_KEY, '1');
    } catch (_) {
      /* ignore */
    }
  });
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      // migrate v1
      const v1 = localStorage.getItem('serializer-dashboard-settings-v1');
      if (v1) return JSON.parse(v1);
      return null;
    }
    return JSON.parse(raw);
  } catch (e) {
    console.warn('Could not read saved dashboard settings:', e);
    return null;
  }
}

function saveSettings() {
  const payload = {
    currentLanguage: state.currentLanguage,
    currentDataSet: state.currentDataSet,
    currentTestData: state.currentTestData,
    currentStandard: state.currentStandard,
    currentMode: state.currentMode,
    displayMetric: state.displayMetric,
    rosterMetric: state.rosterMetric,
    rankSort: state.rankSort,
    searchQuery: state.searchQuery,
    sortKey: state.sortKey,
    sortDirection: state.sortDirection,
    selectedMetrics: state.selectedMetrics,
    compareBaseline: state.compareBaseline,
    chartLogScale: state.chartLogScale,
    filterPolicy: state.filterPolicy,
  };
  if (state.comparePicksReady && state.comparePicksSet) {
    payload.comparePicks = state.comparePicks;
    payload.comparePickBaseline = state.comparePickBaseline;
  } else {
    payload.detailSerializers = state.detailSerializers;
    payload.compareScope = state.compareScope;
    payload.xlTestData = state.xlTestData;
    payload.xlMode = state.xlMode;
    payload.xlSelected = state.xlSelected;
    payload.xlSelectionMode = state.xlSelectionMode;
    payload.xlBaselineKey = state.xlBaselineKey;
  }
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('Could not persist dashboard settings:', e);
  }
  syncUrlFromState();
}

function applySavedSettings(saved) {
  if (!saved || typeof saved !== 'object') return;
  if (typeof saved.currentLanguage === 'string' && knownLanguage(saved.currentLanguage)) {
    state.currentLanguage = saved.currentLanguage;
  }
  if (typeof saved.currentDataSet === 'string' && DATA_SET_ORDER.includes(saved.currentDataSet)) {
    state.currentDataSet = saved.currentDataSet;
  }
  if (typeof saved.currentTestData === 'string') state.currentTestData = saved.currentTestData;
  if (!saved.currentDataSet && state.currentTestData) {
    state.currentDataSet = dataSetForFixture(state.currentTestData);
  }
  if (typeof saved.currentStandard === 'string' && saved.currentStandard) {
    state.currentStandard = saved.currentStandard;
  }
  if (typeof saved.currentMode === 'string') {
    state.currentMode = normalizeMode(saved.currentMode) || saved.currentMode;
  }
  if (saved.displayMetric === 'ops' || saved.displayMetric === 'time') {
    state.displayMetric = saved.displayMetric;
  }
  if (saved.rosterMetric === 'ops' || saved.rosterMetric === 'time') {
    state.rosterMetric = saved.rosterMetric;
  }
  if (saved.rankSort === 'speed' || saved.rankSort === 'size') {
    state.rankSort = saved.rankSort;
    setRankSort(state.rankSort);
  }
  if (typeof saved.searchQuery === 'string') state.searchQuery = saved.searchQuery;
  if (typeof saved.sortKey === 'string' && saved.sortKey) state.sortKey = saved.sortKey;
  if (saved.sortDirection === 'asc' || saved.sortDirection === 'desc') {
    state.sortDirection = saved.sortDirection;
  }
  if (Array.isArray(saved.comparePicks)) {
    state.savedComparePicks = saved.comparePicks
      .filter((x) => x && typeof x.lang === 'string' && typeof x.serializer === 'string')
      .map((x) => ({ lang: x.lang, serializer: x.serializer }));
  }
  if (typeof saved.comparePickBaseline === 'string') {
    state.savedComparePickBaseline = saved.comparePickBaseline;
  }
  if (Array.isArray(saved.detailSerializers)) {
    state.detailSerializers = saved.detailSerializers.filter((s) => typeof s === 'string');
  } else if (typeof saved.detailSerializer === 'string' && saved.detailSerializer) {
    state.detailSerializers = [saved.detailSerializer];
  }
  if (Array.isArray(saved.selectedMetrics) && saved.selectedMetrics.length > 0) {
    state.selectedMetrics = saved.selectedMetrics.filter((k) => typeof k === 'string');
  }
  if (typeof saved.compareBaseline === 'string') state.compareBaseline = saved.compareBaseline;
  // migrate old compareA as baseline
  if (!state.compareBaseline && typeof saved.compareA === 'string') {
    state.compareBaseline = saved.compareA;
  }
  if (saved.compareScope === 'same' || saved.compareScope === 'cross') {
    state.compareScope = saved.compareScope;
  }
  if (typeof saved.xlTestData === 'string') state.xlTestData = saved.xlTestData;
  if (typeof saved.xlMode === 'string') state.xlMode = saved.xlMode;
  if (saved.xlSelectionMode === 'pareto' || saved.xlSelectionMode === 'custom') {
    state.xlSelectionMode = saved.xlSelectionMode;
  }
  if (Array.isArray(saved.xlSelected)) {
    state.xlSelected = saved.xlSelected
      .filter((x) => x && typeof x.lang === 'string' && typeof x.serializer === 'string')
      .map((x) => ({ lang: x.lang, serializer: x.serializer }));
  }
  if (typeof saved.xlBaselineKey === 'string') state.xlBaselineKey = saved.xlBaselineKey;
  if (typeof saved.filterPolicy === 'string' && saved.filterPolicy) {
    state.filterPolicy = saved.filterPolicy;
  }
  if (typeof saved.chartLogScale === 'boolean') {
    state.chartLogScale = saved.chartLogScale;
    setChartLogScale(state.chartLogScale);
  }
}

function applyUrlParams() {
  const p = new URLSearchParams(window.location.search);
  if (p.has('lang') && knownLanguage(p.get('lang'))) state.currentLanguage = p.get('lang');
  if (p.has('dataset') && DATA_SET_ORDER.includes(p.get('dataset'))) {
    state.currentDataSet = p.get('dataset');
  }
  if (p.has('data')) state.currentTestData = p.get('data');
  if (!p.has('dataset') && state.currentTestData) {
    state.currentDataSet = dataSetForFixture(state.currentTestData);
  }
  if (p.has('standard')) state.currentStandard = p.get('standard') || 'all';
  if (p.has('mode')) state.currentMode = normalizeMode(p.get('mode')) || p.get('mode');
  if (p.get('metric') === 'ops' || p.get('metric') === 'time') state.displayMetric = p.get('metric');
  if (p.get('scope') === 'cross' || p.get('scope') === 'same') {
    state.urlScope = p.get('scope');
    state.compareScope = p.get('scope');
  }
  if (p.has('baseline')) {
    state.compareBaseline = p.get('baseline');
    state.urlBaseline = p.get('baseline');
  }
  if (p.has('cbase')) state.urlCbase = p.get('cbase') || '';
  if (p.has('log')) state.chartLogScale = p.get('log') === '1';
  if (p.get('rank') === 'size' || p.get('rank') === 'speed') {
    state.rankSort = p.get('rank');
    setRankSort(state.rankSort);
  }
  if (p.has('policy')) state.filterPolicy = p.get('policy');
  const sers = p.getAll('ser').filter(Boolean);
  if (sers.length) state.urlSers = sers;
  setChartLogScale(state.chartLogScale);
}

function syncUrlFromState() {
  try {
    const p = new URLSearchParams();
    p.set('lang', state.currentLanguage);
    if (state.currentDataSet) p.set('dataset', state.currentDataSet);
    if (state.currentTestData) p.set('data', state.currentTestData);
    if (state.currentStandard && state.currentStandard !== 'all') {
      p.set('standard', state.currentStandard);
    }
    const mode = normalizeMode(state.currentMode) || state.currentMode;
    if (mode) p.set('mode', mode);
    p.set('metric', state.displayMetric);
    if (state.compareBaseline) p.set('baseline', state.compareBaseline);
    if (state.chartLogScale) p.set('log', '1');
    if (state.rankSort === 'size') p.set('rank', 'size');
    if (state.filterPolicy && state.filterPolicy !== DEFAULT_FILTER_POLICY) {
      p.set('policy', state.filterPolicy);
    }
    if (state.comparePicksReady && state.comparePicksSet) {
      if (state.comparePickBaseline) p.set('cbase', state.comparePickBaseline);
      for (const pick of state.comparePicks.slice(0, MAX_COMPARE_COLUMNS)) {
        if (pick.lang && pick.serializer) p.append('ser', `${pick.lang}|${pick.serializer}`);
      }
    } else {
      if (state.compareScope === 'cross') p.set('scope', 'cross');
      const sers = (state.detailSerializers || []).filter(Boolean).slice(0, MAX_COMPARE_COLUMNS);
      for (const s of sers) p.append('ser', s);
    }
    const qs = p.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
    window.history.replaceState(null, '', url);
  } catch (_) {
    /* ignore */
  }
}

function applyUiFromState() {
  renderLanguageTabs();

  document.getElementById('btn-ops-sec')?.classList.toggle('active', state.displayMetric === 'ops');
  document.getElementById('btn-time-ns')?.classList.toggle('active', state.displayMetric === 'time');
  document.getElementById('btn-roster-ops')?.classList.toggle('active', state.rosterMetric === 'ops');
  document.getElementById('btn-roster-latency')?.classList.toggle('active', state.rosterMetric === 'time');
  document.getElementById('btn-chart-log')?.classList.toggle('active', state.chartLogScale);
  document.getElementById('btn-rank-sort-speed')?.classList.toggle('active', state.rankSort !== 'size');
  document.getElementById('btn-rank-sort-size')?.classList.toggle('active', state.rankSort === 'size');
  setRankSort(state.rankSort);
  updateRankSortPrimaryLabel();

  const search = document.getElementById('table-search');
  if (search) search.value = state.searchQuery || '';

  updateSortIndicators();
  updateCompareStatusLine();
}

/** Rank-sort primary button: Ops/s vs Latency (not generic "Speed"). */
function updateRankSortPrimaryLabel() {
  const btn = document.getElementById('btn-rank-sort-speed');
  if (!btn) return;
  if (state.displayMetric === 'time') {
    btn.textContent = 'Latency';
    btn.title = 'Sort by latency (lowest first)';
  } else {
    btn.textContent = 'Ops/s';
    btn.title = 'Sort by ops/s (highest first)';
  }
}


function updateSortIndicators() {
  document.querySelectorAll('#analytics-table th').forEach((th) => {
    th.classList.remove('sort-asc', 'sort-desc');
  });
  const sortHeaderMap = {
    serializer: 'th-serializer',
    ops_median: 'th-ops-median',
    ops_std: 'th-ops-std',
    ops_p95: 'th-ops-p95',
    ops_p99: 'th-ops-p99',
    total_median_ns: 'th-lat-median',
    total_std_ns: 'th-lat-std',
    total_p95_ns: 'th-lat-p95',
    total_p99_ns: 'th-lat-p99',
    median_size_bytes: 'th-size',
  };
  const sortTh = document.getElementById(sortHeaderMap[state.sortKey]);
  if (sortTh) {
    sortTh.classList.add(state.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc');
  }
}

function updateCompareStatusLine() {
  const el = document.getElementById('compare-status-line');
  const countEl = document.getElementById('compare-selected-count');
  const metricsEl = document.getElementById('metrics-selected-count');
  const n = visiblePicks(state.comparePicks, state.filteredGroups).length;
  const m = state.selectedMetrics.filter((k) =>
    state.availableMetrics.length ? state.availableMetrics.includes(k) : true
  ).length;
  if (el) {
    const metLabel = m === 1 ? 'metric' : 'metrics';
    const serLabel = n === 1 ? 'serializer' : 'serializers';
    el.textContent = `${n} ${serLabel} · ${m} ${metLabel}`;
  }
  if (countEl) countEl.textContent = String(n);
  if (metricsEl) metricsEl.textContent = String(m);
}

const DASH_VIEW_NAV = {
  overview: 'nav-dash-link',
  compare: 'nav-compare-link',
  experiments: 'nav-experiments-link',
  compliance: 'nav-compliance-link',
};

let dashViewName = '';

/** Show exactly one tab. Overview and Compare share the filter bar. */
function applyDashView() {
  const hash = window.location.hash || '';
  const view = dashboardViewFromHash(hash);
  const runOpen = view === 'overview' && dashboardRunPanelOpen(hash);
  const entered = view !== dashViewName;
  dashViewName = view;
  for (const name of Object.keys(DASH_VIEW_NAV)) {
    document.body.classList.toggle(`dash-view-${name}`, name === view);
  }
  document.body.classList.toggle('dash-run-open', runOpen);
  const navId = DASH_VIEW_NAV[view];
  document.querySelectorAll('.section-nav li').forEach((li) => {
    li.classList.toggle('active', !!li.querySelector(`#${navId}`));
  });
  document.getElementById('run-picker-toggle')?.setAttribute('aria-expanded', runOpen ? 'true' : 'false');
  if (runOpen) {
    ensureHistoryLoaded();
    requestAnimationFrame(() => {
      document.getElementById('history-custom')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  } else if (view === 'overview' && hash === '#detailed-analytics') {
    requestAnimationFrame(() => {
      document.getElementById('detailed-analytics')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  } else if (entered) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  if (view === 'overview' || view === 'compare') {
    if (!suiteInitialized && document.readyState !== 'loading') {
      ensureSuiteInitialized();
    }
  }
  if (view === 'overview') {
    if (overviewDirty && state.allGroups.length) {
      flushOverviewView();
    }
    requestAnimationFrame(() => resizeCharts());
  } else if (view === 'compare') {
    if (compareDirty && state.allGroups.length) {
      flushCompareView();
    }
    requestAnimationFrame(() => resizeCompareFigures());
  }
}

function closeRunPanel() {
  if (!dashboardRunPanelOpen(window.location.hash)) return;
  window.location.hash = '#overview';
}

function setupEventListeners() {
  const compareRoot = document.getElementById('compare');
  compareRoot?.addEventListener('change', (e) => {
    if (e.target?.id !== 'compare-show') return;
    state.compareShow = normalizeShow(e.target.value);
    comparePicksCustom = false;
    ensureComparePicks();
    renderComparePicker();
    renderCompareMatrix();
    renderCompareFigures();
    saveSettings();
  });
  compareRoot?.addEventListener('click', (e) => {
    const id = e.target?.id;
    if (id === 'compare-png-latency' || id === 'compare-png-split') {
      const which = id === 'compare-png-latency' ? 'latency' : 'split';
      const url = compareFigurePng(which);
      if (url) downloadDataUrl(url, `compare-${which}.png`);
      return;
    }
    if (id !== 'compare-toggle-write' && id !== 'compare-toggle-read') return;
    const which = id === 'compare-toggle-write' ? 'write' : 'read';
    const next = toggleSeries(state.compareWriteOn, state.compareReadOn, which);
    if (next.writeOn === state.compareWriteOn && next.readOn === state.compareReadOn) return;
    state.compareWriteOn = next.writeOn;
    state.compareReadOn = next.readOn;
    renderCompareFigures();
  });

  document.getElementById('filter-policy-select')?.addEventListener('change', (e) => {
    setFilterPolicy(e.target.value);
  });

  const runConfigToggle = document.getElementById('run-config-toggle');
  const runConfigPanel = document.getElementById('run-config-panel');
  runConfigToggle?.addEventListener('click', () => {
    const open = runConfigToggle.getAttribute('aria-expanded') === 'true';
    const next = !open;
    runConfigToggle.setAttribute('aria-expanded', next ? 'true' : 'false');
    if (runConfigPanel) runConfigPanel.hidden = !next;
  });

  // Mobile nav
  const navToggle = document.getElementById('nav-toggle');
  const mainNav = document.getElementById('main-nav');
  navToggle?.addEventListener('click', () => {
    const open = mainNav?.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  const onDataChange = (e) => {
    state.currentTestData = e.target.value;
    state.currentDataSet = dataSetForFixture(state.currentTestData);
    syncFixtureModeSelects();
    saveSettings();
    filterAndRefresh();
  };
  document.getElementById('data-select')?.addEventListener('change', onDataChange);

  document.getElementById('dataset-select')?.addEventListener('change', (e) => {
    state.currentDataSet = e.target.value || state.currentDataSet;
    const resolved = resolveStandardDataSet({
      groups: state.allGroups,
      standard: state.currentStandard,
      testData: state.currentTestData,
      dataSet: state.currentDataSet,
    });
    if (!resolved.keepType) {
      state.currentDataSet = resolved.dataSet;
      state.currentTestData = resolved.testData;
      populateFixtureSelect(resolved.keys, { previous: resolved.testData });
      syncDatasetSelect(resolved.sets);
    }
    const modeOptions = modeOptionsForSlice();
    if (!modeOptions.includes(state.currentMode)) state.currentMode = modeOptions[0] || '';
    syncFixtureModeSelects();
    saveSettings();
    filterAndRefresh();
  });

  document.getElementById('standard-select')?.addEventListener('change', async (e) => {
    const next = e.target.value || 'all';
    if (next === NO_SERIALIZERS_SEP_ID) return;
    state.currentStandard = next;
    if (!languageImplementsStandard(state.currentLanguage, state.currentStandard)) {
      state.currentLanguage = ALL_LANG;
      renderLanguageTabs();
      await loadLanguageData(ALL_LANG, { preferPrimaryDataSet: true });
      return;
    }
    renderLanguageTabs();
    applyFilterPolicyToAllGroups({ refreshSelectors: true, preferPrimaryDataSet: true });
    syncFixtureModeSelects();
    saveSettings();
    filterAndRefresh();
  });

  document.getElementById('filter-explain')?.addEventListener('toggle', (e) => {
    if (e.target.open) ensureTypeExamplesLoaded();
  });

  document.getElementById('table-body')?.addEventListener('click', (e) => {
    const btn = e.target.closest?.('button[data-expand-key]');
    if (!btn) return;
    const expandKey = btn.getAttribute('data-expand-key');
    if (!expandKey) return;
    if (expandedParents.has(expandKey)) expandedParents.delete(expandKey);
    else expandedParents.add(expandKey);
    renderTable();
  });

  document.getElementById('btn-ops-sec')?.addEventListener('click', () => setViewMetric('ops'));
  document.getElementById('btn-time-ns')?.addEventListener('click', () => setViewMetric('time'));

  document.getElementById('btn-roster-ops')?.addEventListener('click', () => setRosterMetric('ops'));
  document.getElementById('btn-roster-latency')?.addEventListener('click', () => setRosterMetric('time'));

  document.getElementById('btn-chart-log')?.addEventListener('click', () => {
    state.chartLogScale = !state.chartLogScale;
    setChartLogScale(state.chartLogScale);
    document.getElementById('btn-chart-log')?.classList.toggle('active', state.chartLogScale);
    saveSettings();
    updateCharts(state.filteredGroups, state.paretoSerializerNames, state.displayMetric);
  });

  const setRankingSort = (sort) => {
    state.rankSort = sort === 'size' ? 'size' : 'speed';
    setRankSort(state.rankSort);
    document.getElementById('btn-rank-sort-speed')?.classList.toggle('active', state.rankSort === 'speed');
    document.getElementById('btn-rank-sort-size')?.classList.toggle('active', state.rankSort === 'size');
    updateRankSortPrimaryLabel();
    saveSettings();
    updateCharts(state.filteredGroups, state.paretoSerializerNames, state.displayMetric);
  };
  document.getElementById('btn-rank-sort-speed')?.addEventListener('click', () => setRankingSort('speed'));
  document.getElementById('btn-rank-sort-size')?.addEventListener('click', () => setRankingSort('size'));

  document.getElementById('btn-export-scatter')?.addEventListener('click', () => {
    const url = exportScatterPng();
    if (url) downloadDataUrl(url, `scatter-${state.currentLanguage}.png`);
  });
  document.getElementById('btn-export-bar')?.addEventListener('click', () => {
    const url = exportBarPng();
    if (url) downloadDataUrl(url, `ranking-${state.currentLanguage}.png`);
  });

  let searchTimer = null;
  document.getElementById('table-search')?.addEventListener('input', (e) => {
    const next = e.target.value.toLowerCase().trim();
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchTimer = null;
      state.searchQuery = next;
      saveSettings();
      renderTable();
    }, 100);
  });

  const headers = [
    { id: 'th-serializer', key: 'serializer' },
    { id: 'th-ops-median', key: 'ops_median' },
    { id: 'th-ops-std', key: 'ops_std' },
    { id: 'th-ops-p95', key: 'ops_p95' },
    { id: 'th-ops-p99', key: 'ops_p99' },
    { id: 'th-lat-median', key: 'total_median_ns' },
    { id: 'th-lat-std', key: 'total_std_ns' },
    { id: 'th-lat-p95', key: 'total_p95_ns' },
    { id: 'th-lat-p99', key: 'total_p99_ns' },
    { id: 'th-size', key: 'median_size_bytes' },
  ];
  headers.forEach((h) => {
    const el = document.getElementById(h.id);
    if (el) el.addEventListener('click', () => handleTableSort(h.key));
  });

  document.getElementById('roster-baseline-select')?.addEventListener('change', (e) => {
    state.compareBaseline = e.target.value;
    saveSettings();
    renderTable();
  });
  setupComparePickListeners();

  document.getElementById('metrics-select-all')?.addEventListener('click', () => {
    state.selectedMetrics = [...state.availableMetrics];
    setMetricsPresetActive('custom');
    openMetricsPanel(true);
    saveSettings();
    renderMetricsChecklist();
    renderCompareMatrix();
    updateCompareStatusLine();
  });

  document.getElementById('metrics-select-none')?.addEventListener('click', () => {
    state.selectedMetrics = [];
    setMetricsPresetActive('custom');
    openMetricsPanel(true);
    saveSettings();
    renderMetricsChecklist();
    renderCompareMatrix();
    updateCompareStatusLine();
  });

  document.getElementById('metrics-select-default')?.addEventListener('click', () => {
    applyMetricPreset('defaults');
  });
  document.getElementById('metrics-preset-latency')?.addEventListener('click', () => {
    applyMetricPreset('latency');
  });
  document.getElementById('metrics-preset-size')?.addEventListener('click', () => {
    applyMetricPreset('size');
  });
  document.getElementById('metrics-edit-toggle')?.addEventListener('click', () => {
    const body = document.getElementById('metrics-panel-body');
    const open = body && body.hidden;
    openMetricsPanel(!!open);
    setMetricsPresetActive('custom');
  });

  document.getElementById('btn-copy-roster-md')?.addEventListener('click', () => copyRosterMarkdown());
  document.getElementById('btn-copy-compare-md')?.addEventListener('click', () => copyCompareMarkdown());

  // Section tabs switch views. Experiments and Compliance set their own hashes.
  const closeMobileNav = () => {
    document.getElementById('main-nav')?.classList.remove('open');
    document.getElementById('nav-toggle')?.setAttribute('aria-expanded', 'false');
  };

  document.querySelectorAll('.section-nav a').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href') || '';
      if (!href.startsWith('#')) return;
      closeMobileNav();
      if (href.startsWith('#experiments') || href.startsWith('#compliance')) {
        queueMicrotask(() => applyDashView());
        return;
      }
      e.preventDefault();
      if (window.location.hash !== href) window.location.hash = href;
      else applyDashView();
    });
  });

  document.getElementById('run-picker-toggle')?.addEventListener('click', () => {
    window.location.hash = dashboardRunPanelOpen(window.location.hash) ? '#overview' : '#history-custom';
  });
  document.getElementById('run-picker-close')?.addEventListener('click', () => {
    closeRunPanel();
  });

  document.querySelectorAll('.site-links a').forEach((link) => {
    link.addEventListener('click', () => closeMobileNav());
  });

  // Upload
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  dropZone?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => handleFileUpload(e.target.files[0]));
  ['dragenter', 'dragover'].forEach((ev) => {
    dropZone?.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((ev) => {
    dropZone?.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    });
  });
  dropZone?.addEventListener('drop', (e) => handleFileUpload(e.dataTransfer.files[0]));

  // History
  document.getElementById('history-run-select')?.addEventListener('change', (e) => {
    const disabled = !e.target.value || state.logsAvailable === false;
    ['download-csv-btn', 'download-config-btn', 'download-error-btn', 'load-history-btn'].forEach(
      (id) => {
        const b = document.getElementById(id);
        if (b) b.disabled = disabled;
      }
    );
  });

  document.getElementById('download-csv-btn')?.addEventListener('click', () => {
    const runId = document.getElementById('history-run-select').value;
    if (runId) {
      downloadDataUrl(
        logsUrl(`${state.currentLanguage}/${runId}.csv`),
        `${state.currentLanguage}_${runId}.csv`
      );
    }
  });

  document.getElementById('download-config-btn')?.addEventListener('click', () => {
    const runId = document.getElementById('history-run-select').value;
    if (runId) {
      downloadFileWithFallback(
        logsUrl(`${state.currentLanguage}/${runId}.configs.json`),
        logsUrl(`${state.currentLanguage}/${runId}.environment.json`),
        `${state.currentLanguage}_${runId}.configs.json`
      );
    }
  });

  document.getElementById('download-error-btn')?.addEventListener('click', () => {
    const runId = document.getElementById('history-run-select').value;
    if (runId) {
      downloadFileWithFallback(
        logsUrl(`${state.currentLanguage}/${runId}.errors.csv`),
        null,
        `${state.currentLanguage}_${runId}.errors.csv`
      );
    }
  });

  document.getElementById('load-history-btn')?.addEventListener('click', async () => {
    const runId = document.getElementById('history-run-select').value;
    if (runId) await loadHistoricalRunIntoDashboard(runId);
  });
}

function logsUrl(path) {
  // Relative to dashboard base (Vite base: './')
  return `logs/${path}`;
}

async function probeLogsAvailability() {
  try {
    // Try a lightweight probe against available_runs path sibling
    const runs = state.historicalRuns[state.currentLanguage];
    if (!runs || !runs.length) {
      state.logsAvailable = false;
    } else {
      const probe = await fetch(logsUrl(`${state.currentLanguage}/${runs[0]}.csv`), {
        method: 'HEAD',
      });
      state.logsAvailable = probe.ok;
    }
  } catch {
    state.logsAvailable = false;
  }
  const localNote = document.getElementById('history-local-note');
  const pagesNote = document.getElementById('history-pages-note');
  if (localNote) localNote.hidden = state.logsAvailable === false;
  if (pagesNote) pagesNote.hidden = state.logsAvailable !== false;
  if (state.logsAvailable === false) {
    ['download-csv-btn', 'download-config-btn', 'download-error-btn', 'load-history-btn'].forEach(
      (id) => {
        const b = document.getElementById(id);
        if (b) b.disabled = true;
      }
    );
  }
}

async function loadHistoryList() {
  try {
    const response = await fetch('data/available_runs.json');
    if (!response.ok) throw new Error('Could not fetch available runs index');
    state.historicalRuns = await response.json();
  } catch (e) {
    console.error('History runs not indexable (or offline):', e);
  }
}

function updateHistoryUIForLanguage() {
  const select = document.getElementById('history-run-select');
  if (!select) return;
  select.innerHTML = '<option value="">— Select run ID —</option>';
  const runs = state.historicalRuns[state.currentLanguage] || [];
  runs.forEach((runId) => {
    const opt = document.createElement('option');
    opt.value = runId;
    opt.textContent = runId + (runId === state.currentRunId ? ' (currently active)' : '');
    select.appendChild(opt);
  });
  select.value = '';
  ['download-csv-btn', 'download-config-btn', 'download-error-btn', 'load-history-btn'].forEach(
    (id) => {
      const b = document.getElementById(id);
      if (b) b.disabled = true;
    }
  );
}

/**
 * Stats live in stats_<lang>_latest.json.gz. Older packs may still embed .stats.
 * @param {string} lang
 * @param {object|null} gzStats
 */
async function loadStatsObjectForLanguage(lang, gzStats) {
  const urls = [
    `data/stats_${lang}_latest.json.gz`,
    `data/stats_${lang}_latest.json`,
  ];
  for (const statsUrl of urls) {
    try {
      const obj = await fetchJsonMaybeGzip(statsUrl);
      if (obj && (obj.groups_by_policy || obj.groups)) return obj;
    } catch (e) {
      console.warn(`Could not load ${statsUrl}:`, e);
    }
  }
  return gzStats || { groups: [] };
}

async function loadLanguageData(lang, options = {}) {
  const token = ++languageLoadToken;
  if (lang === ALL_LANG) {
    showNotification('Loading all languages…', 'info');
    try {
      await ensureLanguageStatsLoaded();
      if (token !== languageLoadToken) return;
      installAllLanguageGroups(options);
    } catch (error) {
      console.error(error);
      if (token === languageLoadToken) showNotification('Error loading all-language stats.', 'error');
    }
    return;
  }
  const cached = langDataCache.get(lang);
  if (cached && cached.metaLoaded) {
    const meta = cached.meta || {};
    state.currentRunId = meta.run_id || '';
    state.currentRunConfigs = meta.configs || {};
    state.currentRunErrors = meta.errors || '';
    state.currentRunCsv = meta.csv_data || '';
    installNormalizedStats(cached.normalized, options);
    updateRunMeta();
    updateHistoryUIForLanguage();
    return;
  }
  try {
    const [metaRes, statsRes] = await Promise.allSettled([
      fetchJsonMaybeGzip(`data/${lang}_latest.json.gz`),
      cached?.statsObj ? Promise.resolve(cached.statsObj) : loadStatsObjectForLanguage(lang, null),
    ]);
    if (token !== languageLoadToken) return;

    const payload = metaRes.status === 'fulfilled' && metaRes.value ? metaRes.value : null;
    let statsObj = statsRes.status === 'fulfilled' ? statsRes.value : null;
    if ((!statsObj || (!statsObj.groups?.length && !statsObj.groups_by_policy)) && payload?.stats) {
      statsObj = payload.stats;
    }
    if (!statsObj || (!statsObj.groups?.length && !statsObj.groups_by_policy)) {
      throw new Error(`Could not load stats for ${lang}`);
    }

    const normalized = cached?.normalized || normalizeStatsPayload(statsObj, lang);
    langDataCache.set(lang, { meta: payload, metaLoaded: true, statsObj, normalized });

    state.currentRunId = payload?.run_id || '';
    state.currentRunConfigs = payload?.configs || {};
    state.currentRunErrors = payload?.errors || '';
    state.currentRunCsv = payload?.csv_data || '';

    installNormalizedStats(normalized, options);
    updateRunMeta();
    updateHistoryUIForLanguage();
  } catch (error) {
    console.error(error);
    if (token !== languageLoadToken) return;
    showNotification(`Error loading ${lang} stats. Please run sync script first.`, 'error');
    setKpiEmpty('No data');
  }
}

function formatHostMemory(mem) {
  const bytes = mem?.total_bytes ?? mem?.total ?? null;
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  const gib = bytes / (1024 ** 3);
  if (gib >= 10) return `${Math.round(gib)} GiB RAM`;
  return `${formatSig(gib, 3)} GiB RAM`;
}

function updateRunMeta() {
  const el = document.getElementById('run-meta');
  const text = document.getElementById('run-meta-text');
  if (!el || !text) return;
  const picker = document.getElementById('run-picker-toggle');
  if (isAllLanguages()) {
    if (picker) picker.hidden = true;
    text.textContent = 'All languages · published snapshot for each language';
    el.hidden = false;
    updateRunConfigPanel();
    return;
  }
  if (picker) picker.hidden = false;
  const cfg = state.currentRunConfigs || {};
  const env = cfg.environment || cfg; // packed env sometimes flat
  const cpu = env.cpu || {};
  const mem = env.memory || {};
  const runtimes = env.runtimes || {};
  const dataset = cfg.dataset || {};
  const parts = [];
  // Run id is the provenance key for this payload (not git commit — can disagree with other runs).
  if (state.currentRunId) parts.push(`run ${state.currentRunId}`);
  if (cpu.model) {
    const cores = cpu.logical_cores || cpu.cpu_count;
    parts.push(cores ? `${cpu.model} (${cores} threads)` : cpu.model);
  }
  const ram = formatHostMemory(mem);
  if (ram) parts.push(ram);
  const rtKey =
    state.currentLanguage === 'csharp'
      ? 'dotnet'
      : state.currentLanguage === 'javascript'
        ? 'node'
        : state.currentLanguage === 'cpp'
          ? 'g++'
          : state.currentLanguage === 'c'
            ? 'gcc'
            : state.currentLanguage;
  const rtLabel =
    {
      csharp: '.NET',
      javascript: 'Node',
      python: 'Python',
      rust: 'rustc',
      go: 'Go',
      java: 'Java',
      kotlin: 'Kotlin',
      php: 'PHP',
      c: 'gcc',
      cpp: 'g++',
      swift: 'Swift',
      zig: 'Zig',
    }[state.currentLanguage] || 'runtime';
  if (runtimes[rtKey]) {
    // Strip redundant product name if the version string already starts with it
    let ver = String(runtimes[rtKey]).split('\n')[0].trim();
    ver = ver.replace(/^rustc\s+/i, '').replace(/^go\s+version\s+/i, 'go ');
    parts.push(`${rtLabel} ${ver}`);
  }
  if (dataset.seed != null) parts.push(`seed ${dataset.seed}`);
  if (parts.length) {
    text.textContent = parts.join(' · ');
    el.hidden = false;
  } else {
    el.hidden = true;
  }
  updateRunConfigPanel();
}

const RUNTIME_KEY_BY_LANG = {
  python: 'python',
  csharp: 'dotnet',
  javascript: 'node',
  rust: 'rustc',
  go: 'go',
  c: 'gcc',
  cpp: 'g++',
  java: 'java',
  kotlin: 'java',
  php: 'php',
  swift: 'swift',
  zig: 'zig',
};

function firstLine(value) {
  return String(value ?? '')
    .split('\n')[0]
    .trim();
}

function formatConfigRam(mem) {
  const bytes = mem?.total_bytes ?? mem?.total ?? null;
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
  return `${(bytes / 1024 ** 3).toFixed(1)} GiB`;
}

function formatConfigRuntimes(runtimes, lang) {
  if (!runtimes || typeof runtimes !== 'object') return '';
  const prefer = [];
  const k = RUNTIME_KEY_BY_LANG[(lang || '').toLowerCase()];
  if (k && runtimes[k] != null && runtimes[k] !== '') {
    prefer.push(`${k}=${firstLine(runtimes[k])}`);
  }
  for (const [rk, rv] of Object.entries(runtimes).slice(0, 4)) {
    if (k && rk === k) continue;
    if (rv == null || rv === '') continue;
    prefer.push(`${rk}=${firstLine(rv)}`);
  }
  return prefer.slice(0, 3).join(', ');
}

function appendConfigRow(dl, term, value) {
  if (value == null || value === '') return;
  const dt = document.createElement('dt');
  dt.textContent = term;
  const dd = document.createElement('dd');
  if (value instanceof Node) {
    dd.appendChild(value);
  } else {
    dd.textContent = String(value);
  }
  dl.appendChild(dt);
  dl.appendChild(dd);
}

function buildSerializerNameList(items) {
  const ul = document.createElement('ul');
  ul.className = 'run-config-serializers';
  const list = Array.isArray(items) ? items : [];
  for (const it of list.slice(0, 40)) {
    if (!it || typeof it !== 'object') continue;
    const name = it.name;
    if (name == null || name === '') continue;
    const li = document.createElement('li');
    const ver = it.version || '';
    const display = ver ? `${name} @ ${ver}` : String(name);
    const lang = state.currentLanguage || '';
    li.innerHTML = serializerNameHtml(lang, name, display);
    ul.appendChild(li);
  }
  if (list.length > 40) {
    const more = document.createElement('li');
    more.textContent = `… (${list.length - 40} more)`;
    ul.appendChild(more);
  }
  return ul.childElementCount ? ul : null;
}

function updateRunConfigPanel() {
  const panel = document.getElementById('run-config-panel');
  if (!panel) return;
  while (panel.firstChild) panel.removeChild(panel.firstChild);

  const cfg = state.currentRunConfigs || {};
  const env = cfg.environment && typeof cfg.environment === 'object' ? cfg.environment : cfg;
  const os = env.os || {};
  const cpu = env.cpu || {};
  const mem = env.memory || {};
  const git = env.git || {};
  const dataset = cfg.dataset || {};
  const ser = cfg.serializers || {};
  const run = cfg.run || {};
  const lang = cfg.language || state.currentLanguage || '';

  const dl = document.createElement('dl');
  dl.className = 'run-config-list';

  const runId = state.currentRunId || cfg.benchmark_ts || '';
  appendConfigRow(dl, 'run', runId);
  appendConfigRow(dl, 'language', lang);
  if (os.system) {
    appendConfigRow(dl, 'os', `${os.system} ${os.release || ''}`.trim());
  }
  if (cpu.model) {
    const cores = cpu.logical_cores || cpu.cpu_count;
    appendConfigRow(dl, 'cpu', cores ? `${cpu.model} (${cores} threads)` : cpu.model);
  }
  appendConfigRow(dl, 'ram', formatConfigRam(mem));
  appendConfigRow(dl, 'runtimes', formatConfigRuntimes(env.runtimes, lang));
  if (git.commit) {
    appendConfigRow(dl, 'git', `${git.commit}${git.dirty ? ' dirty' : ''}`);
  }
  if (dataset.seed != null && dataset.seed !== '') {
    appendConfigRow(dl, 'seed', dataset.seed);
  }
  if (dataset.mode) {
    appendConfigRow(dl, 'mode', dataset.mode);
  }
  if (dataset.warmup_repetitions != null) {
    appendConfigRow(dl, 'warmup_reps', dataset.warmup_repetitions);
  }
  const serCount = ser.count != null ? ser.count : Array.isArray(ser.items) ? ser.items.length : null;
  if (serCount != null) {
    appendConfigRow(dl, 'serializers', serCount);
  }
  if (run.metrics_profile) {
    appendConfigRow(dl, 'metrics_profile', run.metrics_profile);
  }

  const fixtures = Array.isArray(dataset.fixtures) ? dataset.fixtures : [];
  const typeNames = fixtures
    .filter((f) => f && typeof f === 'object' && f.name)
    .map((f) => f.name);
  if (typeNames.length) {
    appendConfigRow(dl, 'Data types (config)', typeNames.join(', '));
  }

  const serList = buildSerializerNameList(ser.items);
  if (serList) {
    appendConfigRow(dl, 'Serializers (from CSV)', serList);
  }

  if (env.machine_id) {
    appendConfigRow(dl, 'machine_id', env.machine_id);
  }

  if (dl.childElementCount) {
    panel.appendChild(dl);
  } else {
    const empty = document.createElement('p');
    empty.className = 'run-config-empty';
    empty.textContent = 'No sidecar config found for this run.';
    panel.appendChild(empty);
  }
}

async function loadHistoricalRunIntoDashboard(runId) {
  const csvUrl = logsUrl(`${state.currentLanguage}/${runId}.csv`);
  const configUrl = logsUrl(`${state.currentLanguage}/${runId}.configs.json`);
  const fallbackConfigUrl = logsUrl(`${state.currentLanguage}/${runId}.environment.json`);

  showNotification(`Loading historical run ${runId}…`, 'info');
  try {
    const csvRes = await fetch(csvUrl);
    if (!csvRes.ok) throw new Error(`Could not fetch raw CSV for run ${runId}`);
    const csvText = await csvRes.text();

    let configs = {};
    try {
      let confRes = await fetch(configUrl);
      if (!confRes.ok) confRes = await fetch(fallbackConfigUrl);
      if (confRes.ok) configs = await confRes.json();
    } catch (e) {
      console.warn('Failed to load configs sidecar for history run:', e);
    }

    const records = parseCSV(csvText);
    const groups = aggregateCSVRecords(records);
    if (groups.length === 0) throw new Error('No valid serializer records found in parsed CSV.');

    state.currentRunId = runId;
    state.currentRunConfigs = configs;
    state.currentRunCsv = csvText;
    state.currentRunErrors = '';
    processStatsData({ groups });
    updateRunMeta();
    closeRunPanel();
    showNotification(`Successfully loaded run ${runId}`, 'success');
  } catch (error) {
    console.error(error);
    showNotification(`Failed to load historical run: ${error.message}`, 'error');
  }
}

const GROUP_IDENTITY_KEYS = new Set([
  'serializer',
  'test_data',
  'type_config_hash',
  'data_type_instance_count',
  'mode',
  'language',
  'serializer_version',
  'standard',
  'data_set',
  'StreamMode',
  'variants',
]);

function hydrateMetricAliases(target) {
  if (!target || typeof target !== 'object') return target;
  if (target.ser_mean_ns == null && target.avg_time_ser_ns != null) {
    target.ser_mean_ns = target.avg_time_ser_ns;
  }
  if (target.deser_mean_ns == null && target.avg_time_deser_ns != null) {
    target.deser_mean_ns = target.avg_time_deser_ns;
  }
  if (target.total_mean_ns == null && target.avg_time_total_ns != null) {
    target.total_mean_ns = target.avg_time_total_ns;
  }
  if (target.ser_p50_ns == null && target.ser_median_ns != null) {
    target.ser_p50_ns = target.ser_median_ns;
  }
  if (target.deser_p50_ns == null && target.deser_median_ns != null) {
    target.deser_p50_ns = target.deser_median_ns;
  }
  if (target.total_p50_ns == null && target.total_median_ns != null) {
    target.total_p50_ns = target.total_median_ns;
  }
  return target;
}

/**
 * Prepare schema 2.2 slim groups for lazy per-policy expansion.
 * Each policy is expanded on first demand instead of eagerly expanding all 4 policies.
 */
function prepareSlimVariantGroups(slimGroups, catalog) {
  const prepared = [];
  const policySet = new Set();
  for (const g of slimGroups) {
    const variants = g?.variants;
    if (!variants || typeof variants !== 'object') continue;
    const identity = {};
    for (const [k, v] of Object.entries(g)) {
      if (!GROUP_IDENTITY_KEYS.has(k) || k === 'variants') continue;
      identity[k] = v;
    }
    for (const k of [
      'serializer',
      'test_data',
      'type_config_hash',
      'data_type_instance_count',
      'mode',
      'language',
      'serializer_version',
      'standard',
      'data_set',
    ]) {
      if (k in g) identity[k] = g[k];
    }
    if (g.StreamMode != null) identity.StreamMode = g.StreamMode;
    applyDimensionLabels(identity, dimensionLabels);
    for (const pid of Object.keys(variants)) {
      if (variants[pid] && typeof variants[pid] === 'object') policySet.add(pid);
    }
    prepared.push({ raw: g, identity });
  }

  /** @type {Record<string, object[]>} */
  const cache = {};
  const expandOnePolicy = (pid) => {
    if (cache[pid]) return cache[pid];
    const cat = catalog[pid] || FILTER_POLICY_FALLBACK[pid] || {};
    const rows = [];
    for (const { raw: g, identity } of prepared) {
      const metrics = g.variants[pid];
      if (!metrics || typeof metrics !== 'object') continue;
      const filter = { ...(metrics.filter || {}) };
      if (filter.label == null && cat.label) filter.label = cat.label;
      if (filter.description == null && cat.description) filter.description = cat.description;
      if (filter.policy == null) filter.policy = pid;
      if (filter.method == null && cat.outlier_method != null) filter.method = cat.outlier_method;
      if (filter.iqr_k == null && cat.iqr_k != null) filter.iqr_k = cat.iqr_k;
      if (filter.winsorize_percentiles == null && cat.winsorize_percentiles != null) {
        filter.winsorize_percentiles = cat.winsorize_percentiles;
      }
      if (filter.paired == null && cat.paired != null) filter.paired = cat.paired;
      if (filter.exclude_warmup == null && cat.exclude_warmup != null) {
        filter.exclude_warmup = cat.exclude_warmup;
      }
      if (
        filter.min_samples_for_outlier_filter == null &&
        cat.min_samples_for_outlier_filter != null
      ) {
        filter.min_samples_for_outlier_filter = cat.min_samples_for_outlier_filter;
      }
      if (filter.runs_raw == null && metrics.runs_raw != null) filter.runs_raw = metrics.runs_raw;
      if (filter.warmup_skipped == null && metrics.warmup_skipped != null) {
        filter.warmup_skipped = metrics.warmup_skipped;
      }
      if (filter.runs_kept == null && metrics.runs != null) filter.runs_kept = metrics.runs;
      if (filter.outliers_removed == null && metrics.outliers_removed != null) {
        filter.outliers_removed = metrics.outliers_removed;
      }
      if (filter.values_clipped == null && metrics.values_clipped != null) {
        filter.values_clipped = metrics.values_clipped;
      }
      const row = hydrateMetricAliases({
        ...identity,
        ...metrics,
        filter,
        test_data: fixtureKey({ ...identity, ...metrics }),
      });
      applyDimensionLabels(row, dimensionLabels);
      row.io_parent = g.io_parent || '';
      row.optional = (Array.isArray(g.optional) ? g.optional : []).map((child) => {
        const childMetrics = (child.variants && child.variants[pid]) || {};
        return hydrateMetricAliases({
          level: child.level,
          mode: child.mode,
          StreamMode: child.StreamMode,
          serializer: g.serializer,
          language: identity.language,
          test_data: row.test_data,
          io_child: true,
          ...childMetrics,
        });
      });
      rows.push(row);
    }
    cache[pid] = rows;
    return rows;
  };
  return { policyIds: [...policySet], getPolicy: expandOnePolicy };
}

function groupsWithLanguage(list, languageHint, docLanguage) {
  const fallback = languageHint || docLanguage || '';
  if (!fallback) return Array.isArray(list) ? list : [];
  return (Array.isArray(list) ? list : []).map((group) => {
    if (!group || group.language) return group;
    return { ...group, language: fallback };
  });
}

/**
 * Normalize a stats export (schema 2.0 / 2.1 / 2.2) into a lazy policy provider.
 * Bytes and stream peers are folded into one parent before the roster and charts.
 */
function normalizeStatsPayload(statsObj, languageHint = '') {
  const raw = statsObj || {};
  const catalog = {
    ...FILTER_POLICY_FALLBACK,
    ...(raw.filter_policies && typeof raw.filter_policies === 'object'
      ? raw.filter_policies
      : {}),
  };
  const defaultPolicy =
    typeof raw.default_filter_policy === 'string' && raw.default_filter_policy
      ? raw.default_filter_policy
      : DEFAULT_FILTER_POLICY;

  const foldList = (list) => foldIoGroups(groupsWithLanguage(list, languageHint, raw.language));

  const mapGroups = (list) =>
    foldList(list).map((g) => ({
      ...g,
      language: g.language || languageHint || raw.language || '',
      test_data: fixtureKey(g),
    }));

  // Schema 2.2: identity once + variants (lazy per-policy expansion)
  const rawGroups = Array.isArray(raw.groups) ? raw.groups : [];
  const isSlimVariants =
    rawGroups.length > 0 &&
    rawGroups.some((g) => g && typeof g === 'object' && g.variants && typeof g.variants === 'object');

  if (isSlimVariants) {
    const { policyIds, getPolicy } = prepareSlimVariantGroups(foldList(rawGroups), catalog);
    return { policyIds, getPolicy, defaultPolicy, catalog };
  }

  /** @type {Record<string, object[]>} */
  const groupsByPolicy = {};
  if (raw.groups_by_policy && typeof raw.groups_by_policy === 'object') {
    for (const [pid, list] of Object.entries(raw.groups_by_policy)) {
      groupsByPolicy[pid] = mapGroups(list);
    }
  }
  if (!Object.keys(groupsByPolicy).length && rawGroups.length) {
    groupsByPolicy[defaultPolicy] = mapGroups(rawGroups);
  } else if (rawGroups.length && !groupsByPolicy[defaultPolicy]?.length) {
    groupsByPolicy[defaultPolicy] = mapGroups(rawGroups);
  }
  return {
    policyIds: Object.keys(groupsByPolicy),
    getPolicy: (pid) => groupsByPolicy[pid] || [],
    defaultPolicy,
    catalog,
  };
}

function getOrLoadPolicyGroups(pid) {
  if (state.groupsByPolicy[pid]) return state.groupsByPolicy[pid];
  if (typeof state.policyLoader === 'function') {
    const rows = state.policyLoader(pid) || [];
    state.groupsByPolicy[pid] = rows;
    return rows;
  }
  return [];
}

function installNormalizedStats(normalized, options = {}) {
  const { policyIds, getPolicy, defaultPolicy, catalog } = normalized;
  state.groupsByPolicy = {};
  state.policyIds = policyIds;
  state.policyLoader = getPolicy;
  state.defaultFilterPolicy = defaultPolicy;
  state.filterPolicies = catalog;

  if (!policyIds.includes(state.filterPolicy)) {
    state.filterPolicy = policyIds.includes(defaultPolicy)
      ? defaultPolicy
      : policyIds[0] || DEFAULT_FILTER_POLICY;
  }

  applyFilterPolicyToAllGroups({
    refreshSelectors: true,
    preferPrimaryDataSet: !!options.preferPrimaryDataSet,
  });
  populateFilterPolicySelect();
  syncLanguageSelects();
  syncFixtureModeSelects();
  discoverMetricKeys(state.allGroups);
  filterAndRefresh();
}

function processStatsData(statsObj, options = {}) {
  const languageHint = state.currentLanguage && state.currentLanguage !== ALL_LANG
    ? state.currentLanguage
    : '';
  installNormalizedStats(normalizeStatsPayload(statsObj, languageHint), options);
}

function installAllLanguageGroups(options = {}) {
  const policySet = new Set();
  for (const lang of LANGUAGE_CATALOG) {
    const norm = langDataCache.get(lang.id)?.normalized;
    for (const pid of norm?.policyIds || []) policySet.add(pid);
  }
  const available = [...policySet];
  const loader = (pid) => {
    const out = [];
    for (const lang of LANGUAGE_CATALOG) {
      const norm = langDataCache.get(lang.id)?.normalized;
      if (!norm) continue;
      for (const group of norm.getPolicy(pid) || []) {
        out.push(group.language ? group : { ...group, language: lang.id });
      }
    }
    return out;
  };
  state.currentRunId = '';
  state.currentRunConfigs = {};
  state.currentRunErrors = '';
  state.currentRunCsv = '';
  installNormalizedStats(
    {
      policyIds: available,
      getPolicy: loader,
      defaultPolicy: state.defaultFilterPolicy || DEFAULT_FILTER_POLICY,
      catalog: state.filterPolicies,
    },
    options,
  );
  updateRunMeta();
  updateHistoryUIForLanguage();
}

/** Bind state.allGroups from the active filter policy. */
function applyFilterPolicyToAllGroups({ refreshSelectors = false, preferPrimaryDataSet = false } = {}) {
  const pid = state.filterPolicy;
  const fallbackPid = state.policyIds.includes(state.defaultFilterPolicy)
    ? state.defaultFilterPolicy
    : state.policyIds[0] || DEFAULT_FILTER_POLICY;
  const groups = getOrLoadPolicyGroups(state.policyIds.includes(pid) ? pid : fallbackPid);
  state.allGroups = groups;

  if (refreshSelectors) {
    populateStandardSelect();
    const resolved = resolveStandardDataSet({
      groups: state.allGroups,
      standard: state.currentStandard,
      testData: state.currentTestData,
      dataSet: state.currentDataSet,
      preferPrimary: preferPrimaryDataSet,
    });
    if (resolved.keepType) {
      state.currentDataSet = dataSetForFixture(state.currentTestData) || state.currentDataSet || 'suite';
      const dataSel = document.getElementById('data-select');
      if (!dataSel || dataSel.options.length === 0) {
        const languageMenu = resolveStandardDataSet({
          groups: state.allGroups,
          standard: 'all',
          testData: state.currentTestData,
          dataSet: state.currentDataSet,
        });
        if (!languageMenu.keepType) {
          state.currentDataSet = languageMenu.dataSet;
          state.currentTestData = languageMenu.testData;
          populateFixtureSelect(languageMenu.keys, { previous: languageMenu.testData });
          syncDatasetSelect(languageMenu.sets);
        }
      } else {
        syncDatasetSelect([state.currentDataSet]);
      }
    } else {
      state.currentDataSet = resolved.dataSet;
      state.currentTestData = resolved.testData;
      populateFixtureSelect(resolved.keys, { previous: resolved.testData });
      syncDatasetSelect(resolved.sets);
    }
    const modeOptions = modeOptionsForSlice();

    const wantMode = normalizeMode(state.currentMode) || state.currentMode;
    if (modeOptions.includes(wantMode)) {
      state.currentMode = wantMode;
    } else {
      state.currentMode = modeOptions[0] || '';
    }
  }
}

function modeOptionsForSlice() {
  return [
    ...new Set(
      (state.allGroups || [])
        .filter((group) => groupMatchesDataSet(group, state.currentDataSet))
        .map((group) => normalizeMode(group.mode))
        .filter(Boolean),
    ),
  ];
}

function populateFilterPolicySelect() {
  const sel = document.getElementById('filter-policy-select');
  if (!sel) return;
  const available = FILTER_POLICY_ORDER.filter((id) => state.policyIds.includes(id));
  const extras = state.policyIds.filter((id) => !available.includes(id));
  const ids = available.length ? [...available, ...extras] : [...state.policyIds];

  sel.innerHTML = '';
  if (!ids.length) {
    const opt = document.createElement('option');
    opt.value = DEFAULT_FILTER_POLICY;
    opt.textContent = FILTER_POLICY_FALLBACK[DEFAULT_FILTER_POLICY]?.label || DEFAULT_FILTER_POLICY;
    sel.appendChild(opt);
    sel.disabled = true;
    return;
  }
  sel.disabled = ids.length <= 1;
  for (const id of ids) {
    const meta = state.filterPolicies[id] || FILTER_POLICY_FALLBACK[id] || { label: id };
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = meta.label || id;
    sel.appendChild(opt);
  }
  if (ids.includes(state.filterPolicy)) sel.value = state.filterPolicy;
  else {
    state.filterPolicy = ids[0];
    sel.value = ids[0];
  }
}

function setFilterPolicy(policyId) {
  if (!policyId) return;
  if (!state.policyIds.includes(policyId)) {
    showNotification(`Sample policy “${policyId}” not in this export.`, 'error');
    return;
  }
  state.filterPolicy = policyId;
  applyFilterPolicyToAllGroups({ refreshSelectors: false });
  discoverMetricKeys(state.allGroups);
  filterAndRefresh();
}

function syncFilterExplain() {
  const panel = document.getElementById('filter-explain');
  if (!panel) return;
  const any = ['explain-standard', 'explain-dataset', 'explain-datatype', 'filter-policy-meta-text'].some((id) => {
    const el = document.getElementById(id);
    if (!el || el.hidden) return false;
    return (el.textContent || '').trim().length > 0;
  });
  panel.hidden = !any;
}

function updateFilterPolicyMeta() {
  const text = document.getElementById('filter-policy-meta-text');
  if (!text) return;

  const pid = state.filterPolicy;
  const catalog = state.filterPolicies[pid] || FILTER_POLICY_FALLBACK[pid] || {};
  const sample = state.filteredGroups[0] || state.allGroups[0];
  const f = sample?.filter || {};

  const removed = state.filteredGroups.length
    ? state.filteredGroups.reduce((a, g) => a + (Number(g.outliers_removed) || 0), 0)
    : state.allGroups.reduce((a, g) => a + (Number(g.outliers_removed) || 0), 0);
  const clipped = state.filteredGroups.length
    ? state.filteredGroups.reduce((a, g) => a + (Number(g.values_clipped) || 0), 0)
    : state.allGroups.reduce((a, g) => a + (Number(g.values_clipped) || 0), 0);
  const kept = state.filteredGroups.length
    ? state.filteredGroups.reduce((a, g) => a + (Number(g.runs) || 0), 0)
    : null;

  const criteriaBits = [];
  const method = f.method || catalog.outlier_method;
  if (method) criteriaBits.push(`method=${method}`);
  if (f.iqr_k != null || catalog.iqr_k != null) {
    criteriaBits.push(`k=${f.iqr_k ?? catalog.iqr_k}`);
  }
  if (f.winsorize_percentiles || catalog.winsorize_percentiles) {
    const w = f.winsorize_percentiles || catalog.winsorize_percentiles;
    criteriaBits.push(`clip=${Array.isArray(w) ? w.join('–') : w}%`);
  }
  if (f.paired === true || catalog.paired === true) criteriaBits.push('paired ser/deser/total');
  if (f.exclude_warmup !== false && catalog.exclude_warmup !== false) {
    criteriaBits.push('warmup excluded');
  }
  if (f.min_samples_for_outlier_filter != null || catalog.min_samples_for_outlier_filter != null) {
    criteriaBits.push(
      `min_n=${f.min_samples_for_outlier_filter ?? catalog.min_samples_for_outlier_filter}`
    );
  }
  if (f.fence_total_low_ns != null && f.fence_total_high_ns != null && sample) {
    criteriaBits.push(
      `e.g. total fences [${formatTimeCompact(f.fence_total_low_ns)}, ${formatTimeCompact(f.fence_total_high_ns)}] on ${sample.serializer}`
    );
  }

  const statsBits = [];
  if (kept != null) statsBits.push(`${formatIntGrouped(kept)} trials kept (current data type)`);
  if (removed > 0) statsBits.push(`${formatIntGrouped(removed)} reps removed (sum over rows)`);
  if (clipped > 0) statsBits.push(`${formatIntGrouped(clipped)} reps clipped (winsorize, sum)`);

  const desc = catalog.description || f.description || '';
  text.innerHTML =
    `<strong>Samples: ${catalog.label || pid}</strong>` +
    (desc ? ` — ${desc}` : '') +
    (criteriaBits.length
      ? `<br><span class="fp-criteria">Criteria: ${criteriaBits.join(' · ')}</span>`
      : '') +
    (statsBits.length
      ? `<br><span class="fp-criteria">This view: ${statsBits.join(' · ')}</span>`
      : '');
  text.hidden = false;
  syncFilterExplain();
}

function fillExplainLine(id, title, text) {
  const el = document.getElementById(id);
  if (!el) return false;
  const body = String(text || '').trim();
  if (!body) {
    el.hidden = true;
    el.replaceChildren();
    return false;
  }
  el.hidden = false;
  el.replaceChildren();
  const strong = document.createElement('strong');
  strong.textContent = title;
  el.append(strong, ` — ${body}`);
  return true;
}

function applyViewTemplate(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, key) => (
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : ''
  ));
}

/** Explanation of the Data Type menu value, from the catalog plus view sentences. */
function dataTypeExplanation(key) {
  const exp = dimensionLabels?.explanations;
  if (!exp) return '';
  const parsed = parseFixtureSelection(key);
  const types = exp.data_types || {};
  const views = exp.views || {};
  if (parsed.kind === 'all_all') return views.all_all || '';
  if (parsed.kind === 'all_n') return applyViewTemplate(views.all_n, { n: parsed.n });
  if (parsed.kind === 'batch_compound') {
    const base = types[parsed.base] || '';
    const extra = applyViewTemplate(views.batch_compound, {
      nA: parsed.nA,
      nB: parsed.nB,
    });
    return [base, extra].filter(Boolean).join(' ');
  }
  const baseId = baseTypeId(parsed.key || key);
  const base = types[baseId] || '';
  const nMatch = String(parsed.key || key).match(/@n=(\d+)/i);
  const extra = nMatch ? applyViewTemplate(views.batch, { n: nMatch[1] }) : '';
  return [base, extra].filter(Boolean).join(' ');
}

function updateDimensionExplain() {
  const exp = dimensionLabels?.explanations || {};
  const standardId = state.currentStandard || 'all';
  const standardText = (exp.standards || {})[standardId] || '';
  const dataSetText = (exp.data_sets || {})[state.currentDataSet] || '';
  const dataTypeText = dataTypeExplanation(state.currentTestData);
  const shown = [
    fillExplainLine('explain-standard', `Standard: ${standardMenuLabel(standardId)}`, standardText),
    fillExplainLine('explain-dataset', `Data set: ${dataSetLabel(state.currentDataSet)}`, dataSetText),
    fillExplainLine(
      'explain-datatype',
      `Data type: ${fixtureOptionLabel(state.currentTestData) || state.currentTestData || ''}`,
      dataTypeText,
    ),
  ];
  if (!shown.some(Boolean)) {
    for (const id of ['explain-standard', 'explain-dataset', 'explain-datatype']) {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    }
  }
  updateTypeExample();
  syncFilterExplain();
}

function discoverMetricKeys(groups) {
  const keys = new Set();
  for (const g of groups) {
    for (const k of Object.keys(g)) {
      if (GROUP_META_KEYS.has(k) || k === 'data_type_instance_count') continue;
      if (typeof g[k] === 'object' && g[k] !== null) continue; // skip filter blocks etc.
      keys.add(k);
    }
  }
  state.availableMetrics = normalizeAvailableMetrics([...keys]);
  // Migrate legacy raw latency keys (mean/std/p50/p95/p99) → spread keys; fill defaults if empty
  state.selectedMetrics = migrateSelectedMetrics(state.selectedMetrics, state.availableMetrics);
  if (!state.selectedMetrics.length) {
    state.selectedMetrics = DEFAULT_SELECTED_METRICS.filter((k) =>
      state.availableMetrics.includes(k)
    );
  }
}

/** @type {{ seed?: number, n?: number, types?: Record<string, { note?: string, record?: unknown }> } | null} */
let typeExamples = null;

function ensureTypeExamplesLoaded() {
  if (typeExamples) return Promise.resolve(typeExamples);
  if (!typeExamplesPromise) {
    typeExamplesPromise = fetch('data/type-examples.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          typeExamples = data;
          updateTypeExample();
        }
        return typeExamples;
      })
      .catch((e) => {
        console.warn('Could not load data-type examples:', e);
        typeExamplesPromise = null;
        return null;
      });
  }
  return typeExamplesPromise;
}

function updateTypeExample() {
  const box = document.getElementById('datatype-example');
  const summary = document.getElementById('datatype-example-summary');
  const body = document.getElementById('datatype-example-body');
  if (!box || !summary || !body) return;
  const ids = exampleTypeIds(state.currentTestData).filter(
    (id) => typeExamples?.types?.[id]?.record != null,
  );
  if (!ids.length) {
    box.hidden = true;
    body.replaceChildren();
    return;
  }
  summary.textContent = exampleSummary(ids.length);
  body.innerHTML = renderTypeExampleBody({
    ids,
    examples: typeExamples,
    menuLabel: fixtureOptionLabel(state.currentTestData),
    singleRecord: exampleIsSingleRecord(state.currentTestData),
  });
  box.hidden = false;
}

function populateStandardSelect() {
  const sel = document.getElementById('standard-select');
  if (!sel) return;
  const items = benchmarkStandardMenu({
    groups: state.allGroups,
    labels: dimensionLabels,
    language: isAllLanguages() ? ALL_LANG : state.currentLanguage,
    allStandardIds: scoredFormatIds(),
    labelOf: standardMenuLabel,
  });
  const selectable = items.filter((item) => !item.disabled).map((item) => item.id);
  const prev = state.currentStandard || 'all';
  sel.innerHTML = '';
  for (const item of items) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.id === 'all' ? 'ALL' : item.label;
    opt.disabled = !!item.disabled;
    if (item.id === 'all') opt.classList.add('std-opt-all');
    else if (item.id === 'custom') opt.classList.add('std-opt-nospec');
    else if (item.disabled) opt.classList.add('std-opt-sep');
    sel.appendChild(opt);
  }
  state.currentStandard = selectable.includes(prev) ? prev : 'all';
  sel.value = state.currentStandard;
  sel.classList.toggle('std-select-all', sel.value === 'all');
  sel.classList.toggle('std-select-nospec', sel.value === 'custom');
}

function populateFixtureSelect(options, cfg = {}) {
  const selectId = cfg.selectId || 'data-select';
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const prev = cfg.previous != null ? cfg.previous : sel.value || state.currentTestData;
  sel.innerHTML = '';

  const appendFixtureOptions = (parent, keys) => {
    const natural = keys.filter((o) => parseFixtureSelection(o).kind === 'natural');
    const batchCompound = keys.filter((o) => parseFixtureSelection(o).kind === 'batch_compound');
    const allTypes = keys.filter((o) => parseFixtureSelection(o).kind === 'all_n');
    const allAll = keys.filter((o) => parseFixtureSelection(o).kind === 'all_all');
    const addOpt = (o) => {
      const opt = document.createElement('option');
      opt.value = o;
      opt.textContent = fixtureOptionLabel(o);
      parent.appendChild(opt);
    };
    const addSep = (label) => {
      const sep = document.createElement('option');
      sep.disabled = true;
      sep.textContent = label;
      parent.appendChild(sep);
    };
    natural.forEach(addOpt);
    if (batchCompound.length) {
      addSep('── compounded batch ──');
      batchCompound.forEach(addOpt);
    }
    if (allTypes.length) {
      addSep('── compounded data types ──');
      allTypes.forEach(addOpt);
    }
    if (allAll.length) {
      addSep('── compounded all ──');
      allAll.forEach(addOpt);
    }
  };

  if (cfg.groupByDataSet) {
    const addGroup = (label, keys) => {
      if (!keys.length) return;
      const group = document.createElement('optgroup');
      group.label = label;
      appendFixtureOptions(group, keys);
      sel.appendChild(group);
    };
    addGroup('Suite', options.filter((key) => dataSetForFixture(key) === 'suite'));
    addGroup('Columnar', options.filter((key) => dataSetForFixture(key) === 'columnar'));
    addGroup('Graph', options.filter((key) => dataSetForFixture(key) === 'graph'));
    addGroup('Array', options.filter((key) => dataSetForFixture(key) === 'array'));
    addGroup('Tensor', options.filter((key) => dataSetForFixture(key) === 'tensor'));
  } else {
    appendFixtureOptions(sel, options);
  }

  if ([...sel.options].some((o) => o.value === prev)) {
    sel.value = prev;
  } else if (sel.options.length) {
    const first = [...sel.options].find((o) => !o.disabled && o.value);
    if (first) sel.value = first.value;
  }
}

/**
 * Docs Summary aggregation (reports._scientific_summary_md intent):
 * - Prefer bytes/string mode when present for a serializer (else keep all modes).
 * - Restrict to suite data-type base ids (message, document, …).
 * - One value per field: arithmetic mean across remaining groups;
 *   `runs` is summed; non-numeric: first non-empty (e.g. serializer_version).
 * - `total_median_ns` falls back to `avg_time_total_ns` when missing.
 */

/**
 * Data-type selection kinds:
 * - natural: message@n=1
 * - batch_compound: message@n=1+100 (same type, two batch sizes)
 * - all_n: all@1 / all@100 (all suite types at fixed n)
 * - all_all: all@all (all suite types × all n)
 */
function parseFixtureSelection(key) {
  const s = String(key || '').trim();
  if (!s) return { kind: 'natural', key: s };
  if (s === 'all@all') return { kind: 'all_all', key: s };
  let m = s.match(/^all@n=(\d+)$/i) || s.match(/^all@(\d+)$/i);
  if (m) return { kind: 'all_n', key: s, n: Number(m[1]) };
  m = s.match(/^(.+)@n=(\d+)\+(\d+)$/i);
  if (m) {
    return {
      kind: 'batch_compound',
      key: s,
      base: m[1],
      nA: Number(m[2]),
      nB: Number(m[3]),
    };
  }
  return { kind: 'natural', key: s };
}

/** @deprecated use parseFixtureSelection; kept for call sites that only need batch compound */
function parseCompoundFixture(key) {
  const p = parseFixtureSelection(key);
  if (p.kind === 'batch_compound') return { base: p.base, nA: p.nA, nB: p.nB };
  return null;
}

function isSyntheticFixture(key) {
  const k = parseFixtureSelection(key).kind;
  return k === 'batch_compound' || k === 'all_n' || k === 'all_all';
}

function isCompoundFixture(key) {
  return isSyntheticFixture(key);
}

/**
 * Average numeric fields across a list of groups (same serializer).
 * runs: sum; total_median_ns falls back to avg_time_total_ns.
 */
function averageGroupsForSerializer(serializer, entries, meta) {
  const row = {
    serializer,
    test_data: meta.test_data,
    mode: meta.mode,
    language: entries[0]?.language || state.currentLanguage,
    compounded: !!meta.compounded,
    compound_parts: meta.compound_parts || null,
  };
  let version = '';
  for (const e of entries) {
    if (e.serializer_version) {
      version = String(e.serializer_version).trim();
      break;
    }
  }
  if (version) row.serializer_version = version;
  if (entries[0]?.standard) row.standard = entries[0].standard;
  if (entries[0]?.data_set) row.data_set = entries[0].data_set;

  const streamModes = [
    ...new Set(
      entries
        .map((e) => e.StreamMode)
        .filter((v) => v != null && String(v).trim() !== '')
        .map((v) => String(v))
    ),
  ];
  if (streamModes.length === 1) row.StreamMode = streamModes[0];

  const numericKeys = new Set();
  for (const e of entries) {
    for (const [k, v] of Object.entries(e)) {
      if (GROUP_META_KEYS.has(k) || k === 'data_type_instance_count') continue;
      if (typeof v === 'number' && Number.isFinite(v)) numericKeys.add(k);
    }
  }
  for (const key of numericKeys) {
    const vals = [];
    for (const e of entries) {
      let v = e[key];
      if ((v === null || v === undefined) && key === 'total_median_ns') {
        v = e.avg_time_total_ns;
      }
      if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
    }
    if (!vals.length) continue;
    row[key] =
      key === 'runs' ||
      key === 'runs_raw' ||
      key === 'outliers_removed' ||
      key === 'values_clipped' ||
      key === 'warmup_skipped'
        ? vals.reduce((a, b) => a + b, 0)
        : vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  if (row.avg_time_total_ns == null && row.total_median_ns != null) {
    row.avg_time_total_ns = row.total_median_ns;
  }
  if (row.avg_ops_per_sec == null && row.avg_time_total_ns > 0) {
    row.avg_ops_per_sec = 1e9 / row.avg_time_total_ns;
  }
  return row;
}

/** One bucket per language × serializer so All languages does not average across runtimes. */
function groupRowsByLanguageSerializer(rows) {
  const bySer = new Map();
  for (const g of rows || []) {
    const key = `${g?.language || ''}\0${g?.serializer || ''}`;
    if (!bySer.has(key)) bySer.set(key, []);
    bySer.get(key).push(g);
  }
  return bySer;
}

function compareGroupNames(a, b) {
  const byLang = String(a?.language || '').localeCompare(String(b?.language || ''));
  if (byLang) return byLang;
  return String(a?.serializer || '').localeCompare(String(b?.serializer || ''));
}

/**
 * Build compounded rows: for each serializer, mean of n=A and n=B groups
 * for the same base type + mode.
 */
function buildCompoundedFixtureGroups(allGroups, base, nA, nB, mode) {
  const want = new Set([nA, nB]);
  const matched = (allGroups || []).filter((g) => {
    if (baseTypeId(g.test_data) !== base) return false;
    const n = instanceCount(g);
    return n != null && want.has(n);
  });

  const bySer = groupRowsByLanguageSerializer(matched);

  const test_data = compoundFixtureKey(base, nA, nB);
  const out = [];
  for (const entries of bySer.values()) {
    const serializer = entries[0]?.serializer || '';
    // Prefer serializers that have both batch sizes
    const ns = new Set(entries.map(instanceCount).filter((x) => x != null));
    if (!ns.has(nA) || !ns.has(nB)) continue;
    // One group per n (if duplicates, average those first)
    const perN = new Map();
    for (const e of entries) {
      const n = instanceCount(e);
      if (!perN.has(n)) perN.set(n, []);
      perN.get(n).push(e);
    }
    const parts = [];
    for (const n of [nA, nB]) {
      const list = perN.get(n) || [];
      if (list.length === 1) parts.push(list[0]);
      else if (list.length > 1) {
        parts.push(
          averageGroupsForSerializer(serializer, list, {
            test_data: `${base}@n=${n}`,
            mode,
            compounded: false,
          })
        );
      }
    }
    if (parts.length < 2) continue;
    out.push(
      averageGroupsForSerializer(serializer, parts, {
        test_data,
        mode,
        compounded: true,
        compound_parts: `${base}@n=${nA} + ${base}@n=${nB}`,
      })
    );
  }
  return out.sort(compareGroupNames);
}

/**
 * all@1 / all@100: mean across all suite data types at a fixed instance count.
 * One contribution per base type (if multiple rows, pre-averaged).
 */
function buildAllTypesAtNGroups(allGroups, n, mode) {
  const matched = (allGroups || []).filter((g) => {
    if (!SUITE_TYPE_IDS.includes(baseTypeId(g.test_data))) return false;
    return instanceCount(g) === n;
  });

  const bySer = groupRowsByLanguageSerializer(matched);

  const test_data = `all@${n}`;
  const out = [];
  for (const entries of bySer.values()) {
    const serializer = entries[0]?.serializer || '';
    // One value per base type, then mean across types
    const byBase = new Map();
    for (const e of entries) {
      const base = baseTypeId(e.test_data);
      if (!byBase.has(base)) byBase.set(base, []);
      byBase.get(base).push(e);
    }
    const parts = [];
    const bases = [];
    for (const base of SUITE_TYPE_IDS) {
      const list = byBase.get(base);
      if (!list || !list.length) continue;
      bases.push(`${base}@n=${n}`);
      if (list.length === 1) parts.push(list[0]);
      else {
        parts.push(
          averageGroupsForSerializer(serializer, list, {
            test_data: `${base}@n=${n}`,
            mode,
            compounded: false,
          })
        );
      }
    }
    if (parts.length < 1) continue;
    out.push(
      averageGroupsForSerializer(serializer, parts, {
        test_data,
        mode,
        compounded: true,
        compound_parts: bases.join(' + '),
      })
    );
  }
  return out.sort(compareGroupNames);
}

/**
 * all@all: mean across all suite types and all batch sizes (current mode).
 * Collapse to one row per (base, n) then average those cells.
 */
function buildAllAllGroups(allGroups, mode) {
  const matched = (allGroups || []).filter((g) => {
    if (!SUITE_TYPE_IDS.includes(baseTypeId(g.test_data))) return false;
    return true;
  });

  const bySer = groupRowsByLanguageSerializer(matched);

  const out = [];
  for (const entries of bySer.values()) {
    const serializer = entries[0]?.serializer || '';
    const byCell = new Map(); // base@n -> groups
    for (const e of entries) {
      const n = instanceCount(e);
      const base = baseTypeId(e.test_data);
      if (n == null) continue;
      const cell = `${base}@n=${n}`;
      if (!byCell.has(cell)) byCell.set(cell, []);
      byCell.get(cell).push(e);
    }
    const parts = [];
    const cells = [...byCell.keys()].sort();
    for (const cell of cells) {
      const list = byCell.get(cell);
      if (list.length === 1) parts.push(list[0]);
      else {
        parts.push(
          averageGroupsForSerializer(serializer, list, {
            test_data: cell,
            mode,
            compounded: false,
          })
        );
      }
    }
    if (parts.length < 1) continue;
    out.push(
      averageGroupsForSerializer(serializer, parts, {
        test_data: 'all@all',
        mode,
        compounded: true,
        compound_parts: cells.join(' + '),
      })
    );
  }
  return out.sort(compareGroupNames);
}

function fixtureOptionLabel(key) {
  const p = parseFixtureSelection(key);
  if (p.kind === 'batch_compound') {
    return `${p.base}@n=${p.nA}+${p.nB} (compounded batch)`;
  }
  if (p.kind === 'all_n') {
    return `all@${p.n} (five row data types, n=${p.n})`;
  }
  if (p.kind === 'all_all') {
    return 'all@all (five row data types × all n)';
  }
  return key;
}

function groupsMatchingStandard(groups) {
  return (groups || []).filter((g) => matchesStandard(g, state.currentStandard));
}

/** Standard and data set together. Charts, the roster, and Compare use this slice only. */
function groupsInView(groups) {
  return groupsMatchingStandard(groups).filter((group) => groupMatchesDataSet(group, state.currentDataSet));
}

function resolveFixtureGroups() {
  const sel = parseFixtureSelection(state.currentTestData);
  const mode = state.currentMode;
  const allGroups = groupsInView(state.allGroups);
  if (sel.kind === 'batch_compound') {
    return buildCompoundedFixtureGroups(
      allGroups,
      sel.base,
      sel.nA,
      sel.nB,
      mode
    );
  }
  if (sel.kind === 'all_n') {
    return buildAllTypesAtNGroups(allGroups, sel.n, mode);
  }
  if (sel.kind === 'all_all') {
    return buildAllAllGroups(allGroups, mode);
  }
  return allGroups.filter((g) => g.test_data === state.currentTestData);
}

/**
 * Suite rows for registered serializers that have no public spec and no
 * published measurement. Scored families stay off this list: a compliance
 * adapter with no timing row is not a benchmark gap, and Arrow, Parquet,
 * ORC, and SBE belong to the columnar data set.
 * `measuredNames` is the whole snapshot, so a serializer that ran on another
 * data type is not repeated here as "not measured".
 */
function overviewUnmeasuredGroups() {
  if (isAllLanguages()) return [];
  if (!state.currentTestData || state.currentDataSet !== 'suite') return [];
  const language = state.currentLanguage || '';
  const labelMap = dimensionLabels?.standards?.[language] || {};
  const registrations = registeredEntries(language)
    .filter((row) => !row.formats || row.formats.length === 0)
    .map((row) => ({
      language: row.language,
      serializer: row.serializer,
      standard: labelMap[row.serializer] || 'custom',
    }));
  return missingRegisteredRows({
    language,
    selectedStandard: state.currentStandard,
    measuredNames: state.allGroups.map((g) => g.serializer),
    registrations,
    testData: state.currentTestData,
  });
}

function groupKey(g) {
  if (!g) return '';
  if (g.chart_key) return g.chart_key;
  if (isAllLanguages()) return `${g.language || ''}|${g.serializer || ''}`;
  return g.serializer || '';
}

function stampChartFields(groups) {
  for (const g of groups || []) {
    if (!g) continue;
    g.chart_key = isAllLanguages() ? `${g.language || ''}|${g.serializer || ''}` : (g.serializer || '');
    g.chart_label = isAllLanguages()
      ? `${languageLabel(g.language)} / ${g.serializer || ''}`
      : (g.serializer || '');
  }
}

function rowMatchesQuery(g, query) {
  if (!query) return true;
  const hay = [g?.serializer, g?.language, g?.language ? languageLabel(g.language) : '', g?.chart_label]
    .join(' ')
    .toLowerCase();
  return hay.includes(query);
}

function optionLabelForKey(key) {
  const g = groupForSerializer(key);
  if (!g) return key;
  const peers = (state.filteredGroups || [])
    .filter((row) => !isAllLanguages() || row.language === g.language)
    .map((row) => row.serializer);
  const label = serializerSelectLabel(g.serializer, g.serializer_version || '', peers);
  return isAllLanguages() ? `${languageLabel(g.language)} / ${label}` : label;
}

/** Serializer names that have a measured row in the current Overview filter. */
function namesWithMeasurements() {
  const measured = new Set(state.filteredGroups.map((g) => groupKey(g)));
  return state.serializerNames.filter((name) => measured.has(name));
}

function flushOverviewView() {
  overviewDirty = false;
  updateKPIs();
  populateBaselineSelect();
  renderTable();
  updateCharts(state.filteredGroups, state.paretoSerializerNames, state.displayMetric);
  updateSortIndicators();
}

function flushCompareView() {
  compareDirty = false;
  renderComparePicker();
  renderMetricsChecklist();
  renderCompareMatrix();
  renderCompareFigures();
}

function filterAndRefresh() {
  state.filteredGroups = resolveFixtureGroups();
  state.unmeasuredGroups = overviewUnmeasuredGroups();
  stampChartFields(state.filteredGroups);
  stampChartFields(state.unmeasuredGroups);

  const byKey = new Map();
  for (const g of state.unmeasuredGroups) byKey.set(groupKey(g), g);
  for (const g of state.filteredGroups) byKey.set(groupKey(g), g);
  state.groupByKey = byKey;

  const measuredNames = [
    ...new Set(state.filteredGroups.map((g) => groupKey(g))),
  ];
  state.serializerNames = [
    ...new Set([
      ...measuredNames,
      ...state.unmeasuredGroups.map((g) => groupKey(g)),
    ]),
  ].sort((a, b) => a.localeCompare(b));

  calculateParetoFrontier();

  // Roster baseline stays on a measured row in this view. Compare chips are separate.
  const measuredInView = namesWithMeasurements();
  if (!state.compareBaseline || !measuredInView.includes(state.compareBaseline)) {
    state.compareBaseline =
      state.paretoSerializerNames[0] || measuredInView[0] || '';
  }
  ensureComparePicks();

  updateFilterPolicyMeta();
  updateDimensionExplain();
  updateStreamHonestyChip();
  updateCompareStatusLine();

  if (dashViewName === 'compare') {
    overviewDirty = true;
    flushCompareView();
  } else if (dashViewName === 'overview' || !dashViewName) {
    compareDirty = true;
    flushOverviewView();
  } else {
    overviewDirty = true;
    compareDirty = true;
  }
  saveSettings();
}

function setViewMetric(metric) {
  state.displayMetric = metric === 'time' ? 'time' : 'ops';
  document.getElementById('btn-ops-sec')?.classList.toggle('active', state.displayMetric === 'ops');
  document.getElementById('btn-time-ns')?.classList.toggle('active', state.displayMetric === 'time');
  updateRankSortPrimaryLabel();
  calculateParetoFrontier();
  updateKPIs();
  renderTable();
  saveSettings();
  updateCharts(state.filteredGroups, state.paretoSerializerNames, state.displayMetric);
}

function setRosterMetric(metric) {
  state.rosterMetric = metric === 'time' ? 'time' : 'ops';
  document.getElementById('btn-roster-ops')?.classList.toggle('active', state.rosterMetric === 'ops');
  document.getElementById('btn-roster-latency')?.classList.toggle('active', state.rosterMetric === 'time');
  // Reset sort to primary column of the active view
  const opsKeys = new Set(['ops_median', 'ops_std', 'ops_p95', 'ops_p99']);
  const latKeys = new Set(['total_median_ns', 'total_std_ns', 'total_p95_ns', 'total_p99_ns']);
  if (state.rosterMetric === 'ops' && latKeys.has(state.sortKey)) {
    state.sortKey = 'ops_median';
    state.sortDirection = 'desc';
  } else if (state.rosterMetric === 'time' && opsKeys.has(state.sortKey)) {
    state.sortKey = 'total_median_ns';
    state.sortDirection = 'asc';
  }
  saveSettings();
  renderTable();
}

/**
 * Ops stats derived from trial latencies when direct ops percentiles are absent.
 * (ops ≈ 1e9 / total_ns; percentile of ops inverts latency percentiles.)
 */
function invNsToOps(ns) {
  if (typeof ns !== 'number' || !Number.isFinite(ns) || ns <= 0) return null;
  return 1e9 / ns;
}

/** Attach ops_median / ops_std / ops_p95 / ops_p99 for roster display & sort. */
function withOpsDerivedStats(g) {
  if (!g) return g;
  const medianNs = g.total_median_ns ?? g.total_p50_ns ?? g.avg_time_total_ns;
  const meanNs = g.total_mean_ns ?? g.avg_time_total_ns;
  const stdNs = g.total_std_ns;
  // High throughput percentiles ↔ low latency percentiles
  const p95Ops = invNsToOps(g.total_p5_ns);
  const p99Ops = invNsToOps(g.total_min_ns ?? g.total_p5_ns);
  let opsStd = null;
  if (
    typeof meanNs === 'number' &&
    meanNs > 0 &&
    typeof stdNs === 'number' &&
    Number.isFinite(stdNs)
  ) {
    // Delta method: sd(1e9/T) ≈ 1e9 * sd(T) / E[T]^2
    opsStd = (1e9 * stdNs) / (meanNs * meanNs);
  }
  return {
    ...g,
    ops_median: invNsToOps(medianNs) ?? g.avg_ops_per_sec ?? null,
    ops_std: opsStd,
    ops_p95: p95Ops ?? g.max_ops_per_sec ?? null,
    ops_p99: p99Ops ?? g.max_ops_per_sec ?? null,
  };
}

/** Roster columns for Detailed Analytics (local Ops/s | Latency switch). */
function rosterMetricKeys() {
  if (state.rosterMetric === 'time') {
    return [
      { key: 'total_median_ns', higherIsBetter: false, label: 'Median' },
      { key: 'total_std_ns', higherIsBetter: false, label: 'Std' },
      { key: 'total_p95_ns', higherIsBetter: false, label: 'P95' },
      { key: 'total_p99_ns', higherIsBetter: false, label: 'P99' },
      { key: 'median_size_bytes', higherIsBetter: false, label: 'Median size' },
    ];
  }
  return [
    { key: 'ops_median', higherIsBetter: true, label: 'Median' },
    { key: 'ops_std', higherIsBetter: false, label: 'Std' },
    { key: 'ops_p95', higherIsBetter: true, label: 'P95' },
    { key: 'ops_p99', higherIsBetter: true, label: 'P99' },
    { key: 'median_size_bytes', higherIsBetter: false, label: 'Median size' },
  ];
}

function formatRosterCell(key, value, scales) {
  if (value === null || value === undefined) return '—';
  if (key.startsWith('ops_') || key === 'avg_ops_per_sec') {
    return formatOpsCell(value, scales.ops);
  }
  return formatMetricCell(key, value, scales);
}

/**
 * Detailed Analytics cell policy:
 * - Median (ops/latency) & size → absolute + ×base (vs baseline same column)
 * - Std / P95 / P99 → absolute + ×med (vs that row’s own median)
 */
function formatRosterRelativeCell(row, key, higherIsBetter, scales, baselineGroup, isBaseline) {
  const v = row[key];
  const ownMedian =
    key.startsWith('ops_')
      ? row.ops_median
      : key.startsWith('total_')
        ? row.total_median_ns ?? row.total_p50_ns
        : null;

  // Shape stats: ratio to own median
  const vsOwnMed =
    key === 'ops_std' ||
    key === 'ops_p95' ||
    key === 'ops_p99' ||
    key === 'total_std_ns' ||
    key === 'total_p95_ns' ||
    key === 'total_p99_ns';

  if (vsOwnMed) {
    // ×med is distribution shape (tail/spread vs typical), not better/worse vs baseline.
    // Never green/red these: P95/P99 are almost always > median, so coloring was nonsense.
    if (
      ownMedian == null ||
      typeof ownMedian !== 'number' ||
      !Number.isFinite(ownMedian) ||
      ownMedian === 0
    ) {
      return {
        text: formatRosterCell(key, v, scales),
        className: 'num' + (isBaseline ? ' baseline-col' : ''),
      };
    }
    const rel = formatRelativeCell(v, ownMedian, null, scales, key, 'med');
    return {
      text: rel.text,
      className: 'num rel-neutral' + (isBaseline ? ' baseline-col' : ''),
    };
  }

  // Median & size only: vs baseline (green = better, red = worse)
  if (isBaseline || !baselineGroup) {
    return {
      text: formatRosterCell(key, v, scales),
      className: 'num' + (isBaseline ? ' baseline-col' : ''),
    };
  }
  const baseVal = baselineGroup[key];
  if (baseVal == null || typeof baseVal !== 'number' || !Number.isFinite(baseVal)) {
    return { text: formatRosterCell(key, v, scales), className: 'num' };
  }
  // Equal within ~1%: treat as neutral (avoid noisy green/red on ties)
  const ratio = v / baseVal;
  if (Math.abs(ratio - 1) < 0.01) {
    return {
      text: formatRelativeCell(v, baseVal, null, scales, key, 'base').text,
      className: 'num rel-neutral',
    };
  }
  return formatRelativeCell(v, baseVal, higherIsBetter, scales, key, 'base');
}

/** Populate one Detailed Analytics metric cell (diverging bar for ×base, plain text for ×med). */
function populateRosterMetricCell(td, row, key, higherIsBetter, scales, baselineGroup, isBaseline) {
  const v = row[key];
  const vsOwnMed =
    key === 'ops_std' ||
    key === 'ops_p95' ||
    key === 'ops_p99' ||
    key === 'total_std_ns' ||
    key === 'total_p95_ns' ||
    key === 'total_p99_ns';

  if (vsOwnMed) {
    const cell = formatRosterRelativeCell(row, key, higherIsBetter, scales, baselineGroup, isBaseline);
    td.textContent = cell.text;
    td.className = (td.className + ' ' + cell.className).trim();
    return;
  }

  const valText = formatRosterCell(key, v, scales);
  if (isBaseline) {
    const vis = renderDivergingRatioHtml({
      valueText: valText,
      ratio: 1,
      higherIsBetter,
      isBaseline: true,
      ratioTag: 'base',
    });
    td.innerHTML = vis.html;
    td.title = vis.title;
    td.classList.add('num', 'ratio-visual-cell', 'baseline-col');
    return;
  }

  const baseVal = baselineGroup?.[key];
  if (
    baseVal == null ||
    typeof baseVal !== 'number' ||
    !Number.isFinite(baseVal) ||
    baseVal === 0
  ) {
    td.textContent = valText;
    td.classList.add('num');
    return;
  }

  const vis = renderDivergingRatioHtml({
    valueText: valText,
    ratio: v / baseVal,
    higherIsBetter,
    isBaseline: false,
    ratioTag: 'base',
  });
  td.innerHTML = vis.html;
  td.title = vis.title;
  td.classList.add('num');
  if (vis.isVisual) td.classList.add('ratio-visual-cell');
}

function calculateParetoFrontier() {
  state.paretoSerializerNames = paretoOptimalGroups(
    state.filteredGroups,
    state.displayMetric
  ).map((g) => groupKey(g));
}

// ---------- Cross-language ----------

function normalizeMode(mode) {
  const m = String(mode || '').toLowerCase();
  if (m === 'string' || m === 'bytes' || m === 'byte') return 'bytes';
  if (m === 'stream') return 'stream';
  return m;
}

/** Canonical StreamMode on a group; empty/unknown → "". */
function normalizeStreamMode(value) {
  let s = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]/g, '_');
  if (s === 'text' || s === 'text_writer' || s === 'textonstream') s = 'text_on_stream';
  if (s === 'native' || s === 'text_on_stream' || s === 'adapted') return s;
  return s;
}

function honestyDisplayLabel(streamMode) {
  const sm = normalizeStreamMode(streamMode);
  if (sm === 'native') return 'native';
  if (sm === 'text_on_stream') return 'text';
  if (sm === 'adapted') return 'adapted';
  return '—';
}

/** Count StreamMode on stream I/O rows only (language-level, allGroups). */
function summarizeStreamHonesty(groups) {
  const counts = { native: 0, text_on_stream: 0, adapted: 0, unlabeled: 0 };
  let streamRows = 0;
  for (const g of groups || []) {
    if (normalizeMode(g.mode) !== 'stream') continue;
    streamRows += 1;
    const sm = normalizeStreamMode(g.StreamMode);
    if (sm === 'native') counts.native += 1;
    else if (sm === 'text_on_stream') counts.text_on_stream += 1;
    else if (sm === 'adapted') counts.adapted += 1;
    else counts.unlabeled += 1;
  }
  return { streamRows, counts };
}

function updateStreamHonestyChip() {
  const chip = document.getElementById('stream-honesty-chip');
  if (!chip) return;
  const { streamRows, counts } = summarizeStreamHonesty(groupsInView(state.allGroups));
  if (streamRows <= 0) {
    chip.hidden = true;
    chip.textContent = '';
    chip.removeAttribute('title');
    return;
  }
  const { native, text_on_stream, adapted, unlabeled } = counts;
  const allAdapted = adapted === streamRows && unlabeled === 0;
  const allUnlabeled = unlabeled === streamRows;
  let text;
  if (allUnlabeled) {
    text = 'stream rows unlabeled — treat as adapted';
  } else if (allAdapted) {
    text = 'stream: all adapted — not incremental I/O';
  } else {
    const parts = [];
    if (native) parts.push(`${native} native`);
    if (text_on_stream) parts.push(`${text_on_stream} text`);
    if (adapted) parts.push(`${adapted} adapted`);
    if (unlabeled) parts.push(`${unlabeled} unlabeled`);
    text = `stream: ${parts.join(' · ')}`;
  }
  chip.textContent = text;
  chip.title = text;
  chip.hidden = false;
}

/**
 * Load normalized lazy policy provider for one language (cross-lang / ALL view).
 * Reuses langDataCache entries already fetched by loadLanguageData.
 */
async function fetchNormalizedLanguageStats(langId) {
  const existing = langDataCache.get(langId);
  if (existing?.normalized?.policyIds?.length) return existing.normalized;
  const urls = [
    `data/stats_${langId}_latest.json.gz`,
    `data/stats_${langId}_latest.json`,
    `data/${langId}_latest.json.gz`,
  ];
  for (const url of urls) {
    try {
      const payload = await fetchJsonMaybeGzip(url);
      if (!payload) continue;
      const statsObj =
        payload.groups || payload.groups_by_policy || payload.default_filter_policy
          ? payload
          : payload.stats || payload;
      const normalized = normalizeStatsPayload(statsObj, langId);
      if (!normalized.policyIds.length) continue;
      langDataCache.set(langId, {
        meta: existing?.meta || null,
        metaLoaded: existing?.metaLoaded || false,
        statsObj,
        normalized,
      });
      return normalized;
    } catch (e) {
      console.warn(`Cross-lang load failed for ${langId} via ${url}:`, e);
    }
  }
  return { policyIds: [], getPolicy: () => [], defaultPolicy: DEFAULT_FILTER_POLICY, catalog: null };
}

async function ensureLanguageStatsLoaded() {
  if (state.crossLangLoaded) return;
  if (!languageStatsPromise) {
    languageStatsPromise = (async () => {
      try {
        const entries = await Promise.all(
          LANGUAGE_CATALOG.map(async (lang) => [lang.id, await fetchNormalizedLanguageStats(lang.id)]),
        );
        let catalog = null;
        let defaultPolicy = state.defaultFilterPolicy || DEFAULT_FILTER_POLICY;
        for (const [, normalized] of entries) {
          if (!catalog && normalized.catalog) {
            catalog = normalized.catalog;
            defaultPolicy = normalized.defaultPolicy || defaultPolicy;
          }
        }
        state.defaultFilterPolicy = defaultPolicy;
        if (catalog) state.filterPolicies = { ...FILTER_POLICY_FALLBACK, ...catalog };
        state.crossLangLoaded = true;
      } finally {
        languageStatsPromise = null;
      }
    })();
  }
  await languageStatsPromise;
}

// ---------- KPIs / tables ----------

function setKpiEmpty(msg) {
  document.getElementById('kpi-total').textContent = '0';
  document.getElementById('kpi-fastest').textContent = msg || 'No data for this filter';
  document.getElementById('kpi-fastest-val').textContent = 'Select another data type or mode';
  document.getElementById('kpi-compact').textContent = msg || 'No data for this filter';
  document.getElementById('kpi-compact-val').textContent = 'Select another data type or mode';
  document.getElementById('kpi-pareto').textContent = '—';
}

function setChartEmptyVisible(empty) {
  ['scatter-empty', 'bar-empty'].forEach((id) => {
    const node = document.getElementById(id);
    if (node) node.hidden = !empty;
  });
}

function updateKPIs() {
  const total = state.filteredGroups.length;
  const unpublished = (state.unmeasuredGroups || []).length;
  document.getElementById('kpi-total').textContent = formatIntGrouped(total + unpublished);
  const countDesc = document.querySelector('.kpi-card-count .kpi-desc');
  if (countDesc) {
    const lang = isAllLanguages() ? 'All languages' : languageLabel(state.currentLanguage);
    countDesc.textContent = `${lang} · ${dataSetLabel(state.currentDataSet)} · this data type`;
  }
  setChartEmptyVisible(total === 0);

  if (total === 0) {
    setKpiEmpty(unpublished ? 'No published run for this filter' : 'No data for this filter');
    if (unpublished) {
      document.getElementById('kpi-total').textContent = formatIntGrouped(unpublished);
      const note = document.getElementById('kpi-fastest-val');
      if (note) note.textContent = 'Registered, not measured — no timing row in this snapshot';
    }
    return;
  }

  const latencyKey = (g) =>
    g.total_median_ns != null && Number.isFinite(g.total_median_ns)
      ? g.total_median_ns
      : g.avg_time_total_ns;

  const fastest = [...state.filteredGroups]
    .filter((g) => latencyKey(g) != null && Number.isFinite(latencyKey(g)))
    .sort((a, b) => latencyKey(a) - latencyKey(b))[0];
  if (fastest) {
    document.getElementById('kpi-fastest').textContent = isAllLanguages()
      ? `${languageLabel(fastest.language)} / ${fastest.serializer}`
      : fastest.serializer;
    const lat = latencyKey(fastest);
    const suffix = fastest.compounded ? ` · ${state.currentTestData}` : '';
    document.getElementById('kpi-fastest-val').textContent =
      `${formatTimeCompact(lat)} · ${formatOpsCompact(fastest.avg_ops_per_sec)}${suffix}`;
  }

  const compact = [...state.filteredGroups]
    .filter((g) => g.median_size_bytes != null)
    .sort((a, b) => a.median_size_bytes - b.median_size_bytes)[0];
  if (compact) {
    document.getElementById('kpi-compact').textContent = isAllLanguages()
      ? `${languageLabel(compact.language)} / ${compact.serializer}`
      : compact.serializer;
    const suffix = compact.compounded ? ` · ${state.currentTestData}` : '';
    document.getElementById('kpi-compact-val').textContent =
      `${formatIntGrouped(compact.median_size_bytes)} bytes${suffix}`;
  }

  document.getElementById('kpi-pareto').textContent =
    `${state.paretoSerializerNames.length} / ${total}`;
  const paretoDesc = document.querySelector('#kpi-pareto')?.closest('.kpi-card')?.querySelector('.kpi-desc');
  if (paretoDesc) {
    const pl =
      state.filterPolicies[state.filterPolicy]?.label || state.filterPolicy || 'default';
    const axis = state.displayMetric === 'time' ? 'latency / size' : 'ops/s / size';
    paretoDesc.textContent = `Undominated ${axis} · samples: ${pl}`;
  }
}

function groupForSerializer(name) {
  return state.groupByKey.get(name) || null;
}

function populateBaselineSelect() {
  const sels = [document.getElementById('roster-baseline-select')].filter(Boolean);
  if (!sels.length) return;

  const baselineNames = namesWithMeasurements();
  const paretoSet = new Set(state.paretoSerializerNames);
  if (state.compareBaseline && baselineNames.includes(state.compareBaseline)) {
    // keep
  } else if (baselineNames.length) {
    state.compareBaseline =
      state.paretoSerializerNames[0] || baselineNames[0] || '';
  }

  sels.forEach((sel) => {
    const frag = document.createDocumentFragment();
    baselineNames.forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      const g = groupForSerializer(name);
      const label = optionLabelForKey(name);
      opt.textContent = label + (paretoSet.has(name) ? ' ★' : '');
      const full = g ? serializerLabelFromGroup(g) : name;
      const href = serializerSourceUrl(g?.language || state.currentLanguage, g?.serializer || name);
      opt.title = href ? `${full} · ${href}` : full;
      frag.appendChild(opt);
    });
    sel.replaceChildren(frag);
    if (state.compareBaseline && baselineNames.includes(state.compareBaseline)) {
      sel.value = state.compareBaseline;
    }
  });
}

function metricHigherIsBetter(key) {
  if (
    key.includes('ops') ||
    key.includes('fidelity') ||
    key === 'runs' ||
    key === 'fastest_in_group'
  ) {
    return true;
  }
  if (
    key.includes('time') ||
    key.endsWith('_ns') ||
    key.includes('size') ||
    key.includes('bytes') ||
    key.includes('cv') ||
    key.includes('mad') ||
    key.includes('std') ||
    key.includes('memory')
  ) {
    return false;
  }
  return null;
}

function metricGroupName(key) {
  if (key.includes('ops')) return 'Throughput';
  if (key.startsWith('ser_') || key.includes('time_ser')) return 'Serialize';
  if (key.startsWith('deser_') || key.includes('time_deser')) return 'Deserialize';
  if (key.startsWith('total_') || key.includes('time_total')) return 'Total time';
  if (key.includes('size') || key.includes('bytes') || key.includes('memory')) return 'Size & memory';
  if (key.includes('fidelity') || key.includes('effect')) return 'Quality';
  if (key.includes('run') || key.includes('warmup') || key.includes('outlier')) return 'Samples';
  return 'Other';
}

const METRIC_GROUP_ORDER = [
  'Throughput',
  'Total time',
  'Serialize',
  'Deserialize',
  'Size & memory',
  'Quality',
  'Samples',
  'Other',
];

function groupMetrics(keys) {
  const map = new Map();
  keys.forEach((k) => {
    const g = metricGroupName(k);
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(k);
  });
  return [...map.entries()]
    .sort((a, b) => {
      const ia = METRIC_GROUP_ORDER.indexOf(a[0]);
      const ib = METRIC_GROUP_ORDER.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map(([name, ks]) => ({ name, keys: ks }));
}

function metricLabel(key) {
  if (isSpreadMetric(key)) return spreadLabel(key);
  return key
    .replace(/_ns$/g, '')
    .replace(/_bytes$/g, '')
    .replace(/_per_sec$/g, '')
    .replace(/_/g, ' ');
}

function openMetricsPanel(open) {
  const body = document.getElementById('metrics-panel-body');
  const toggle = document.getElementById('metrics-edit-toggle');
  if (body) body.hidden = !open;
  if (toggle) toggle.textContent = open ? 'Custom ▴' : 'Custom ▾';
}

function setMetricsPresetActive(preset) {
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === preset);
  });
}

function applyMetricPreset(preset) {
  const keys = METRIC_PRESETS[preset] || METRIC_PRESETS.defaults;
  state.selectedMetrics = keys.filter((k) => state.availableMetrics.includes(k));
  if (!state.selectedMetrics.length && preset === 'defaults') {
    state.selectedMetrics = state.availableMetrics.slice(0, 12);
  }
  setMetricsPresetActive(preset);
  // Latency/size presets leave catalog closed; custom opens it
  openMetricsPanel(false);
  saveSettings();
  renderMetricsChecklist();
  renderCompareMatrix();
  updateCompareStatusLine();
}

function renderMetricsChecklist() {
  const container = document.getElementById('metrics-checklist');
  if (!container) return;
  container.innerHTML = '';
  const groups = groupMetrics(state.availableMetrics);
  groups.forEach((group) => {
    const selectedInGroup = group.keys.filter((k) => state.selectedMetrics.includes(k)).length;
    const wrap = document.createElement('div');
    wrap.className = 'metric-accordion-group';
    if (metricAccordionOpen[group.name]) wrap.classList.add('open');

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'metric-accordion-head';
    head.innerHTML =
      `<span><span class="acc-chevron">▸</span>${escapeHtml(group.name)}</span>` +
      `<span class="acc-count">${selectedInGroup}/${group.keys.length}</span>`;
    head.addEventListener('click', () => {
      metricAccordionOpen[group.name] = !metricAccordionOpen[group.name];
      wrap.classList.toggle('open', !!metricAccordionOpen[group.name]);
    });
    wrap.appendChild(head);

    const body = document.createElement('div');
    body.className = 'metric-accordion-body';
    group.keys.forEach((key) => {
      const label = document.createElement('label');
      label.className = 'metrics-check-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = state.selectedMetrics.includes(key);
      cb.addEventListener('change', () => {
        if (cb.checked) {
          if (!state.selectedMetrics.includes(key)) {
            state.selectedMetrics = [...state.selectedMetrics, key];
          }
        } else {
          state.selectedMetrics = state.selectedMetrics.filter((k) => k !== key);
        }
        setMetricsPresetActive('custom');
        saveSettings();
        // refresh counts on heads without full re-render of open state
        renderMetricsChecklist();
        renderCompareMatrix();
        updateCompareStatusLine();
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(` ${metricLabel(key)}`));
      label.title = key;
      body.appendChild(label);
    });
    wrap.appendChild(body);
    container.appendChild(wrap);
  });
  updateCompareStatusLine();
}

function handleTableSort(key) {
  if (state.sortKey === key) {
    state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
  } else {
    state.sortKey = key;
    state.sortDirection = key === 'serializer' ? 'asc' : 'desc';
  }
  updateSortIndicators();
  saveSettings();
  renderTable();
}

function renderTable() {
  const table = document.getElementById('analytics-table');
  const tbody = document.getElementById('table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  const isOps = state.rosterMetric === 'ops';
  const showHonesty = normalizeMode(state.currentMode) === 'stream';
  if (table) {
    table.classList.toggle('view-ops', isOps);
    table.classList.toggle('view-latency', !isOps);
    table.classList.toggle('view-stream', showHonesty);
  }

  // Enrich with derived ops stats for sort + cells.
  // Unmeasured catalog rows stay out of filteredGroups so charts, Pareto, and KPIs ignore them.
  const query = state.searchQuery;
  let rows = [
    ...state.filteredGroups,
    ...(state.unmeasuredGroups || []),
  ]
    .filter((g) => rowMatchesQuery(g, query))
    .map(withOpsDerivedStats);

  rows.sort((a, b) => {
    let valA = a[state.sortKey];
    let valB = b[state.sortKey];
    if (valA === null || valA === undefined) return 1;
    if (valB === null || valB === undefined) return -1;
    if (typeof valA === 'string') {
      return state.sortDirection === 'asc'
        ? valA.localeCompare(valB)
        : valB.localeCompare(valA);
    }
    return state.sortDirection === 'asc' ? valA - valB : valB - valA;
  });

  const metricKeys = rosterMetricKeys();
  // Scales: ops_* use ops scale; total_* use latency scale
  const latVals = [];
  const opsVals = [];
  for (const g of rows) {
    for (const { key } of metricKeys) {
      const v = g[key];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (key.startsWith('ops_')) opsVals.push(v);
      else if (key.endsWith('_ns')) latVals.push(v);
    }
  }
  const scales = {
    latency: latVals.length
      ? chooseLatencyUnit(latVals)
      : { unit: 'µs', divisor: 1e3, header: 'µs' },
    ops: opsVals.length
      ? chooseOpsUnit(opsVals)
      : { unit: 'ops', divisor: 1, header: 'Ops/s' },
  };
  const u = scales.latency.header;
  const oHdr = scales.ops.header;

  // Header labels with units
  const setTh = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setTh('th-ops-median', `Median (${oHdr})`);
  setTh('th-ops-std', `Std (${oHdr})`);
  setTh('th-ops-p95', `P95 (${oHdr})`);
  setTh('th-ops-p99', `P99 (${oHdr})`);
  setTh('th-lat-median', `Median (${u})`);
  setTh('th-lat-std', `Std (${u})`);
  setTh('th-lat-p95', `P95 (${u})`);
  setTh('th-lat-p99', `P99 (${u})`);

  const baselineRaw =
    state.filteredGroups.find((g) => groupKey(g) === state.compareBaseline) || null;
  const baselineGroup = baselineRaw ? withOpsDerivedStats(baselineRaw) : null;

  const help = document.getElementById('detailed-analytics-help');
  if (help) {
    const scope = parseFixtureSelection(state.currentTestData);
    const unpublished = rows.filter((r) => r.unmeasured).length;
    const langNote = isAllLanguages() ? 'all languages' : languageLabel(state.currentLanguage);
    let scopeNote = ` Full roster for ${langNote}, ${dataSetLabel(state.currentDataSet)}, this data type, and standard.`;
    if (unpublished) {
      scopeNote +=
        ' Registered serializers with no published run are marked not measured and left out of the charts.';
    }
    if (scope.kind === 'batch_compound') {
      scopeNote =
        ` <strong>Compounded batch</strong>: mean of <code>${escapeHtml(scope.base)}@n=${scope.nA}</code> and <code>${escapeHtml(scope.base)}@n=${scope.nB}</code>.`;
    } else if (scope.kind === 'all_n') {
      scopeNote = ` <strong>Compounded data types</strong> at <code>n=${scope.n}</code>.`;
    } else if (scope.kind === 'all_all') {
      scopeNote = ` <strong>Compounded all</strong> (<code>all@all</code>).`;
    }
    const speedNote = isOps
      ? ' View: <strong>Ops/s</strong> — Median, Std, P95, P99 + size.'
      : ' View: <strong>Latency</strong> — Median, Std, P95, P99 + size.';
    const ratioNote =
      ' Median &amp; size: <span style="color:var(--color-blue)">◆</span> marks each serializer on a <code>1×</code>-centered bar vs baseline (green better / red worse).' +
      ' Std/P95/P99: <code>×med</code> vs that row’s median.';
    const paretoNote = ' <span style="color:var(--color-blue)">Blue rows</span> = Pareto-optimal.';
    if (baselineGroup) {
      help.innerHTML =
        scopeNote +
        speedNote +
        ratioNote +
        ` Baseline: ${serializerNameHtml(baselineGroup.language || state.currentLanguage, baselineGroup.serializer, serializerLabelFromGroup(baselineGroup), { strong: true })}.` +
        paretoNote;
    } else {
      help.innerHTML = scopeNote + speedNote + ratioNote + paretoNote;
    }
  }

  const colCount = 1 + (showHonesty ? 1 : 0) + metricKeys.length;
  if (rows.length === 0) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="${colCount}" style="text-align:center;color:var(--text-muted);">No serializers match search query</td>`;
    tbody.appendChild(tr);
    updateSortIndicators();
    return;
  }

  const paretoSet = new Set(state.paretoSerializerNames);
  const frag = document.createDocumentFragment();
  rows.forEach((r) => {
    const tr = document.createElement('tr');
    const rk = groupKey(r);
    const isBaseline = baselineGroup && rk === state.compareBaseline;
    const isOptimal = paretoSet.has(rk);
    if (isBaseline) tr.classList.add('roster-baseline-row');
    if (isOptimal) tr.classList.add('roster-pareto-row');

    const tdName = document.createElement('td');
    tdName.className = 'str';
    const displayName = serializerLabelFromGroup(r);
    const lang = r.language || state.currentLanguage || '';
    let nameHtml = serializerNameHtml(lang, r.serializer, displayName, { strong: true });
    if (isAllLanguages() && lang && lang !== ALL_LANG) {
      nameHtml = `${escapeHtml(languageLabel(lang))} · ${nameHtml}`;
    }
    if (r.standard) {
      const nospec = r.standard === 'custom';
      const standardText = nospec ? NO_SPEC_LABEL : r.standard;
      const standardClass = nospec ? 'badge badge-slate badge-nospec' : 'badge badge-slate';
      nameHtml += ` <span class="${standardClass}">${escapeHtml(standardText)}</span>`;
    }
    if (r.unmeasured) {
      nameHtml += ' <span class="badge badge-slate">not measured</span>';
    }
    if (r.io_parent === 'average') {
      nameHtml += ' <span class="badge badge-slate">avg</span>';
    }
    if (isBaseline) {
      nameHtml += ' <span class="badge badge-cyan">Baseline</span>';
    }
    tdName.innerHTML = nameHtml;
    const children = Array.isArray(r.optional) ? r.optional : [];
    const expandKey = `${lang}|${r.serializer}|${r.test_data}`;
    if (children.length) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab-btn chart-tool-btn';
      btn.dataset.expandKey = expandKey;
      btn.textContent = expandedParents.has(expandKey) ? 'Hide' : 'I/O';
      btn.title = 'Show the I/O levels under this average or raw-byte parent';
      tdName.appendChild(document.createTextNode(' '));
      tdName.appendChild(btn);
    }
    tdName.title = r.serializer_version
      ? `${r.serializer} @ ${r.serializer_version}`
      : r.serializer;
    tr.appendChild(tdName);

    const tdHonesty = document.createElement('td');
    tdHonesty.className = 'str roster-col-honesty';
    const honestyLabel = honestyDisplayLabel(r.StreamMode);
    tdHonesty.textContent = honestyLabel;
    if (honestyLabel === 'adapted') {
      tdHonesty.title =
        'Adapted stream: in-memory encode/decode then dump to a stream. Do not treat as incremental I/O.';
    }
    tr.appendChild(tdHonesty);

    metricKeys.forEach(({ key, higherIsBetter }) => {
      const td = document.createElement('td');
      if (key.startsWith('ops_')) td.classList.add('roster-col-ops');
      if (key.startsWith('total_')) td.classList.add('roster-col-latency');

      const v = r[key];
      if (v === null || v === undefined) {
        td.textContent = '—';
        td.classList.add('num', 'sm-missing');
        tr.appendChild(td);
        return;
      }

      populateRosterMetricCell(td, r, key, higherIsBetter, scales, baselineGroup, isBaseline);
      tr.appendChild(td);
    });

    frag.appendChild(tr);
    if (children.length && expandedParents.has(expandKey)) {
      children.forEach((child) => frag.appendChild(renderChildRow(child, metricKeys, scales, baselineGroup)));
    }
  });
  tbody.appendChild(frag);
  updateSortIndicators();
}

function renderChildRow(child, metricKeys, scales, baselineGroup) {
  const tr = document.createElement('tr');
  tr.className = 'roster-child-row';
  const tdName = document.createElement('td');
  tdName.className = 'str';
  const level = child.level || child.mode || 'level';
  const honesty = child.StreamMode ? ` (${child.StreamMode})` : '';
  tdName.textContent = `${level}${honesty}`;
  tr.appendChild(tdName);
  const tdHonesty = document.createElement('td');
  tdHonesty.className = 'str roster-col-honesty';
  tr.appendChild(tdHonesty);
  const enriched = withOpsDerivedStats(child);
  metricKeys.forEach(({ key, higherIsBetter }) => {
    const td = document.createElement('td');
    if (key.startsWith('ops_')) td.classList.add('roster-col-ops');
    if (key.startsWith('total_')) td.classList.add('roster-col-latency');
    const v = enriched[key];
    if (v === null || v === undefined) {
      td.textContent = '—';
      td.classList.add('num', 'sm-missing');
      tr.appendChild(td);
      return;
    }
    populateRosterMetricCell(td, enriched, key, higherIsBetter, scales, baselineGroup, false);
    tr.appendChild(td);
  });
  return tr;
}

function finiteMetric(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Write + read time, the same total the Write + read chart sorts by. */
function writeReadTotalNs(g) {
  const write = finiteMetric(g?.ser_median_ns ?? g?.avg_time_ser_ns);
  const read = finiteMetric(g?.deser_median_ns ?? g?.avg_time_deser_ns);
  let total = finiteMetric(g?.total_median_ns ?? g?.avg_time_total_ns);
  if (total == null && write != null && read != null) total = write + read;
  return total;
}

/** Map a dashboard group onto the experiment chart row shape. */
function compareChartRows(groups) {
  const allLangs = isAllLanguages();
  return (groups || [])
    .map((g) => {
      const write = finiteMetric(g.ser_median_ns ?? g.avg_time_ser_ns);
      const read = finiteMetric(g.deser_median_ns ?? g.avg_time_deser_ns);
      const total = writeReadTotalNs(g);
      const name = g.serializer || '';
      return {
        library: name,
        label: allLangs ? g.chart_label || name : '',
        language: allLangs ? g.language || '' : '',
        version: g.serializer_version || '',
        write_median_ns: write,
        read_median_ns: read,
        total_median_ns: total,
        write_std_ns: finiteMetric(g.ser_std_ns),
        read_std_ns: finiteMetric(g.deser_std_ns),
        write_ci_low_ns: g.ser_ci_low_ns,
        write_ci_high_ns: g.ser_ci_high_ns,
        read_ci_low_ns: g.deser_ci_low_ns,
        read_ci_high_ns: g.deser_ci_high_ns,
        total_std_ns: g.total_std_ns,
        total_ci_low_ns: g.total_ci_low_ns,
        total_ci_high_ns: g.total_ci_high_ns,
        runs: g.runs,
        runs_raw: g.runs_raw,
        size_bytes: g.median_size_bytes,
        in_comparison: true,
      };
    })
    .filter((r) => r.total_median_ns != null || r.write_median_ns != null || r.read_median_ns != null);
}

function renderCompareFigures() {
  const mount = document.getElementById('compare-figures');
  if (!mount) return;
  const rows = compareChartRows(state.filteredGroups);
  const cross = isAllLanguages() || new Set(rows.map((r) => r.language).filter(Boolean)).size > 1;
  mountCompareLatency(mount, rows, {
    show: state.compareShow,
    writeOn: state.compareWriteOn,
    readOn: state.compareReadOn,
    selectId: 'compare-show',
    togglePrefix: 'compare-toggle',
    pngLatency: 'compare-png-latency',
    pngSplit: 'compare-png-split',
    scroll: true,
    crossLang: cross,
    lang: cross ? 'every language' : languageLabel(state.currentLanguage),
  });
  if (document.body.classList.contains('dash-view-compare')) {
    requestAnimationFrame(() => resizeCompareFigures());
  }
}

/** True after Add, remove, or Clear. Language, standard, data, and Show start a fresh set. */
let comparePicksCustom = false;
let compareViewKey = '';

function compareViewKeyNow() {
  return [
    state.currentLanguage,
    state.currentStandard,
    state.currentDataSet,
    state.currentTestData,
    state.currentMode,
    state.filterPolicy,
    state.compareShow,
  ].join('\0');
}

/** Rows on the Write + read chart for the current Show value, fastest first for "top". */
function picksMatchingShow() {
  const ranked = groupsForCompareSeed();
  const shown = rowsForShow(
    ranked.map((row) => ({
      library: row.serializer,
      language: row.language,
      total_median_ns: row.total,
    })),
    state.compareShow,
    'total_median_ns',
  );
  return shown
    .filter((row) => row.language && row.library)
    .slice(0, MAX_COMPARE_COLUMNS)
    .map((row) => ({ lang: row.language, serializer: row.library }));
}

function applyShowToCompareTable() {
  const picks = picksMatchingShow();
  state.comparePicks = picks;
  state.comparePickBaseline = pickKey(picks[0]);
  state.comparePicksSet = true;
  state.comparePicksReady = true;
  comparePicksCustom = false;
}

function ensureComparePicks() {
  const key = compareViewKeyNow();
  if (key !== compareViewKey) {
    compareViewKey = key;
    comparePicksCustom = false;
  }
  if (!comparePicksCustom) {
    applyShowToCompareTable();
    return;
  }
  state.comparePicks = resolvePickLanguages(
    state.comparePicks,
    state.filteredGroups,
    state.currentLanguage,
  );
  const visible = visiblePicks(state.comparePicks, state.filteredGroups);
  if (!visible.length) {
    applyShowToCompareTable();
    return;
  }
  state.comparePicks = visible;
  state.comparePickBaseline = ensureBaseline(visible, state.comparePickBaseline);
  state.comparePicksSet = true;
  state.comparePicksReady = true;
}

/** Fastest write + read first. The same order as the Write + read chart. */
function groupsForCompareSeed() {
  const byKey = new Map();
  for (const g of state.filteredGroups || []) {
    if (!g?.serializer) continue;
    const lang = g.language || (isAllLanguages() ? '' : state.currentLanguage);
    if (!lang) continue;
    const total = writeReadTotalNs(g);
    if (total == null) continue;
    const key = `${lang}|${g.serializer}`;
    const prev = byKey.get(key);
    if (!prev || total < prev.total) byKey.set(key, { language: lang, serializer: g.serializer, total });
  }
  return [...byKey.values()].sort((a, b) => a.total - b.total);
}

function groupForPick(pick) {
  if (!pick?.lang || !pick?.serializer) return null;
  return (
    state.filteredGroups.find((g) => g.language === pick.lang && g.serializer === pick.serializer) ||
    null
  );
}

function effectiveVisibleBaseline() {
  const visible = visiblePicks(state.comparePicks, state.filteredGroups);
  return visible.find((pick) => pickKey(pick) === state.comparePickBaseline) || visible[0] || null;
}

function compareCandidateRows(query) {
  const byLang = new Map();
  for (const g of state.filteredGroups || []) {
    if (!g?.language || !g?.serializer) continue;
    if (!byLang.has(g.language)) byLang.set(g.language, new Map());
    const langMap = byLang.get(g.language);
    if (!langMap.has(g.serializer)) langMap.set(g.serializer, g);
  }
  const selected = new Set(state.comparePicks.map((pick) => pickKey(pick)));
  const q = (query != null
    ? String(query)
    : (document.getElementById('compare-pick-search')?.value || '')
  ).trim().toLowerCase();
  const rows = [];
  for (const [lang, langMap] of byLang) {
    const peers = [...langMap.keys()];
    const langText = languageLabel(lang);
    for (const g of langMap.values()) {
      const label = serializerSelectLabel(g.serializer, g.serializer_version || '', peers);
      const full = serializerLabelFromGroup(g);
      const hay = [lang, langText, g.serializer, g.serializer_version || '', label, full]
        .join(' ')
        .toLowerCase();
      if (q && !hay.includes(q)) continue;
      rows.push({
        lang,
        serializer: g.serializer,
        languageLabel: langText,
        label,
        title: full,
        added: selected.has(`${lang}|${g.serializer}`),
      });
    }
  }
  const order = new Map(LANGUAGE_CATALOG.map((lang, index) => [lang.id, index]));
  rows.sort((a, b) => {
    if (a.added !== b.added) return a.added ? 1 : -1;
    const la = order.has(a.lang) ? order.get(a.lang) : 999;
    const lb = order.has(b.lang) ? order.get(b.lang) : 999;
    if (la !== lb) return la - lb;
    return a.serializer.localeCompare(b.serializer);
  });
  return rows;
}

function comparePickAtCap() {
  return visiblePicks(state.comparePicks, state.filteredGroups).length >= MAX_COMPARE_COLUMNS;
}

function commitComparePicks() {
  state.comparePicksSet = true;
  state.comparePicksReady = true;
  saveSettings();
  renderComparePicker();
  renderCompareMatrix();
}

function scrollCompareColumnIntoView(key) {
  requestAnimationFrame(() => {
    const nodes = document.querySelectorAll('#serializer-metrics-body tr[data-pick-key]');
    const row = [...nodes].find((el) => el.dataset.pickKey === key);
    row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}

function applyCompareToggle(lang, serializer) {
  if (!lang || !serializer) return;
  const result = togglePick(state.comparePicks, { lang, serializer }, MAX_COMPARE_COLUMNS);
  if (result.action === 'cap') {
    showNotification(
      `The table holds ${MAX_COMPARE_COLUMNS} serializers. Remove one to add another.`,
      'error',
    );
    return;
  }
  if (!result.changed) return;
  comparePicksCustom = true;
  const key = `${lang}|${serializer}`;
  state.comparePicks = result.picks;
  if (result.action === 'remove' && state.comparePickBaseline === key) {
    state.comparePickBaseline = pickKey(state.comparePicks[0]);
  }
  if (result.action === 'add' && !state.comparePickBaseline) {
    state.comparePickBaseline = key;
  }
  commitComparePicks();
  if (result.action === 'add') scrollCompareColumnIntoView(key);
}

function addComparePick(lang, serializer) {
  if (!lang || !serializer) return;
  if (state.comparePicks.some((pick) => pick.lang === lang && pick.serializer === serializer)) return;
  applyCompareToggle(lang, serializer);
}

function removeComparePick(pick) {
  applyCompareToggle(pick?.lang, pick?.serializer);
}

function setComparePickBaseline(pick) {
  const key = pickKey(pick);
  if (!key) return;
  const effective = effectiveVisibleBaseline();
  if (effective && pickKey(effective) === key) return;
  state.comparePickBaseline = key;
  commitComparePicks();
}

function clearComparePicks() {
  comparePicksCustom = true;
  state.comparePicks = [];
  state.comparePickBaseline = '';
  commitComparePicks();
}

function renderComparePicker() {
  renderCompareAddSelect();
  renderCompareChips();
  updateComparePickNotes();
  updateCompareStatusLine();
}

function updateComparePickNotes() {
  const disclaimer = document.getElementById('compare-xl-disclaimer');
  const clearBtn = document.getElementById('compare-pick-clear');
  const visible = visiblePicks(state.comparePicks, state.filteredGroups);
  if (clearBtn) clearBtn.hidden = visible.length === 0;
  if (disclaimer) {
    const langs = new Set(visiblePicks(state.comparePicks, state.filteredGroups).map((pick) => pick.lang));
    disclaimer.hidden = langs.size < 2;
  }
}

function renderCompareChips() {
  const host = document.getElementById('compare-pick-chips');
  if (!host) return;
  host.replaceChildren();
  const visible = visiblePicks(state.comparePicks, state.filteredGroups);
  const base = effectiveVisibleBaseline();
  const baseId = base ? pickKey(base) : '';
  for (const pick of visible) {
    const group = groupForPick(pick);
    const full = group ? serializerLabelFromGroup(group) : pick.serializer;
    const colon = String(full).lastIndexOf(':');
    const short = colon > 0 ? String(full).slice(0, colon) : String(full);
    const text = `${languageLabel(pick.lang)} / ${short}`;
    const title = `${languageLabel(pick.lang)} / ${full}`;
    const isBase = pickKey(pick) === baseId;
    const chip = document.createElement('span');
    chip.className = 'xl-chip' + (isBase ? ' chip-baseline' : '');
    chip.title = title;

    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'compare-chip-star';
    star.textContent = isBase ? '★' : '☆';
    star.setAttribute('aria-pressed', isBase ? 'true' : 'false');
    star.setAttribute('aria-label', isBase ? `Baseline: ${text}` : `Use ${text} as baseline`);
    star.addEventListener('click', () => setComparePickBaseline(pick));

    const label = document.createElement('span');
    label.className = 'xl-chip-label';
    label.textContent = text;
    chip.appendChild(star);
    const src = serializerSourceUrl(pick.lang, pick.serializer);
    if (src) {
      const link = document.createElement('a');
      link.className = 'serializer-link';
      link.href = src;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.appendChild(label);
      chip.appendChild(link);
    } else {
      chip.appendChild(label);
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'xl-chip-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove ${text}`);
    remove.addEventListener('click', () => removeComparePick(pick));
    chip.appendChild(remove);
    host.appendChild(chip);
  }
}

function renderCompareAddSelect() {
  const sel = document.getElementById('compare-add-select');
  if (!sel) return;
  const rows = compareCandidateRows('').filter((row) => !row.added);
  const atCap = comparePickAtCap();
  sel.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = atCap
    ? 'Remove one to add another'
    : rows.length
      ? 'Add a serializer…'
      : 'Every serializer in this filter is in the table';
  sel.appendChild(placeholder);
  const langs = new Set(rows.map((row) => row.lang));
  const addOption = (parent, row) => {
    const opt = document.createElement('option');
    opt.value = `${row.lang}|${row.serializer}`;
    opt.textContent = langs.size > 1 ? `${row.languageLabel} / ${row.label}` : row.label;
    parent.appendChild(opt);
  };
  if (langs.size > 1) {
    let current = '';
    let group = null;
    for (const row of rows) {
      if (row.lang !== current) {
        current = row.lang;
        group = document.createElement('optgroup');
        group.label = row.languageLabel;
        sel.appendChild(group);
      }
      addOption(group, row);
    }
  } else {
    rows.forEach((row) => addOption(sel, row));
  }
  sel.disabled = atCap || rows.length === 0;
  sel.value = '';
}

function setupSpreadTooltip() {
  const tbody = document.getElementById('serializer-metrics-body');
  const tip = document.getElementById('spread-tooltip');
  if (!tbody || !tip || tbody.dataset.spreadTipBound) return;
  tbody.dataset.spreadTipBound = '1';

  const positionTip = (x, y) => {
    const pad = 12;
    tip.style.left = `${x + pad}px`;
    tip.style.top = `${y + pad}px`;
    const rect = tip.getBoundingClientRect();
    let left = x + pad;
    let top = y + pad;
    if (left + rect.width > window.innerWidth - 8) left = x - rect.width - pad;
    if (top + rect.height > window.innerHeight - 8) top = y - rect.height - pad;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  };

  const showFor = (cell, x, y) => {
    const raw = cell?.dataset?.spreadTip;
    if (!raw) return;
    let d;
    try {
      d = JSON.parse(raw);
    } catch {
      return;
    }
    const u = escapeHtml(d.unit || 'µs');
    const iqrRow = d.iqr
      ? `<span class="st-k">IQR (p25–p75)</span><span class="st-v">${escapeHtml(d.iqr)} ${u}</span>`
      : '';
    tip.innerHTML =
      `<div class="st-title">${escapeHtml(d.serializer || '')}` +
        (d.phase ? ` <span class="st-phase">· ${escapeHtml(d.phase)}</span>` : '') +
      `</div>` +
      `<div class="st-grid">` +
        `<span class="st-k">p50 (median)</span><span class="st-v st-strong">${escapeHtml(d.p50)} ${u}</span>` +
        `<span class="st-k">mean</span><span class="st-v st-strong">${escapeHtml(d.mean)} ${u} (${escapeHtml(d.pullPct)})</span>` +
        `<span class="st-k">± std</span><span class="st-v">${escapeHtml(d.std)} ${u}</span>` +
        iqrRow +
        `<span class="st-k">p95</span><span class="st-v">${escapeHtml(d.p95)} ${u}</span>` +
        `<span class="st-k">p99</span><span class="st-v">${escapeHtml(d.p99)} ${u} (${escapeHtml(d.p99Ratio)})</span>` +
        `<span class="st-k">min – max</span><span class="st-v">${escapeHtml(d.minmax)} ${u}</span>` +
      `</div>`;
    tip.hidden = false;
    positionTip(x, y);
  };

  const hide = () => {
    tip.hidden = true;
  };

  tbody.addEventListener('mouseover', (e) => {
    const cell = e.target.closest?.('.spread-cell[data-spread-tip]');
    if (!cell) return;
    showFor(cell, e.clientX, e.clientY);
  });
  tbody.addEventListener('mousemove', (e) => {
    if (tip.hidden) return;
    const cell = e.target.closest?.('.spread-cell[data-spread-tip]');
    if (!cell) {
      hide();
      return;
    }
    positionTip(e.clientX, e.clientY);
  });
  tbody.addEventListener('mouseout', (e) => {
    const cell = e.target.closest?.('.spread-cell[data-spread-tip]');
    if (!cell) return;
    if (!cell.contains(e.relatedTarget)) hide();
  });
  tbody.addEventListener('focusin', (e) => {
    const cell = e.target.closest?.('.spread-cell[data-spread-tip]');
    if (!cell) return;
    const rect = cell.getBoundingClientRect();
    showFor(cell, rect.left + rect.width / 2, rect.bottom);
  });
  tbody.addEventListener('focusout', (e) => {
    if (e.target.closest?.('.spread-cell[data-spread-tip]')) hide();
  });
}

function setupComparePickListeners() {
  document.getElementById('compare-add-select')?.addEventListener('change', (e) => {
    const value = e.target.value;
    e.target.value = '';
    const bar = value.indexOf('|');
    if (bar <= 0) return;
    addComparePick(value.slice(0, bar), value.slice(bar + 1));
  });
  document.getElementById('compare-pick-clear')?.addEventListener('click', () => {
    clearComparePicks();
  });
  setupSpreadTooltip();
}

function renderCompareMatrix() {
  const thead = document.getElementById('serializer-metrics-head');
  const tbody = document.getElementById('serializer-metrics-body');
  const legendEl = document.getElementById('compare-spread-legend');
  if (!thead || !tbody) return;
  thead.innerHTML = '';
  tbody.innerHTML = '';

  const basePickKey = pickKey(effectiveVisibleBaseline());
  const rows = orderedVisible(
    state.comparePicks,
    state.filteredGroups,
    state.comparePickBaseline,
  ).map((pick) => {
    const group = groupForPick(pick);
    const serLabel = group ? serializerLabelFromGroup(group) : pick.serializer;
    const key = pickKey(pick);
    return {
      key,
      lang: pick.lang,
      serializer: pick.serializer,
      serLabel,
      label: `${languageLabel(pick.lang)} / ${serLabel}`,
      group,
      isBaseline: key === basePickKey,
    };
  });

  const selectedKeys = state.selectedMetrics.filter((k) => state.availableMetrics.includes(k));
  const orderedKeys = groupMetrics(selectedKeys).flatMap((g) => g.keys);
  const hasSpread = orderedKeys.some((k) => isSpreadMetric(k));

  if (legendEl) {
    if (hasSpread && rows.length > 0) {
      legendEl.innerHTML = spreadLegendHtml();
      legendEl.hidden = false;
    } else {
      legendEl.hidden = true;
      legendEl.innerHTML = '';
    }
  }

  const groupsForScale = rows.map((r) => r.group).filter(Boolean);
  const scalarKeys = orderedKeys.filter((k) => !isSpreadMetric(k));
  const scales = scalesFromGroups(groupsForScale, scalarKeys);
  const spreadLats = spreadLatencyValues(groupsForScale, orderedKeys);
  if (spreadLats.length) {
    const scalarLats = [];
    for (const g of groupsForScale) {
      for (const k of scalarKeys) {
        if (metricKind(k) === 'latency' && typeof g[k] === 'number' && Number.isFinite(g[k])) {
          scalarLats.push(g[k]);
        }
      }
    }
    scales.latency = chooseLatencyUnit([...scalarLats, ...spreadLats]);
  }

  const headerRow = document.createElement('tr');
  const serTh = document.createElement('th');
  serTh.className = 'str cmp-th-ser-col';
  serTh.textContent = 'Serializer';
  headerRow.appendChild(serTh);

  orderedKeys.forEach((key) => {
    const th = document.createElement('th');
    if (isSpreadMetric(key)) {
      th.className = 'cmp-th-spread';
      th.textContent = spreadLabel(key, scales.latency.header);
    } else {
      th.className = 'num cmp-th-metric-col';
      th.textContent = metricHeaderLabel(key, scales);
    }
    th.title = key;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);

  const colCount = Math.max(1, orderedKeys.length + 1);
  if (!rows.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="${colCount}" style="text-align:center;color:var(--text-muted);">Add a serializer to compare.</td>`;
    tbody.appendChild(tr);
    return;
  }

  if (!orderedKeys.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="${colCount}" style="text-align:center;color:var(--text-muted);">Select at least one metric</td>`;
    tbody.appendChild(tr);
    return;
  }

  const multiLang = isAllLanguages() || new Set(rows.map((r) => r.lang)).size > 1;

  rows.forEach((row) => {
    const tr = document.createElement('tr');
    tr.dataset.pickKey = row.key;
    if (row.isBaseline) tr.classList.add('roster-baseline-row');

    const tdSer = document.createElement('td');
    tdSer.className = 'str cmp-td-ser';
    tdSer.title = row.isBaseline ? `${row.label} (baseline)` : row.label;
    const serName = row.group?.serializer || row.serializer;
    const serLang = row.group?.language || row.lang || state.currentLanguage;
    const colon = String(row.serLabel).lastIndexOf(':');
    const namePart = colon > 0 ? row.serLabel.slice(0, colon) : row.serLabel;
    const verPart = colon > 0 ? row.serLabel.slice(colon + 1) : '';
    const langPrefix = multiLang ? `${languageLabel(serLang)} · ` : '';

    let serHtml = '';
    if (multiLang) {
      serHtml += `<span class="cmp-row-lang">${escapeHtml(languageLabel(serLang))}</span>`;
    }
    serHtml += `<span class="cmp-row-main">${serializerNameHtml(serLang, serName, namePart, { strong: true })}`;
    if (verPart) {
      serHtml += `<span class="cmp-row-ver">:${escapeHtml(verPart)}</span>`;
    }
    if (row.isBaseline) {
      serHtml += ' <span class="badge badge-cyan">Baseline</span>';
    }
    serHtml += '</span>';
    tdSer.innerHTML = serHtml;
    tdSer.dataset.md = `${langPrefix}${row.serLabel}${row.isBaseline ? ' (baseline)' : ''}`;
    tr.appendChild(tdSer);

    orderedKeys.forEach((key) => {
      const td = document.createElement('td');
      if (isSpreadMetric(key)) {
        const stats = extractSpreadStats(row.group, key);
        if (!stats) {
          td.textContent = '—';
          td.className = 'cmp-td-spread sm-missing';
          td.dataset.md = '—';
        } else {
          const spread = renderSpreadCellHtml(stats, scales.latency, {
            phaseLabel: spreadLabel(key),
            serializerLabel: multiLang ? row.label : row.serLabel,
          });
          td.className = 'cmp-td-spread';
          td.innerHTML = spread.html;
          td.dataset.md = spread.md;
        }
        tr.appendChild(td);
        return;
      }

      const v =
        row.group && row.group[key] !== undefined && row.group[key] !== null
          ? row.group[key]
          : null;
      if (v === null) {
        td.textContent = '—';
        td.className = 'num sm-missing';
        td.dataset.md = '—';
        tr.appendChild(td);
        return;
      }

      const valText = formatMetricCell(key, v, scales);
      td.textContent = valText;
      td.className = 'num' + (row.isBaseline ? ' baseline-col' : '');
      td.dataset.md = valText;
      tr.appendChild(td);
    });

    tbody.appendChild(tr);
  });
}


function copyRosterMarkdown() {
  const metricSpecs = rosterMetricKeys();
  const rows = [...state.filteredGroups, ...(state.unmeasuredGroups || [])]
    .map(withOpsDerivedStats)
    .sort((a, b) => a.serializer.localeCompare(b.serializer));
  const latVals = [];
  const opsVals = [];
  for (const g of rows) {
    for (const { key } of metricSpecs) {
      const v = g[key];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (key.startsWith('ops_')) opsVals.push(v);
      else if (key.endsWith('_ns')) latVals.push(v);
    }
  }
  const scales = {
    latency: latVals.length ? chooseLatencyUnit(latVals) : { divisor: 1e3, header: 'µs' },
    ops: opsVals.length ? chooseOpsUnit(opsVals) : { divisor: 1, header: 'Ops/s' },
  };
  const baselineRaw =
    state.filteredGroups.find((g) => groupKey(g) === state.compareBaseline) || null;
  const baselineGroup = baselineRaw ? withOpsDerivedStats(baselineRaw) : null;
  const baseLabel = baselineGroup
    ? (isAllLanguages()
      ? `${languageLabel(baselineGroup.language)} / ${serializerLabelFromGroup(baselineGroup)}`
      : serializerLabelFromGroup(baselineGroup))
    : state.compareBaseline || '—';
  const u = scales.latency.header;
  const oHdr = scales.ops.header;
  const showHonesty = normalizeMode(state.currentMode) === 'stream';
  const headers = ['Serializer'];
  if (showHonesty) headers.push('Honesty');
  metricSpecs.forEach(({ key, label }) => {
    if (key.startsWith('ops_')) headers.push(`${label} (${oHdr})`);
    else if (key.endsWith('_ns')) headers.push(`${label} (${u})`);
    else if (key === 'median_size_bytes') headers.push('Size (bytes)');
    else headers.push(label || key);
  });
  headers.push('Pareto');
  const lines = [
    `Baseline: ${baseLabel}`,
    `View: ${state.rosterMetric === 'ops' ? 'Ops/s stats' : 'Latency stats'} + size`,
    `Ratios: median/size use ×base; Std/P95/P99 use ×med (own median)`,
    (() => {
      const s = parseFixtureSelection(state.currentTestData);
      if (s.kind === 'batch_compound') {
        return `Scope: compounded batch ${state.currentTestData} · mode ${state.currentMode}`;
      }
      if (s.kind === 'all_n') {
        return `Scope: five row data types @ n=${s.n} · mode ${state.currentMode}`;
      }
      if (s.kind === 'all_all') {
        return `Scope: all@all (five row data types × all n) · mode ${state.currentMode}`;
      }
      return `Scope: ${dataSetLabel(state.currentDataSet)} · data type ${state.currentTestData} · mode ${state.currentMode}`;
    })(),
    ``,
    `| ${headers.join(' | ')} |`,
    `|${headers.map((h, i) => (i === 0 || h === 'Pareto' || h === 'Honesty' ? '---' : '---:')).join('|')}|`,
  ];
  rows.forEach((r) => {
    const opt = state.paretoSerializerNames.includes(groupKey(r)) ? 'yes' : '';
    const isBaseline = baselineGroup && groupKey(r) === state.compareBaseline;
    const cells = metricSpecs.map(({ key, higherIsBetter }) => {
      const v = r[key];
      if (v === null || v === undefined) return '—';
      const cell = formatRosterRelativeCell(
        r,
        key,
        higherIsBetter,
        scales,
        baselineGroup,
        isBaseline
      );
      return cell.text;
    });
    const name =
      (isAllLanguages() && r.language ? `${languageLabel(r.language)} / ` : '') +
      serializerLabelFromGroup(r) +
      (isBaseline ? ' (baseline)' : '') +
      (r.unmeasured ? ' (not measured)' : '');
    const honestyCell = showHonesty ? ` ${honestyDisplayLabel(r.StreamMode)} |` : '';
    lines.push(`| ${name} |${honestyCell} ${cells.join(' | ')} | ${opt} |`);
  });
  copyText(lines.join('\n'), 'Roster Markdown copied');
}

function copyCompareMarkdown() {
  const table = document.getElementById('serializer-metrics-table');
  if (!table) return;
  const rows = [...table.querySelectorAll('tr')];
  if (!rows.length) return;
  const cellText = (el) =>
    (el.dataset.md ?? el.textContent).trim().replace(/\s+/g, ' ').replace(/\|/g, '\\|');
  const lines = [];
  rows.forEach((tr, idx) => {
    const cells = [...tr.children].map(cellText);
    lines.push(`| ${cells.join(' | ')} |`);
    if (idx === 0) {
      lines.push(`|${cells.map((_, i) => (i === 0 ? '---' : '---:')).join('|')}|`);
    }
  });
  copyText(lines.join('\n'), 'Compare Markdown copied');
}

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showNotification(okMsg || 'Copied', 'success');
  } catch {
    showNotification('Clipboard unavailable', 'error');
  }
}

function handleFileUpload(file) {
  if (!file) return;
  const status = document.getElementById('upload-status');
  if (status) {
    status.style.display = 'block';
    status.style.color = 'var(--text-secondary)';
    status.textContent = `Analyzing ${file.name}…`;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.groups || !Array.isArray(data.groups)) {
        throw new Error("Invalid stats format. Missing 'groups' array.");
      }
      processStatsData(data);
      if (status) {
        status.style.color = 'var(--color-green)';
        status.textContent = `Successfully loaded ${file.name}`;
      }
      closeRunPanel();
      showNotification(`Loaded ${file.name} successfully.`, 'success');
    } catch (err) {
      if (status) {
        status.style.color = 'var(--color-red)';
        status.textContent = `Failed: ${err.message}`;
      }
      showNotification(`Upload failed: ${err.message}`, 'error');
    }
  };
  reader.readAsText(file);
}

async function downloadFileWithFallback(url, fallbackUrl, filename) {
  try {
    let res = await fetch(url);
    if (!res.ok && fallbackUrl) res = await fetch(fallbackUrl);
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const obj = URL.createObjectURL(blob);
    downloadDataUrl(obj, filename);
    URL.revokeObjectURL(obj);
  } catch (e) {
    showNotification('Download failed: ' + e.message, 'error');
  }
}

function showNotification(msg, type) {
  const notif = document.createElement('div');
  notif.style.position = 'fixed';
  notif.style.bottom = '2rem';
  notif.style.right = '2rem';
  notif.style.padding = '0.85rem 1.25rem';
  notif.style.borderRadius = '8px';
  notif.style.color = '#fff';
  notif.style.zIndex = '10000';
  notif.style.fontSize = '0.9rem';
  notif.style.boxShadow = '0 8px 24px rgba(0,0,0,0.2)';
  notif.textContent = msg;
  if (type === 'error') notif.style.background = 'rgba(217, 48, 37, 0.92)';
  else if (type === 'info') notif.style.background = 'rgba(26, 115, 232, 0.92)';
  else notif.style.background = 'rgba(30, 142, 62, 0.92)';
  document.body.appendChild(notif);
  setTimeout(() => {
    notif.style.opacity = '0';
    notif.style.transition = 'opacity 0.3s';
    setTimeout(() => notif.remove(), 300);
  }, 2800);
}

window.addEventListener('hashchange', applyDashView);
applyDashView();
