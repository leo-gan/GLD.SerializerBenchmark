# Rattle Serializer Benchmark

Native [Rattle](https://github.com/anthropics/rattle) benchmark runner for the `suite` and `tensor` data sets.

Rattle is an open-source Apache-2.0 research preview from Anthropic of a verified, Rust-like systems programming language pairing a Rust-dialect compiler and self-hosted native x86-64 Linux `-O3` backend with the **AnTT** dependently typed proof assistant.

## Serializers

| Name | Standard | Package | Notes |
|------|----------|---------|-------|
| `gld-kiln` | `kiln` | [leo-gan/gld-kiln-rattle](https://github.com/leo-gan/gld-kiln-rattle) `0.3.0` | Reused `Vec<u8>` buffer and scalar writers; `tensor_view` borrows the `f32` body via `Reader::raw` |

The runner links the sibling checkout at `../gld-kiln-rattle`. See [docs/rattle/index.md](../docs/rattle/index.md) for full caveats and the [gld-kiln-rattle documentation](https://leo-gan.github.io/gld-kiln-rattle/) for library details.

## Host tools

Requires **x86-64 Linux with AVX2**, the sibling `../gld-kiln-rattle` checkout, and the pinned compiler at `~/.local/rattle/bin/rattle`:

- Unofficial prebuilt release: [oh-meh/rattle-unofficial-build `3237c14-1`](https://github.com/oh-meh/rattle-unofficial-build/releases/tag/3237c14-1) (built from `anthropics/rattle` commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`; **not** an official Anthropic release).
- Install and verify SHA-256 checksums using `gld-kiln-rattle/scripts/ci-setup.sh`:

```bash
bash ../gld-kiln-rattle/scripts/ci-setup.sh
./scripts/check-host-requirements.sh rattle
```

## Build notes

`rattle/scripts/rattle-build.sh` compiles with `-O3 --whole-program --unproved --no-debug-assertions` against the pinned minimal standard library (`core`, `os`, `access`, `heap`, `global`, `alloc`, `std`).

- **`--unproved`** skips all AnTT proof checking for build speed, so no machine-checked theorem covers the executable. Round-trip fidelity checks and the 46 Kiln wire v2 compliance cases validate codec behavior.
- **No compression columns:** The pinned standard library has no gzip or zstd, so `SizeGzip` and `SizeZstd` are left empty.

## Run

```bash
./rattle/scripts/run-benchmarks.sh smoke
./rattle/scripts/run-benchmarks.sh all-single
./rattle/scripts/run-benchmarks.sh full
BENCHMARK_RUN_CONFIG=config/library/tensor.yaml ./rattle/scripts/run-benchmarks.sh full
```

I/O mode is **bytes** (`StreamMode=adapted`). Times are nanoseconds. `Language=rattle`.

Analysis: `analyze-benchmarks -l rattle` (see root README).

## Compliance

```bash
./scripts/run-compliance.sh --lang rattle
```

Builds and runs `rattle/src/compliance.rs` against all 46 frozen Kiln wire v2 cases (`compliance/results/rattle.json`).
