---
title: "Rattle"
---

# Rattle

[Rattle](https://github.com/anthropics/rattle) is an open-source research preview from Anthropic (Apache 2.0) of a verified, Rust-like systems programming language. It pairs a Rust-dialect compiler and self-hosted optimizing backend with **AnTT**, a dependently typed proof assistant, and a formal x86-64/Linux execution model.

This runner times one Kiln codec, [gld-kiln-rattle](https://github.com/leo-gan/gld-kiln-rattle) (`0.3.0`). Both the runtime library and the generator are written in Rattle's Rust dialect; they do not wrap, link, or vendor a C, C++, Rust, or Mojo Kiln library.

## Language Overview

- **Rust dialect and native backend:** Rattle closely mirrors Rust's syntax, ownership/borrowing rules, and MIR pipeline, compiling ahead of time with a self-hosted `-O3 --whole-program` backend targeting native x86-64 Linux with AVX2 (without glibc).
- **Formal verification architecture (AnTT):** Functions can carry `requires`/`ensures` mathematical contracts written in AnTT and checked down to the formal x86-64/Linux model. Proven preconditions allow the compiler to drop redundant runtime checks (such as bounds checks) in the generated machine code.
- **Research-preview status and `--unproved`:** Anthropic describes Rattle as unmaintained, not security-audited, and not production-ready. This runner invokes `rattle build --unproved --no-debug-assertions -O3 --whole-program` to skip AnTT proof checking for build speed, so no machine-checked theorem covers the benchmark executable.
- **Unofficial compiler pin:** Because there is no official binary release or package registry, this runner uses the unofficial x86-64 Linux build [oh-meh/rattle-unofficial-build `3237c14-1`](https://github.com/oh-meh/rattle-unofficial-build/releases/tag/3237c14-1) (built from `anthropics/rattle` commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`, verified by SHA-256 in `gld-kiln-rattle/scripts/ci-setup.sh`). It is **not** an official Anthropic release.

## Runtime & Environment

The runner links `gld-kiln-rattle` tag `0.3.0` from the sibling checkout `../gld-kiln-rattle` against the pinned minimal standard library (`core`, `os`, `access`, `heap`, `global`, `alloc`, `std`). Encode writes into one reused `Vec<u8>` with the scalar writers; `tensor_view` borrows the `f32` body via `Reader::raw`.

| Property | Configuration |
|---|---|
| Language / spec | Rattle Rust dialect ([anthropics/rattle](https://github.com/anthropics/rattle) commit `3237c14`; unofficial Linux x86-64 build [`3237c14-1`](https://github.com/oh-meh/rattle-unofficial-build/releases/tag/3237c14-1)) |
| Target platform | Native x86-64 Linux with AVX2 (no glibc) |
| Build & toolchain | `rattle/scripts/rattle-build.sh` (`-O3 --whole-program --unproved --no-debug-assertions`) |
| Memory model | Native allocation; output buffer reused. `tensor_view` borrows the matrix without copying. |
| Runner & logs | `rattle/scripts/run-benchmarks.sh` → `logs/rattle/YYYY-MM-DD-HHMMSS.csv` (nanoseconds) |
| Registration | [`rattle/src/main.rs`](https://github.com/leo-gan/GLD.SerializerBenchmark/blob/master/rattle/src/main.rs) |
| Data sets | `suite`, `tensor` |

## Registered Serializers

| Serializer | Standard | Data sets | Stream I/O | Timed call path & notes |
|---|---|---|---|---|
| [gld-kiln](https://github.com/leo-gan/gld-kiln-rattle) | `kiln` | `suite`, `tensor` | `adapted` | `gld-kiln-rattle` 0.3.0 reused buffer; `tensor_view` borrows the f32 body |

??? note "Library background & provenance"

    Origin and design rationale for each registered library. Links point to upstream repositories, standard-library paths, or in-tree reference implementations.

    - **[gld-kiln](https://github.com/leo-gan/gld-kiln-rattle)** — gld-kiln-rattle (leo-gan) is a positional little-endian codec written in Rattle's Rust dialect. The timed path reuses one buffer and the scalar writers. tensor_view borrows the f32 body with Reader.raw. There are no field tags on the wire. This row times encode and decode of the suite structs and the tensor set.

## Measurement Caveats

- **Proofs skipped (`--unproved`).** Building with `--unproved` disables all AnTT proof checking and safety guarantees. Codec correctness is checked instead by the post-decode round-trip fidelity check and the 46 Kiln wire v2 compliance cases.
- **Research preview & platform scope.** The compiler is an unmaintained research preview targeting x86-64 Linux with AVX2 only; the prebuilt binary is an unofficial community build (`3237c14-1`).
- **Bytes only.** The library writes a `Vec<u8>`. `StreamMode` is `adapted`.
- **Batch shape.** One record is the struct alone. More than one record is a Kiln list of that struct.
- **Prepare is untimed.** Records are built before the clock starts. Fidelity runs after both clocks stop. String reads borrow the encoded buffer for that check.
- **Compression columns.** The pinned standard library has no gzip or zstd, so `SizeGzip` and `SizeZstd` are empty. `Size` is the uncompressed Kiln byte length.
- **Schedule.** `block_shuffle` uses the shared SHA-256 key. With one serializer the order does not change. Repetition 0 is still logged, and analysis drops it.

## Results & Further Reading

- **Live measurements (L1):** [Dashboard (Rattle)](../dashboard/index.html?lang=rattle) · [Claims and replication](../analysis/CLAIMS_AND_REPLICATION.md)
- **Specification compliance:** [Compliance (Rattle)](../dashboard/index.html#compliance/rattle) · [Kiln compliance](../compliance/kiln.md) (46/46 Kiln wire v2 cases)
- **Source-level analysis:** [Rattle: tensor vs. tensor_view](../analysis/call-sites/rattle-tensor-vs-tensor-view.md)
- **Language & codec links:** [anthropics/rattle](https://github.com/anthropics/rattle) · [oh-meh/rattle-unofficial-build `3237c14-1`](https://github.com/oh-meh/rattle-unofficial-build/releases/tag/3237c14-1) · [gld-kiln-rattle docs](https://leo-gan.github.io/gld-kiln-rattle/) · [Kiln wire v2 spec](https://leo-gan.github.io/gld-kiln/spec/)
- **Build & run guide:** [`rattle/README.md`](https://github.com/leo-gan/GLD.SerializerBenchmark/blob/master/rattle/README.md) · [Timing contract](../analysis/TIMING_HONESTY.md)
