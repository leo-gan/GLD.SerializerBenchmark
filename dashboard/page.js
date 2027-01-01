/**
 * Shared page helpers. HTML escaping and published JSON live in one place
 * so the views do not each grow a slightly different copy.
 */

export const LANG_LABELS = {
  csharp: 'C#',
  rust: 'Rust',
  go: 'Go',
  python: 'Python',
  rattle: 'Rattle',
  javascript: 'JavaScript',
  blood: 'Blood',
  c: 'C',
  java: 'Java',
  kotlin: 'Kotlin',
  mojo: 'Mojo',
  php: 'PHP',
  cpp: 'C++',
  swift: 'Swift',
  zig: 'Zig',
  fortran: 'Fortran',
};

export function langLabel(id, allLabel = 'All') {
  if (id === 'all') return allLabel;
  return LANG_LABELS[id] || String(id || '');
}

export function unique(rows, keyOrFn) {
  const seen = [];
  const have = new Set();
  for (const row of rows || []) {
    const v = typeof keyOrFn === 'function' ? keyOrFn(row) : row?.[keyOrFn];
    if (v == null || v === '') continue;
    const s = String(v);
    if (have.has(s)) continue;
    have.add(s);
    seen.push(v);
  }
  return seen;
}

export function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function copyText(text) {
  if (!navigator.clipboard?.writeText) {
    throw new Error('Clipboard unavailable');
  }
  await navigator.clipboard.writeText(text);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Plain JSON or gzip JSON. The gzip magic bytes decide; a bad status throws. */
export async function decodeJsonBytes(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const isGzip = view.length >= 2 && view[0] === 0x1f && view[1] === 0x8b;
  if (!isGzip) return JSON.parse(new TextDecoder().decode(view));
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('gzip payload but DecompressionStream is unavailable');
  }
  // Read while writing. Awaiting write() before pulling readable deadlocks
  // once decompressed output fills the stream queue.
  const stream = new DecompressionStream('gzip');
  const textPromise = new Response(stream.readable).text();
  const writer = stream.writable.getWriter();
  await writer.write(view);
  await writer.close();
  return JSON.parse(await textPromise);
}

export async function fetchJsonMaybeGzip(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return decodeJsonBytes(new Uint8Array(await res.arrayBuffer()));
}
