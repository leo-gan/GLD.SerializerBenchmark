---
title: "Rattle"
---

# Rattle

Rattle is a native compiler with a Rust dialect. This runner times one Kiln codec, [gld-kiln-rattle](https://github.com/leo-gan/gld-kiln-rattle). The library does not wrap a C, C++, or Rust crate. The build flag is `--unproved`, so no AnTT proof covers the executable.

## Runtime & Environment

The compiler pin is the unofficial x86-64 Linux build `3237c14-1`. The runner links `gld-kiln-rattle` tag 0.3.0 from the sibling checkout. Encode writes into one reused buffer with the scalar writers. `tensor_view` borrows the f32 body.

| Property | Configuration |
|---|---|
| Language / spec | Rattle Rust dialect, compiler `3237c14-1` |
| Build & toolchain | `rattle/scripts/rattle-build.sh` (`-O3 --whole-program --unproved`) |
| Memory model | Native allocation. The output buffer is reused. `tensor_view` does not copy the matrix. |
| Runner & logs | `rattle/scripts/run-benchmarks.sh` → `logs/rattle/YYYY-MM-DD-HHMMSS.csv` (nanoseconds) |
| Registration | `rattle/src/main.rs` |
| Data sets | `suite`, `tensor` |

## Registered Serializers

| Serializer | Standard | Data sets | Stream I/O | Timed call path & notes |
|---|---|---|---|---|
| [gld-kiln](https://github.com/leo-gan/gld-kiln-rattle) | `kiln` | `suite`, `tensor` | `adapted` | `gld-kiln-rattle` 0.3.0 reused buffer; `tensor_view` borrows the f32 body |

??? note "Library background & provenance"

    Origin and design rationale for each registered library. Links point to upstream repositories, standard-library paths, or in-tree reference implementations.

    - **[gld-kiln](https://github.com/leo-gan/gld-kiln-rattle)** — gld-kiln-rattle (leo-gan) is a positional little-endian codec written in Rattle's Rust dialect. The timed path reuses one buffer and the scalar writers. tensor_view borrows the f32 body with Reader.raw. There are no field tags on the wire. This row times encode and decode of the suite structs and the tensor set.

## Measurement Caveats

- **Bytes only.** The library writes a `Vec<u8>`. `StreamMode` is `adapted`.
- **Batch shape.** One record is the struct alone. More than one record is a Kiln list of that struct.
- **Prepare is untimed.** Records are built before the clock starts. Fidelity runs after both clocks stop. String reads borrow the encoded buffer for that check.
- **Compression columns.** This standard library has no gzip or zstd. `SizeGzip` and `SizeZstd` are empty. `Size` is the Kiln byte length.
- **Proofs.** `--unproved` checks no AnTT proof. The Kiln golden cases are the codec check.
- **Schedule.** `block_shuffle` uses the shared SHA-256 key. With one serializer the order does not change. Repetition 0 is still logged.

## Results & Further Reading

Live numbers are on the [Dashboard](../dashboard/index.html?lang=rattle). The call-site note is [tensor vs. tensor_view](../analysis/call-sites/rattle-tensor-vs-tensor-view.md). The wire is [Kiln](https://leo-gan.github.io/gld-kiln/spec/).
