/**
 * Serializer registry — modular by category.
 * prepare() runs outside the timed loop; serialize/deserialize use optimal package APIs.
 */

import { deepEqual } from '../data.js';
import { performance } from 'node:perf_hooks';
import { jsonSerializers } from './json.js';
import { binarySerializers } from './binary.js';
import { kilnSerializers } from './kiln.js';
import { kilnAsmSerializers } from './kiln_asm.js';
import { schemaSerializers } from './schema.js';
import { nativeSerializers } from './native.js';
import { modernSerializers } from './modern.js';
import { yamlSerializers } from './yaml.js';
import { tomlSerializers } from './toml.js';
import { toonSerializers } from './toon.js';
import { dagrSerializers } from './dagr.js';
import { columnarSerializers } from './columnar.js';
import { hdf5Serializers } from './hdf5.js';
import { forySer } from './fory.js';
import { safetensorsSerializers } from './safetensors.js';

export const ALL_SERIALIZERS = [
  forySer,
  ...jsonSerializers(),
  ...binarySerializers(),
  ...kilnSerializers(),
  ...kilnAsmSerializers(),
  ...schemaSerializers(),
  ...nativeSerializers(),
  ...modernSerializers(),
  ...yamlSerializers(),
  ...tomlSerializers(),
  ...toonSerializers(),
  ...dagrSerializers(),
  ...columnarSerializers(),
  ...hdf5Serializers(),
  ...safetensorsSerializers(),
];

export { deepEqual, performance };
