# Blood Serializer Benchmark

Native [Blood](https://blood-lang.org/) ([anomalyco/blood](https://github.com/anomalyco/blood)) benchmark runner for the `suite` and `tensor` data sets.

Blood is an open-source, pre-alpha general-purpose systems language from Anomaly targeting native machine code and WebAssembly, with lexical ownership (no tracing GC and no explicit lifetime annotations) and explicit capability-isolated packages.

## Serializers

| Name | Standard | Package | Notes |
|------|----------|---------|-------|
| `gld-kiln` | `kiln` | [leo-gan/gld-kiln-blood](https://github.com/leo-gan/gld-kiln-blood) `0.3.0` | Reused `Writer` / `Cursor`; numeric lists are copied on decode (`caps: []`) |

The pure-Blood library sources (commit `8db0a7eb`) are vendored under [`third_party/kiln/`](third_party/kiln/README.md) with `caps: []` (no filesystem, clock, or network access). See [docs/blood/index.md](../docs/blood/index.md) for full caveats and the [gld-kiln-blood documentation](https://leo-gan.github.io/gld-kiln-blood/) for library details.

## Host tools

Requires Blood **0.0.28** on `PATH` (the runner script prepends `~/.blood`).

```bash
curl -fsSL https://blood-lang.org/install.sh | sh
export PATH="$HOME/.blood:$PATH"
./scripts/check-host-requirements.sh blood
```

## Run

```bash
./blood/scripts/run-benchmarks.sh smoke
./blood/scripts/run-benchmarks.sh all-single
./blood/scripts/run-benchmarks.sh full
BENCHMARK_RUN_CONFIG=config/library/tensor.yaml ./blood/scripts/run-benchmarks.sh full
```

I/O mode is **bytes** (`StreamMode=adapted`). Times are nanoseconds. `Language=blood`.

Analysis: `analyze-benchmarks -l blood` (see root README).

## Compliance

```bash
./scripts/run-compliance.sh --lang blood
```

Builds and runs `blood/compliance.blood` against all 46 frozen Kiln wire v2 cases (`compliance/results/blood.json`).
