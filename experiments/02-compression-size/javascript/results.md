# Experiment 9 results — javascript

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/javascript/logs/javascript/2026-12-03-153049.csv`
**Language:** javascript
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| JSON.stringify | node-24.22.3 | 3.20 | 3.14 | 6.17 | 168 | 137 | JSON — ships with JavaScript | fastest | yes | 94 |
| gld-kiln | 0.2.1 | 3.20 | 2.98 | 6.19 | 57 | 75 | positional binary — no field names | similar | yes | 81 |
| msgpackr | 1.12.1 | 4.79 | 11.1 | 16.0 | 126 | 129 | MessagePack | slower | yes | 91 |
| protobuf-es | 2.17.0 | 10.8 | 8.37 | 19.5 | 50 | 71 | Protocol Buffers | slower | yes | 84 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| JSON.stringify | node-24.22.3 | 3.32 | 4.95 | 8.05 | 411 | 286 | JSON — ships with JavaScript | fastest | yes | 95 |
| gld-kiln | 0.2.1 | 3.85 | 4.43 | 8.14 | 436 | 299 | positional binary — no field names | close | yes | 80 |
| msgpackr | 1.12.1 | 5.15 | 8.46 | 13.5 | 348 | 272 | MessagePack | slower | yes | 77 |
| protobuf-es | 2.17.0 | 8.89 | 10.3 | 19.4 | 368 | 275 | Protocol Buffers | slower | yes | 78 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 4.60 | 4.97 | 10.0 | 1073 | 1089 | positional binary — no field names | fastest | yes | 92 |
| msgpackr | 1.12.1 | 7.51 | 10.2 | 18.0 | 1214 | 1169 | MessagePack | slower | yes | 90 |
| JSON.stringify | node-24.22.3 | 15.3 | 8.86 | 24.1 | 2407 | 1221 | JSON — ships with JavaScript | slower | yes | 92 |
| protobuf-es | 2.17.0 | 19.5 | 11.3 | 30.7 | 1061 | 1076 | Protocol Buffers | slower | yes | 85 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `JSON.stringify`, `gld-kiln`. Small gap: —. Time/size front: `JSON.stringify`, `gld-kiln`, `protobuf-es`.

**sample E (words), N = 1, memory** — not clearly slower: `JSON.stringify`. Small gap: `gld-kiln`. Time/size front: `JSON.stringify`, `msgpackr`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf-es`.

