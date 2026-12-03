# Experiment 4 results — rust

**Date:** 2026-12-03
**Raw file:** `experiments/01-sensor-list-size/rust/logs/rust/2026-12-03-152959.csv`
**Language:** rust
**Sample:** one sensor record (`telemetry`), list lengths 8, 32, 128, 512
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 8 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.21 | 0.45 | 0.66 | 107 | 702 | positional binary — no field names | fastest | yes | 91 |
| postcard | 1.2.0 | 0.26 | 0.51 | 0.79 | 91 | 688 | postcard — compact Rust | slower | yes | 94 |
| prost | 0.13.5 | 0.24 | 0.62 | 0.88 | 94 | 690 | Protocol Buffers | slower | yes | 89 |
| rmp-serde | 1.3.1 | 0.38 | 1.03 | 1.43 | 135 | 776 | MessagePack | slower | yes | 91 |
| ciborium | 0.2.2 | 0.62 | 1.81 | 2.40 | 135 | 774 | CBOR | slower | yes | 87 |
| sonic-rs | 0.3.17 | 0.74 | 1.82 | 2.56 | 234 | 825 | JSON — fast writer fast named JSON | slower | yes | 96 |
| serde_json | 1.0.154 | 0.57 | 1.97 | 2.56 | 234 | 825 | JSON — usual Rust library | slower | yes | 94 |

## In memory — 32 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.23 | 0.42 | 0.65 | 302 | 702 | positional binary — no field names | fastest | yes | 94 |
| postcard | 1.2.0 | 0.32 | 0.56 | 0.88 | 286 | 688 | postcard — compact Rust | slower | yes | 96 |
| prost | 0.13.5 | 0.27 | 0.86 | 1.15 | 290 | 690 | Protocol Buffers | slower | yes | 88 |
| rmp-serde | 1.3.1 | 0.47 | 1.22 | 1.68 | 356 | 776 | MessagePack | slower | yes | 92 |
| ciborium | 0.2.2 | 0.86 | 2.13 | 2.99 | 355 | 774 | CBOR | slower | yes | 86 |
| sonic-rs | 0.3.17 | 1.34 | 2.46 | 3.79 | 672 | 825 | JSON — fast writer fast named JSON | slower | yes | 89 |
| serde_json | 1.0.154 | 1.05 | 2.79 | 3.85 | 672 | 825 | JSON — usual Rust library | slower | yes | 89 |

## In memory — 128 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.23 | 0.46 | 0.70 | 1066 | 702 | positional binary — no field names | fastest | yes | 86 |
| postcard | 1.2.0 | 0.42 | 0.74 | 1.16 | 1051 | 688 | postcard — compact Rust | slower | yes | 82 |
| prost | 0.13.5 | 0.38 | 1.30 | 1.68 | 1054 | 690 | Protocol Buffers | slower | yes | 92 |
| rmp-serde | 1.3.1 | 0.62 | 1.58 | 2.20 | 1216 | 776 | MessagePack | slower | yes | 87 |
| ciborium | 0.2.2 | 1.62 | 2.99 | 4.63 | 1215 | 774 | CBOR | slower | yes | 84 |
| serde_json | 1.0.154 | 2.56 | 6.27 | 8.79 | 2420 | 825 | JSON — usual Rust library | slower | yes | 83 |
| sonic-rs | 0.3.17 | 3.90 | 5.21 | 9.11 | 2420 | 825 | JSON — fast writer fast named JSON | slower | yes | 85 |

## In memory — 512 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.32 | 0.63 | 0.94 | 4143 | 702 | positional binary — no field names | fastest | yes | 90 |
| postcard | 1.2.0 | 0.74 | 1.32 | 2.05 | 4128 | 688 | postcard — compact Rust | slower | yes | 96 |
| prost | 0.13.5 | 0.74 | 2.12 | 2.83 | 4131 | 690 | Protocol Buffers | slower | yes | 94 |
| rmp-serde | 1.3.1 | 1.16 | 2.79 | 3.93 | 4677 | 776 | MessagePack | slower | yes | 96 |
| ciborium | 0.2.2 | 4.88 | 6.73 | 11.6 | 4677 | 774 | CBOR | slower | yes | 95 |
| serde_json | 1.0.154 | 8.72 | 18.2 | 26.9 | 9415 | 825 | JSON — usual Rust library | slower | yes | 91 |
| sonic-rs | 0.3.17 | 13.5 | 14.5 | 27.9 | 9415 | 825 | JSON — fast writer fast named JSON | slower | yes | 92 |

## Stream call (side note)

| Library | Points | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|--------|------------|-----------|-------------------|---------------------------|
| gld-kiln | 8 | 0.32 | 0.51 | 0.84 | copied |
| postcard | 8 | 0.37 | 0.62 | 1.00 | copied |
| prost | 8 | 0.40 | 0.63 | 1.04 | copied |
| rmp-serde | 8 | 0.52 | 1.17 | 1.69 | copied |
| sonic-rs | 8 | 0.91 | 1.91 | 2.84 | copied |
| ciborium | 8 | 1.35 | 1.83 | 3.19 | real |
| serde_json | 8 | 1.11 | 3.08 | 4.19 | real |
| gld-kiln | 32 | 0.35 | 0.52 | 0.88 | copied |
| postcard | 32 | 0.44 | 0.68 | 1.11 | copied |
| prost | 32 | 0.49 | 0.89 | 1.37 | copied |
| rmp-serde | 32 | 0.63 | 1.26 | 1.89 | copied |
| ciborium | 32 | 1.83 | 2.19 | 4.01 | real |
| sonic-rs | 32 | 1.51 | 2.60 | 4.12 | copied |
| serde_json | 32 | 1.74 | 5.36 | 7.09 | real |
| gld-kiln | 128 | 0.36 | 0.62 | 0.98 | copied |
| postcard | 128 | 0.51 | 0.90 | 1.42 | copied |
| prost | 128 | 0.55 | 1.37 | 1.92 | copied |
| rmp-serde | 128 | 0.74 | 1.69 | 2.45 | copied |
| ciborium | 128 | 3.34 | 3.32 | 6.66 | real |
| sonic-rs | 128 | 4.05 | 5.23 | 9.33 | copied |
| serde_json | 128 | 3.70 | 13.8 | 17.5 | real |
| gld-kiln | 512 | 0.57 | 0.76 | 1.35 | copied |
| postcard | 512 | 0.89 | 1.40 | 2.31 | copied |
| prost | 512 | 0.99 | 2.18 | 3.18 | copied |
| rmp-serde | 512 | 1.38 | 2.91 | 4.33 | copied |
| ciborium | 512 | 9.42 | 7.92 | 17.3 | real |
| sonic-rs | 512 | 14.0 | 14.5 | 28.6 | copied |
| serde_json | 512 | 11.5 | 46.3 | 57.8 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each list length. Size is the first number we care about.

**8 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

**32 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

**128 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

**512 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `postcard`.

