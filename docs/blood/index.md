---
title: "Blood"
---

# Blood

Blood is a native language with ownership and a small standard library. This runner times one Kiln codec, [gld-kiln-blood](https://github.com/leo-gan/gld-kiln-blood). The library and the generator are Blood. They do not wrap a C or Rust Kiln library.

## Runtime & Environment

The runner compiles ahead of time with Blood 0.0.28. Encode and decode use one reused `Writer`. The shell resolves the run config to JSON before the process starts, so the timed loop does not start Python.

| Property | Configuration |
|---|---|
| Language / spec | Blood 0.0.28 |
| Build & toolchain | `blood build bench.main --release --opt=3` |
| Memory model | Ownership. The writer keeps its buffer. Numeric lists are copied on decode. |
| Runner & logs | `blood/scripts/run-benchmarks.sh` → `logs/blood/YYYY-MM-DD-HHMMSS.csv` (nanoseconds) |
| Registration | `blood/codec.blood` |
| Data sets | `suite`, `tensor` |

The Kiln sources under `blood/third_party/kiln` are gld-kiln-blood 0.3.0, commit `8db0a7eb`. The published package also contains generated examples in another namespace, and Blood refuses those files in a dependency. The benchmark keeps the library files only.

## Registered Serializers

| Serializer | Standard | Data sets | Stream I/O | Timed call path & notes |
|---|---|---|---|---|
| [gld-kiln](https://github.com/leo-gan/gld-kiln-blood) | `kiln` | `suite`, `tensor` | `adapted` | `gld-kiln-blood` 0.3.0 reused `Writer` / `Cursor`; numeric lists are copied |

??? note "Library background & provenance"

    Origin and design rationale for each registered library. Links point to upstream repositories, standard-library paths, or in-tree reference implementations.

    - **[gld-kiln](https://github.com/leo-gan/gld-kiln-blood)** — gld-kiln-blood (leo-gan) is a positional little-endian codec written in Blood. The timed path reuses one Writer. Numeric lists are copied by Cursor.read_f32s. There are no field tags on the wire. This row times encode and decode of the suite structs and the tensor set.

## Measurement Caveats

- **Bytes only.** The library writes a buffer. `StreamMode` is `adapted`. There is no separate stream API on the clock.
- **Batch shape.** One record is the struct alone. More than one record is a Kiln list of that struct. The list count is inside the timed encode.
- **Prepare is untimed.** Records are built before the clock starts. The writer is cleared before the clock starts. Fidelity runs after both clocks stop.
- **Compression.** When the run config asks for size only, gzip level 6 and the standard zstd encoder run once per cell, outside the clock.
- **Schedule.** `block_shuffle` uses the shared SHA-256 key. With one serializer the order does not change. Repetition 0 is still logged, and analysis drops it.

## Results & Further Reading

Live numbers are on the [Dashboard](../dashboard/index.html?lang=blood). The call-site note is [Writer vs. Value](../analysis/call-sites/blood-writer-vs-value.md). The wire is [Kiln](https://leo-gan.github.io/gld-kiln/spec/).
