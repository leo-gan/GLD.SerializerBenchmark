import jsYaml from 'js-yaml';
import YAML from 'yaml';
import { pkgVersion, baseSupports, bufToUtf8 } from './common.js';

/** js-yaml — the usual Node YAML library. https://github.com/nodeca/js-yaml */
export const jsYamlSer = {
  name: 'js-yaml',
  version: pkgVersion('js-yaml'),
  category: 'human',
  supports: baseSupports,
  prepare() {},
  serialize(value) {
    return Buffer.from(jsYaml.dump(value, { noRefs: true, lineWidth: -1, sortKeys: false }), 'utf8');
  },
  deserialize(buf) {
    return jsYaml.load(bufToUtf8(buf));
  },
};

/** eemeli/yaml — YAML 1.2. Arrays are legal at the root. https://github.com/eemeli/yaml */
export const yamlSer = {
  name: 'yaml',
  version: pkgVersion('yaml'),
  category: 'human',
  supports: baseSupports,
  prepare() {},
  serialize(value) {
    return Buffer.from(YAML.stringify(value), 'utf8');
  },
  deserialize(buf) {
    return YAML.parse(bufToUtf8(buf));
  },
};

export function yamlSerializers() {
  return [jsYamlSer, yamlSer];
}
