import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Authored compliance roster. Library citations stay on the row as `library`. */
export function loadComplianceCatalog() {
  const raw = JSON.parse(readFileSync(join(root, 'config', 'compliance-catalog.json'), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.serializers;
  if (!Array.isArray(rows)) {
    throw new Error('config/compliance-catalog.json is missing serializers');
  }
  return rows;
}
