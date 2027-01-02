---
title: "Blood"
---

# Blood

[Blood](https://blood-lang.org/) ([anomalyco/blood](https://github.com/anomalyco/blood)) is an open-source, pre-alpha general-purpose systems programming language created by Anomaly that compiles ahead of time to native machine code and WebAssembly. It pairs compile-time lexical ownership (no tracing garbage collector and no explicit lifetime annotations) with explicit typed effects and capability-isolated packages.

This runner times one Kiln codec, [gld-kiln-blood](https://github.com/leo-gan/gld-kiln-blood) (`0.3.0`). Both the runtime library and the schema code generator are written in pure Blood; they do not wrap, link, or vendor a C, C++, or Rust Kiln library.

## Language Overview

Several Blood design choices directly affect how serialization libraries are written, isolated, and measured:

- **Lexical ownership without lifetime annotations:** Values have a single owner and are reclaimed immediately after last use, with no tracing garbage collector and no Rust-style lifetime parameters. Functions express borrowing at the call site with `x: T` (read-only borrow), `mut x: T` (exclusive borrow), and `move x: T` (ownership transfer).
- **Explicit typed effects and package capabilities:** Functions statically declare required services, and `package.blood` lists allowed host capabilities. In this benchmark, `blood/package.blood` grants the runner `[.Fs, .Stdio, .Clock, .Env]`, whereas the vendored `kiln` dependency declares `caps: []`, guaranteeing at compile time that the codec performs no filesystem, clock, or network I/O.
- **Tooling and standard library:** Blood ships fast incremental checking (`blood check`), `@derive` compile-time code generation, structured concurrency, built-in property-based testing and model checking, and a batteries-included standard library (including `std.json` and gzip/zstd compression, so `SizeGzip` and `SizeZstd` columns are populated).
- **Pre-alpha ecosystem:** Pinned here to Blood `0.0.28`. APIs and ownership edge cases continue to evolve ahead of `1.0`, and there is no central package registry yet (dependencies are added from git tags).

## Runtime & Environment

The runner compiles ahead of time with Blood `0.0.28`. Encode and decode reuse one `Writer`. The shell resolves the run config to JSON before the process starts, so the timed loop does not spawn Python.

| Property | Configuration |
|---|---|
| Language / spec | Blood 0.0.28 ([blood-lang.org](https://blood-lang.org/) · [anomalyco/blood](https://github.com/anomalyco/blood)) |
| Build & toolchain | `blood build bench.main --release --opt=3` |
| Memory model | Lexical ownership (no GC, no lifetime annotations). The writer keeps its buffer; numeric lists are copied on decode. |
| Package capabilities | Runner: `[.Fs, .Stdio, .Clock, .Env]`; vendored `kiln`: `caps: []` |
| Runner & logs | `blood/scripts/run-benchmarks.sh` → `logs/blood/YYYY-MM-DD-HHMMSS.csv` (nanoseconds) |
| Registration | [`blood/codec.blood`](https://github.com/leo-gan/GLD.SerializerBenchmark/blob/master/blood/codec.blood) |
| Data sets | `suite`, `tensor` |

The Kiln sources under `blood/third_party/kiln` are `gld-kiln-blood` `0.3.0`, commit `8db0a7eb`. The published package also contains generated examples in another namespace, and Blood refuses those files in a dependency, so the benchmark keeps the library files only.

## Registered Serializers

| Serializer | Standard | Data sets | Stream I/O | Timed call path & notes |
|---|---|---|---|---|
| [gld-kiln](https://github.com/leo-gan/gld-kiln-blood) | `kiln` | `suite`, `tensor` | `adapted` | `gld-kiln-blood` 0.3.0 reused `Writer` / `Cursor`; numeric lists are copied |

??? note "Library background & provenance"

    Origin and design rationale for each registered library. Links point to upstream repositories, standard-library paths, or in-tree reference implementations.

    - **[gld-kiln](https://github.com/leo-gan/gld-kiln-blood)** — gld-kiln-blood (leo-gan) is a positional little-endian codec written in Blood. The timed path reuses one Writer. Numeric lists are copied by Cursor.read_f32s. There are no field tags on the wire. This row times encode and decode of the suite structs and the tensor set.

## Measurement Caveats

- **Pre-alpha compiler.** Blood `0.0.28` is under active pre-`1.0` development; compiler and optimizer updates can shift absolute timings significantly.
- **Owned tensor decode.** `Cursor.read_f32s` returns an owned list, so both `tensor` and `tensor_view` copy the matrix during decode (unlike Rattle's borrowed `tensor_view`).
- **Bytes only.** The library writes a buffer. `StreamMode` is `adapted`. There is no separate stream API on the clock.
- **Batch shape.** One record is the struct alone. More than one record is a Kiln list of that struct. The list count is inside the timed encode.
- **Prepare is untimed.** Records are built before the clock starts. The writer is cleared before the clock starts. Fidelity runs after both clocks stop.
- **Compression.** When the run config asks for size only, gzip level 6 and the standard zstd encoder run once per cell, outside the clock.
- **Schedule.** `block_shuffle` uses the shared SHA-256 key. With one serializer the order does not change. Repetition 0 is still logged, and analysis drops it.

## Results & Further Reading

- **Live measurements (L1):** [Dashboard (Blood)](../dashboard/index.html?lang=blood) · [Claims and replication](../analysis/CLAIMS_AND_REPLICATION.md)
- **Specification compliance:** [Compliance (Blood)](../dashboard/index.html#compliance/blood) · [Kiln compliance](../compliance/kiln.md) (46/46 Kiln wire v2 cases)
- **Source-level analysis:** [Blood: Writer vs. Value](../analysis/call-sites/blood-writer-vs-value.md)
- **Language & codec links:** [Blood website](https://blood-lang.org/) · [anomalyco/blood](https://github.com/anomalyco/blood) · [gld-kiln-blood docs](https://leo-gan.github.io/gld-kiln-blood/) · [Kiln wire v2 spec](https://leo-gan.github.io/gld-kiln/spec/)
- **Build & run guide:** [`blood/README.md`](https://github.com/leo-gan/GLD.SerializerBenchmark/blob/master/blood/README.md) · [Timing contract](../analysis/TIMING_HONESTY.md)
