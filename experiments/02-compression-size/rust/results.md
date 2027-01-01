# Experiment 9 results — rust

**Date:** 2027-01-01
**Raw file:** `experiments/02-compression-size/rust/logs/rust/2026-12-31-175542.csv`
**Language:** rust
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.09 | 0.18 | 0.26 | 60 | 78 | positional binary — no field names | fastest | yes | 91 |
| prost | 0.13.5 | 0.13 | 0.33 | 0.47 | 55 | 76 | Protocol Buffers | slower | yes | 87 |
| rmp-serde | 1.3.1 | 0.24 | 0.80 | 1.04 | 136 | 139 | MessagePack | slower | yes | 93 |
| serde_json | 1.0.154 | 0.31 | 1.09 | 1.46 | 182 | 148 | JSON — usual Rust library | slower | yes | 89 |
| sonic-rs | 0.3.17 | 0.39 | 1.11 | 1.51 | 182 | 148 | JSON — fast writer fast named JSON | slower | yes | 91 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.30 | 0.87 | 1.18 | 403 | 278 | positional binary — no field names | fastest | yes | 94 |
| rmp-serde | 1.3.1 | 0.39 | 1.62 | 2.02 | 322 | 259 | MessagePack | slower | yes | 94 |
| sonic-rs | 0.3.17 | 0.33 | 1.76 | 2.13 | 390 | 274 | JSON — fast writer fast named JSON | slower | yes | 95 |
| prost | 0.13.5 | 0.41 | 1.83 | 2.26 | 335 | 253 | Protocol Buffers | slower | yes | 89 |
| serde_json | 1.0.154 | 0.51 | 2.31 | 2.83 | 390 | 274 | JSON — usual Rust library | slower | yes | 92 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.15 | 0.47 | 0.62 | 1066 | 1079 | positional binary — no field names | fastest | yes | 94 |
| prost | 0.13.5 | 0.31 | 1.16 | 1.49 | 1054 | 1067 | Protocol Buffers | slower | yes | 82 |
| rmp-serde | 1.3.1 | 0.57 | 1.47 | 2.06 | 1216 | 1173 | MessagePack | slower | yes | 94 |
| serde_json | 1.0.154 | 2.57 | 5.99 | 8.63 | 2420 | 1241 | JSON — usual Rust library | slower | yes | 93 |
| sonic-rs | 0.3.17 | 3.79 | 4.99 | 8.79 | 2420 | 1241 | JSON — fast writer fast named JSON | slower | yes | 93 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `prost`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `rmp-serde`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `prost`.

