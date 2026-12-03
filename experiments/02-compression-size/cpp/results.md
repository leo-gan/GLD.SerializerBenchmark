# Experiment 9 results — cpp

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/cpp/logs/cpp/2026-12-03-153005.csv`
**Language:** cpp
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.27 | 0.33 | 0.60 | 57 | 72 | positional binary — no field names | fastest | yes | 86 |
| protobuf-wire | wire-v2 | 0.73 | 0.41 | 1.14 | 50 | 71 | Protocol Buffers — in-tree wire helper | slower | yes | 88 |
| msgpack | msgpack-cxx | 0.84 | 1.36 | 2.23 | 124 | 124 | MessagePack | slower | yes | 83 |
| simdjson | 3.13.0 | 1.69 | 2.86 | 4.57 | 168 | 138 | JSON — fast read fast named JSON | slower | yes | 88 |
| nlohmann_json | 3.12.0 | 1.67 | 4.67 | 6.36 | 168 | 138 | JSON — common C++ library | slower | yes | 88 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.47 | 1.00 | 1.46 | 435 | 286 | positional binary — no field names | fastest | yes | 87 |
| protobuf-wire | wire-v2 | 1.04 | 0.85 | 1.92 | 367 | 266 | Protocol Buffers — in-tree wire helper | slower | yes | 92 |
| msgpack | msgpack-cxx | 0.87 | 1.39 | 2.27 | 345 | 265 | MessagePack | slower | yes | 85 |
| simdjson | 3.13.0 | 2.11 | 4.12 | 6.29 | 410 | 270 | JSON — fast read fast named JSON | slower | yes | 86 |
| nlohmann_json | 3.12.0 | 2.13 | 5.86 | 7.98 | 410 | 270 | JSON — common C++ library | slower | yes | 89 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.59 | 0.86 | 1.45 | 1067 | 1084 | positional binary — no field names | fastest | yes | 96 |
| msgpack | msgpack-cxx | 2.27 | 2.88 | 5.19 | 1206 | 1165 | MessagePack | slower | yes | 97 |
| protobuf-wire | wire-v2 | 4.25 | 1.71 | 5.97 | 1180 | 1141 | Protocol Buffers — in-tree wire helper | slower | yes | 90 |
| simdjson | 3.13.0 | 10.8 | 10.1 | 20.9 | 2400 | 1305 | JSON — fast read fast named JSON | slower | yes | 90 |
| nlohmann_json | 3.12.0 | 10.6 | 29.4 | 39.8 | 2400 | 1305 | JSON — common C++ library | slower | yes | 92 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf-wire`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf-wire`, `msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`.

