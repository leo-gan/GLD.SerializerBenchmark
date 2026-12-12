# Mojo Serializer Benchmark

Native Mojo 1.1 benchmark runner for Data Model v2 fixtures (`message`, `document`, `telemetry`, `strings`, `event`, plus columnar `table`, `table_project`, `nested_table`, and `signal`).

## Serializers (24)

| Name | Category | Package | Notes |
|------|----------|---------|-------|
| EmberJson | JSON | emberjson 0.3.4 | Reflection `serialize` / `deserialize` (vendored sources; the conda package is a Mojo 1.0 binary) |
| ehsanmok-json | JSON | ehsanmok/json 0.4.0 | `serialize_json` encode; `loads` + Value walk decode |
| gld-json | JSON | leo-gan/gld-json 0.5.0 | Typed WireWriter / WireReader encode / decode (vendored sources) |
| gld-cbor | Binary | leo-gan/gld-cbor 0.8.0 | `CborDatum` encode / decode (vendored sources) |
| gld-kiln | Binary | leo-gan/gld-kiln 0.2.0 | `encode` / `decode` on suite structs (vendored sources, reused Writer) |
| gld-protobuf | Schema | leo-gan/gld-protobuf 0.7.0 | Generated suite messages (vendored sources) |
| gld-flatbuffers | Schema | leo-gan/gld-flatbuffers 0.4.0 | Reused Builder and generated tables from `cpp/schemas/benchmark.fbs` (vendored sources) |
| gld-avro | Schema | leo-gan/gld-avro 0.4.0 | `AvroDatum` encode / decode (vendored sources) |
| mojo-toml | Text | DataBooth/mojo-toml | `to_toml` / `parse` (vendored source). Not gld-toml. |
| gld-toml | Text | [leo-gan/gld-toml](https://github.com/leo-gan/gld-toml) 0.1.0 | `encode_toml` / `decode_toml` (vendored as `gldtoml`, so it does not collide with DataBooth's `toml` package) |
| gld-yaml | Text | [leo-gan/gld-yaml](https://github.com/leo-gan/gld-yaml) 0.6.0 | `yaml.encode` / `yaml.decode` on suite types (vendored sources) |
| gld-messagepack | Binary | leo-gan/gld-messagepack 0.4.0 | WireWriter / WireReader (vendored sources) |
| gld-bson | Binary | leo-gan/gld-bson 0.1.0 | WireWriter / WireReader (vendored sources) |
| gld-ion | Binary | leo-gan/gld-ion 0.2.0 | Ion 1.0 binary `encode` / `decode` on a document (vendored sources) |
| gld-smile | Binary | leo-gan/gld-smile 0.2.0 | Smile `encode_doc` / `decode_bytes` on a document (vendored sources) |
| gld-hdf5 | Binary | leo-gan/gld-hdf5 0.2.0 | One contiguous float64 `grid` dataset. The window is a slice of the decoded file (vendored sources; no libhdf5) |
| gld-netcdf | Binary | leo-gan/gld-hdf5 0.2.0 | NetCDF-4 float64 variables for the five suite types |
| gld-adios2 | Binary | leo-gan/gld-hdf5 0.2.0 | BP5 directory framed as bytes; one float64 variable |
| dagr-packed | Schema | dagr 2026.12.0 (generator) | Generated from `schemas/v2/dagr/schema.py` into `src/gen/dagr/`: generated direct builder into one reused `Builder` (`write_{root}_graph_direct`), lazy reader decode (`read_{root}_root`) |
| dagr-regular | Schema | dagr 2026.12.0 (generator) | Same schema, `<Type>RegularGraph` (all nodes `regular`, vtables): no direct builder for this layout, so the suite value is copied into the generated arena and written with `write_{root}_graph(b, arena)` into a reused per-graph `Builder` (both timed); lazy reader decode |
| dagr-frozen | Schema | dagr 2026.12.0 (generator) | Same schema, `<Type>FrozenGraph` (all nodes `frozen`, fixed layout, no evolution): generated arena + `write_{root}_graph` into a reused `Builder` (both timed); lazy reader decode |
| dagr-frozen-packed | Schema | dagr 2026.12.0 (generator) | Same schema, `<Type>FrozenPackedGraph` (all nodes `frozen` + `packed`): generated direct builder into one reused `Builder`, like `dagr-packed`; lazy reader decode |
| gld-arrow | Columnar | leo-gan/gld-arrow 0.2.0 | IPC stream `encode_ipc_stream` / `decode_ipc_stream` on columnar types (vendored sources) |
| gld-parquet | Columnar | leo-gan/gld-parquet 0.2.0 | Parquet file with Snappy pages (vendored sources) |
| gld-parquet-uncompressed | Columnar | leo-gan/gld-parquet 0.2.0 | Same writer with page compression off |

JSON, CBOR, Protobuf, YAML, MessagePack, FlatBuffers, Avro, BSON, Ion, Smile, Arrow, Parquet, and HDF5 are compiled from `vendor/` with colliding internals renamed (`runtime`, `wire`, `compress`, and the rest) so they can live in one process. Dagr's generated code (`src/gen/dagr/`, from `dagr build`) imports its modules by bare name, so builds add `-I src/gen/dagr`. `./mojo/scripts/fetch-vendors.sh` prefers sibling checkouts under `…/GLD/gld-*` and falls back to GitHub. The vendored ehsanmok/json tree spells `Array` where v0.4.0 still says `InlineArray`, which Mojo 1.1 removed. Columnar rows run from `config/library/columnar.yaml` with an allow-list. They are not in the default suite matrix.

## Host tools

```bash
./scripts/install-host-requirements.sh mojo
```

That installs [pixi](https://pixi.sh) if needed and runs `pixi install` in `mojo/` (Mojo 1.1 and EmberJson).

## Run

```bash
./mojo/scripts/run-benchmarks.sh smoke
./mojo/scripts/run-benchmarks.sh all-single
./mojo/scripts/run-benchmarks.sh all-single EmberJson message
```

I/O mode is **bytes only**. Times are nanoseconds. `Language=mojo`.
