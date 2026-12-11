import { parse, stringify } from 'smol-toml';
import { pkgVersion, baseSupports, bufToUtf8 } from './common.js';

/**
 * smol-toml — TOML parser/serializer.
 * A document cannot be a top-level array, so N>1 is wrapped as {items} in prepare (untimed).
 * https://github.com/squirrelchat/smol-toml
 */
export const smolTomlSer = {
  name: 'smol-toml',
  version: pkgVersion('smol-toml'),
  category: 'human',
  supports: baseSupports,
  wrap: false,
  payload: null,
  prepare(_typeId, value) {
    if (Array.isArray(value)) {
      this.wrap = true;
      this.payload = { items: value };
    } else {
      this.wrap = false;
      this.payload = value;
    }
  },
  serialize() {
    return Buffer.from(stringify(this.payload), 'utf8');
  },
  deserialize(buf) {
    const doc = parse(bufToUtf8(buf));
    return this.wrap ? doc.items : doc;
  },
};

export function tomlSerializers() {
  return [smolTomlSer];
}
