# Experiment 4 results — rust

**Date:** 2027-01-01
**Raw file:** `experiments/01-sensor-list-size/rust/logs/rust/2026-12-31-175518.csv`
**Language:** rust
**Sample:** one sensor record (`telemetry`), list lengths 8, 32, 128, 512
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 8 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.10 | 0.31 | 0.42 | 107 | 702 | positional binary — no field names | fastest | yes | 87 |
| postcard | 1.2.0 | 0.18 | 0.33 | 0.51 | 91 | 688 | postcard — compact Rust | slower | yes | 96 |
| prost | 0.13.5 | 0.16 | 0.47 | 0.64 | 94 | 690 | Protocol Buffers | slower | yes | 96 |
| rmp-serde | 1.3.1 | 0.25 | 0.69 | 0.95 | 135 | 776 | MessagePack | slower | yes | 96 |
| serde_json | 1.0.154 | 0.44 | 1.11 | 1.58 | 234 | 825 | JSON — usual Rust library | slower | yes | 94 |
| sonic-rs | 0.3.17 | 0.50 | 1.15 | 1.65 | 234 | 825 | JSON — fast writer fast named JSON | slower | yes | 95 |
| ciborium | 0.2.2 | 0.45 | 1.39 | 1.86 | 135 | 774 | CBOR | slower | yes | 95 |

## In memory — 32 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.12 | 0.36 | 0.48 | 302 | 702 | positional binary — no field names | fastest | yes | 94 |
| postcard | 1.2.0 | 0.24 | 0.40 | 0.64 | 286 | 688 | postcard — compact Rust | slower | yes | 94 |
| prost | 0.13.5 | 0.21 | 0.69 | 0.91 | 290 | 690 | Protocol Buffers | slower | yes | 96 |
| rmp-serde | 1.3.1 | 0.36 | 0.90 | 1.28 | 356 | 776 | MessagePack | slower | yes | 97 |
| ciborium | 0.2.2 | 0.73 | 1.79 | 2.53 | 355 | 774 | CBOR | slower | yes | 98 |
| serde_json | 1.0.154 | 0.97 | 2.18 | 3.17 | 672 | 825 | JSON — usual Rust library | slower | yes | 96 |
| sonic-rs | 0.3.17 | 1.10 | 2.07 | 3.21 | 672 | 825 | JSON — fast writer fast named JSON | slower | yes | 94 |

## In memory — 128 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.15 | 0.43 | 0.58 | 1066 | 702 | positional binary — no field names | fastest | yes | 96 |
| postcard | 1.2.0 | 0.35 | 0.60 | 0.94 | 1051 | 688 | postcard — compact Rust | slower | yes | 98 |
| prost | 0.13.5 | 0.31 | 1.08 | 1.40 | 1054 | 690 | Protocol Buffers | slower | yes | 88 |
| rmp-serde | 1.3.1 | 0.50 | 1.37 | 1.89 | 1216 | 776 | MessagePack | slower | yes | 97 |
| ciborium | 0.2.2 | 1.54 | 2.88 | 4.43 | 1215 | 774 | CBOR | slower | yes | 91 |
| serde_json | 1.0.154 | 2.58 | 5.71 | 8.31 | 2420 | 825 | JSON — usual Rust library | slower | yes | 94 |
| sonic-rs | 0.3.17 | 3.74 | 4.81 | 8.56 | 2420 | 825 | JSON — fast writer fast named JSON | slower | yes | 96 |

## In memory — 512 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.25 | 0.61 | 0.87 | 4143 | 702 | positional binary — no field names | fastest | yes | 84 |
| postcard | 1.2.0 | 0.70 | 1.16 | 1.87 | 4128 | 688 | postcard — compact Rust | slower | yes | 84 |
| prost | 0.13.5 | 0.68 | 1.75 | 2.44 | 4131 | 690 | Protocol Buffers | slower | yes | 81 |
| rmp-serde | 1.3.1 | 1.09 | 2.86 | 3.98 | 4677 | 776 | MessagePack | slower | yes | 87 |
| ciborium | 0.2.2 | 4.84 | 6.92 | 11.8 | 4677 | 774 | CBOR | slower | yes | 81 |
| serde_json | 1.0.154 | 9.30 | 18.5 | 27.8 | 9415 | 825 | JSON — usual Rust library | slower | yes | 85 |
| sonic-rs | 0.3.17 | 14.1 | 14.9 | 29.0 | 9415 | 825 | JSON — fast writer fast named JSON | slower | yes | 83 |

## Stream call (side note)

| Library | Points | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|--------|------------|-----------|-------------------|---------------------------|
| gld-kiln | 8 | 0.31 | 0.42 | 0.72 | copied |
| postcard | 8 | 0.40 | 0.46 | 0.87 | copied |
| prost | 8 | 0.37 | 0.54 | 0.90 | copied |
| rmp-serde | 8 | 0.45 | 0.82 | 1.30 | copied |
| sonic-rs | 8 | 0.77 | 1.40 | 2.17 | copied |
| ciborium | 8 | 1.17 | 1.51 | 2.71 | real |
| serde_json | 8 | 1.01 | 2.63 | 3.61 | real |
| gld-kiln | 32 | 0.33 | 0.49 | 0.85 | copied |
| postcard | 32 | 0.42 | 0.51 | 0.94 | copied |
| prost | 32 | 0.41 | 0.71 | 1.15 | copied |
| rmp-serde | 32 | 0.54 | 1.05 | 1.62 | copied |
| ciborium | 32 | 1.59 | 2.00 | 3.60 | real |
| sonic-rs | 32 | 1.42 | 2.22 | 3.65 | copied |
| serde_json | 32 | 1.77 | 5.24 | 6.98 | real |
| gld-kiln | 128 | 0.34 | 0.62 | 0.98 | copied |
| postcard | 128 | 0.51 | 0.78 | 1.29 | copied |
| prost | 128 | 0.48 | 1.21 | 1.70 | copied |
| rmp-serde | 128 | 0.69 | 1.56 | 2.28 | copied |
| ciborium | 128 | 3.38 | 3.39 | 6.79 | real |
| sonic-rs | 128 | 4.03 | 5.13 | 9.10 | copied |
| serde_json | 128 | 3.86 | 14.8 | 18.7 | real |
| gld-kiln | 512 | 0.60 | 0.79 | 1.41 | copied |
| postcard | 512 | 0.94 | 1.42 | 2.36 | copied |
| prost | 512 | 1.02 | 1.97 | 3.02 | copied |
| rmp-serde | 512 | 1.37 | 3.16 | 4.54 | copied |
| ciborium | 512 | 10.5 | 8.87 | 19.4 | real |
| sonic-rs | 512 | 15.0 | 15.4 | 30.4 | copied |
| serde_json | 512 | 12.7 | 52.6 | 65.5 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each list length. Size is the first number we care about.

**8 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

**32 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

**128 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

**512 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

