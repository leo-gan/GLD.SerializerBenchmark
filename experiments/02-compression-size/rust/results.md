# Experiment 9 results — rust

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/rust/logs/rust/2026-12-03-153104.csv`
**Language:** rust
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.14 | 0.26 | 0.41 | 60 | 78 | positional binary — no field names | fastest | yes | 93 |
| prost | 0.13.5 | 0.17 | 0.47 | 0.64 | 55 | 76 | Protocol Buffers | slower | yes | 82 |
| rmp-serde | 1.3.1 | 0.28 | 1.26 | 1.56 | 136 | 139 | MessagePack | slower | yes | 87 |
| sonic-rs | 0.3.17 | 0.47 | 1.53 | 2.01 | 182 | 148 | JSON — fast writer fast named JSON | slower | yes | 92 |
| serde_json | 1.0.154 | 0.46 | 1.65 | 2.08 | 182 | 148 | JSON — usual Rust library | slower | yes | 92 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.36 | 0.94 | 1.30 | 403 | 278 | positional binary — no field names | fastest | yes | 87 |
| rmp-serde | 1.3.1 | 0.43 | 2.23 | 2.64 | 322 | 259 | MessagePack | slower | yes | 90 |
| sonic-rs | 0.3.17 | 0.39 | 2.39 | 2.77 | 390 | 274 | JSON — fast writer fast named JSON | slower | yes | 91 |
| prost | 0.13.5 | 0.57 | 2.21 | 2.82 | 335 | 253 | Protocol Buffers | slower | yes | 88 |
| serde_json | 1.0.154 | 0.67 | 2.98 | 3.63 | 390 | 274 | JSON — usual Rust library | slower | yes | 92 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.0 | 0.25 | 0.44 | 0.70 | 1066 | 1079 | positional binary — no field names | fastest | yes | 85 |
| prost | 0.13.5 | 0.37 | 1.25 | 1.63 | 1054 | 1067 | Protocol Buffers | slower | yes | 86 |
| rmp-serde | 1.3.1 | 0.61 | 1.58 | 2.19 | 1216 | 1173 | MessagePack | slower | yes | 83 |
| serde_json | 1.0.154 | 2.70 | 6.32 | 9.03 | 2420 | 1241 | JSON — usual Rust library | slower | yes | 86 |
| sonic-rs | 0.3.17 | 3.91 | 5.29 | 9.19 | 2420 | 1241 | JSON — fast writer fast named JSON | slower | yes | 80 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `prost`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `rmp-serde`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `prost`.

