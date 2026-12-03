# Experiment 9 results — java

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/java/logs/java/2026-12-03-153030.csv`
**Language:** java
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 5.76 | 7.83 | 14.0 | 57 | 72 | positional binary — no field names | fastest | yes | 86 |
| jsoniter | 0.9.23 | 16.0 | 15.0 | 31.1 | 150 | 136 | JSON — fast writer fast named JSON | slower | yes | 90 |
| protobuf | 4.36.2 | 24.3 | 13.3 | 37.2 | 50 | 71 | Protocol Buffers | slower | yes | 88 |
| jackson | 2.23.0 | 27.6 | 32.4 | 61.5 | 158 | 141 | JSON — common default | slower | yes | 92 |
| msgpack | 0.9.12 | 34.8 | 29.2 | 65.2 | 114 | 118 | MessagePack | slower | yes | 90 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 8.48 | 13.1 | 21.8 | 436 | 300 | positional binary — no field names | fastest | yes | 86 |
| jsoniter | 0.9.23 | 18.3 | 20.6 | 41.1 | 411 | 281 | JSON — fast writer fast named JSON | slower | yes | 94 |
| jackson | 2.23.0 | 31.5 | 35.6 | 69.8 | 411 | 281 | JSON — common default | slower | yes | 84 |
| protobuf | 4.36.2 | 44.7 | 26.4 | 71.3 | 368 | 278 | Protocol Buffers | slower | yes | 90 |
| msgpack | 0.9.12 | 56.0 | 37.9 | 95.0 | 346 | 274 | MessagePack | slower | yes | 90 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 10.1 | 13.7 | 24.3 | 1073 | 1089 | positional binary — no field names | fastest | yes | 91 |
| jsoniter | 0.9.23 | 27.9 | 34.9 | 64.6 | 1328 | 745 | JSON — fast writer fast named JSON | slower | yes | 91 |
| msgpack | 0.9.12 | 52.1 | 41.8 | 94.1 | 1212 | 1172 | MessagePack | slower | yes | 92 |
| protobuf | 4.36.2 | 59.2 | 39.3 | 99.8 | 1061 | 1080 | Protocol Buffers | slower | yes | 92 |
| jackson | 2.23.0 | 60.0 | 91.3 | 157 | 2407 | 1317 | JSON — common default | slower | yes | 96 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `jsoniter`, `protobuf`, `msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf`.

