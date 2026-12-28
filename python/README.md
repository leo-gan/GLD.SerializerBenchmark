# Python Serializer Benchmark

Host benchmark runner evaluating **38 Python serializers** with the same CSV schema and dual-mode (bytes / stream) methodology as the other language suites.

Serializer inventory: [docs/python/index.md](../docs/python/index.md).

## Serializer Groups

| Group | Serializers | Notes |
| :--- | :--- | :--- |
| **JSON** | `json`, `orjson`, `msgspec`, `msgspec-object`, `rapidjson`, `pydantic`, `mashumaro`, `serpyco-rs` | Text-based; typed stacks use prepare/prepare_data. `msgspec` is positional (`array_like=True`). `msgspec-object` writes JSON objects. |
| **Binary** | `msgpack`, `msgspec-msgpack`, `serpyco-rs-msgpack`, `cbor2`, `amazon-ion`, `fory` | Compact binary, schema-optional. Ion is the official `amazon-ion` binary dump/load. Fory registers dataclasses before timing. |
| **Text** | `yaml`, `toon-format`, `toons`, `ctoon` | PyYAML, and three TOON codecs. TOON size is UTF-8 bytes. |
| **Schema** | `protobuf`, `avro`, `flatbuffers`, `dagr-packed`, `dagr-regular`, `dagr-frozen`, `dagr-frozen-packed` | Requires schemas / codegen (flatc for FlatBuffers, `dagr build` for Dagr — output committed under `generated/dagr/`). The four `dagr*` rows are one serializer over four node layouts: `packed`, regular (vtable), `frozen`, `frozen`+`packed`. |
| **Columnar** | `arrow-ipc`, `parquet`, `parquet-uncompressed`, `orc`, `orc-uncompressed` | pyarrow. IPC stream, Parquet, and ORC. Not the publication matrix. |
| **Python-native** | `pickle`, `cloudpickle`, `dill` | Language-native pickle family. |

## Test data

| Type id | Purpose |
| :--- | :--- |
| **message** | Flat mixed primitives (small POCO). |
| **document** | Nested document with line items. |
| **telemetry** | Numeric bulk / measurements. |
| **strings** | Homogeneous string list (allocation pressure). |
| **event** | Event envelope with attributes. |
| **table** | Wide flat row (16 float64, 4 int64, 2 strings). Columnar run only. |
| **table_project** | Same row as `table`. Deserialize returns `f_float_0` only. |
| **nested_table** | Struct plus a list of structs. |
| **signal** | Fixed fields, then strings, then a repeating group. |

`table`, `table_project`, `nested_table`, and `signal` are not in `default.yaml` or `smoke.yaml`. The columnar run is an allow-list: the five pyarrow rows plus `orjson`, `protobuf`, `flatbuffers`, and `avro`.

```bash
cd python
BENCHMARK_RUN_CONFIG=../config/library/columnar-smoke.yaml \
  ./scripts/run-benchmarks.sh custom 2 "arrow-ipc,parquet,orc,orjson,protobuf,flatbuffers,avro"
```

Catalog: `schemas/data_catalog_v2.yaml`. Run matrices: `config/library/`.

## Benchmark Dimensions

- **bytes mode**: Serializer produces/consumes `bytes` directly.
- **stream mode**: Serializer writes to/reads from `io.BytesIO`.

The publication matrix tests every serializer in **both modes**. Libraries without a native stream API adapt by writing the `bytes` output to `BytesIO`. The columnar configs set `io_modes: [bytes]` only. Parquet and ORC need a seekable buffer for the footer, and the Arrow row is the IPC stream format written into that bytes API.

## Metrics

| Metric | How It Is Measured | Rationale |
| :--- | :--- | :--- |
| **Throughput (ops/sec)** | `1_000_000_000 / nanoseconds` for serialize, deserialize, and combined. | Same formula as other benchmark runners. |
| **Latency** | Total elapsed nanoseconds per repetition; **all** indices written to CSV (including warmup index 0). Analysis may exclude warmup. | Raw logs stay complete for re-analysis. |
| **Memory Allocation** | `tracemalloc` peak allocated bytes during each repetition. | C-extension allocations may be under-counted. |
| **Output Size** | `len(bytes)` or `BytesIO.tell()`. | Comparable across languages. |
| **Type Fidelity** | Semantic roundtrip equality score (1.0 = perfect). | Relaxes strict type identity (`datetime` vs ISO string, etc.). |

## Architecture & Design Decisions

### Why a Custom Runner Instead of pytest-benchmark?

1. **Format parity** with the multi-language CSV schema.
2. **Warm-up contract**: every successful rep (including index `0`) is written; analysis drops warmup when configured.
3. **Multi-metric integration** (latency, size, memory, fidelity) without fixture noise.
4. **Bytes vs stream** dual mode is simpler in a standalone loop.

### Semantic equality

Serializers differ in type fidelity (JSON date strings, msgpack list vs tuple, schema classes). The comparer treats logically equal values as success while still catching data loss.

## Requirements

- **[uv](https://docs.astral.sh/uv/)** (provisions Python 3.12+). Prepare once:
  ```bash
  ../scripts/install-host-requirements.sh python
  ../scripts/check-host-requirements.sh python
  ```
- Optional: analysis package on `PYTHONPATH` for `configs.json` sidecars

## Running the Benchmarks

Modes match [`config/benchmark_config.yaml`](../config/benchmark_config.yaml). Native host run (same pattern as Go/Rust/JS/C — no Docker).

```bash
cd python
./scripts/run-benchmarks.sh smoke
```

| Mode | Command | Description |
| :--- | :--- | :--- |
| **Smoke** | `./scripts/run-benchmarks.sh smoke` | Short matrix from `config/library/smoke.yaml`. |
| **Verify All** | `./scripts/run-benchmarks.sh all-single` | 10 reps, all serializers, full type matrix. |
| **Full Run** | `./scripts/run-benchmarks.sh full` | 100 repetitions. |
| **Research** | `./scripts/run-benchmarks.sh research` | 500 repetitions. |
| **Custom** | `./scripts/run-benchmarks.sh custom 50 "json" "message"` | Custom reps and name filters. |

Direct `uv` invocation (package lives under `src/` — set `PYTHONPATH`):

```bash
cd python
uv sync
export PYTHONPATH=$PWD/src${PYTHONPATH:+:$PYTHONPATH}
export BENCHMARK_RUN_CONFIG=$PWD/../config/library/default.yaml
export BENCHMARK_SEED=42
export LOG_DIR=$PWD/../logs/python
uv run python -m benchmark.runner 100
uv run python -m benchmark.runner 10 "json" "message"
```

Logs under monorepo `logs/python/`:

- `YYYY-MM-DD-HHMMSS.csv` — per-repetition metrics
- `YYYY-MM-DD-HHMMSS.errors.csv` — only when errors occur
- `YYYY-MM-DD-HHMMSS.configs.json` — run config / environment sidecar

Override with `LOG_DIR` (if the path does not end in `python`, results go to `$LOG_DIR/python/`).

## Extending the Suite

### Add a serializer

Full checklist (version column, honesty rules, results, PR): **[Adding a serializer](../docs/analysis/ADDING_A_SERIALIZER.md)**.

1. Implement `Serializer` in `src/benchmark/serializers/`.
2. Register in `ALL_SERIALIZERS` (`runner_v2` / package entry).
3. Add dependency to `pyproject.toml` and `uv sync`.
4. Ensure installed package version is reported for CSV `SerializerVersion`.
5. Document in `docs/python/` inventory if present; re-run benchmarks + `analyze-benchmarks -l python`.

### Add a fixture type

1. Catalog entry in `schemas/data_catalog_v2.yaml` and run config cells.
2. Generator / models under `src/benchmark/data_v2/`.
3. Schema mappings (protobuf, avro, …) as needed.

## Results & Analysis

CSV columns include language, mode, type id, serializer, version, timings (ns), size, fidelity, and optional batch/hash columns.

```bash
analyze-benchmarks -l python
```

See root README and [Benchmark architecture](../docs/analysis/architecture.md).

---

*Authored by Leonid Ganeline*
