# Experiment 9 results — javascript

**Date:** 2027-01-01
**Raw file:** `experiments/02-compression-size/javascript/logs/javascript/2026-12-31-175951.csv`
**Language:** javascript
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 3.54 | 3.65 | 7.34 | 57 | 75 | positional binary — no field names | fastest | yes | 87 |
| JSON.stringify | node-20.20.2 | 3.92 | 3.75 | 7.47 | 168 | 137 | JSON — ships with JavaScript | similar | yes | 91 |
| msgpackr | 1.12.1 | 11.9 | 13.6 | 25.6 | 126 | 129 | MessagePack | slower | yes | 90 |
| protobuf-es | 2.17.0 | 18.8 | 11.2 | 29.5 | 50 | 71 | Protocol Buffers | slower | yes | 90 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| JSON.stringify | node-20.20.2 | 5.39 | 6.28 | 11.9 | 411 | 286 | JSON — ships with JavaScript | fastest | yes | 86 |
| gld-kiln | 0.2.1 | 4.66 | 10.6 | 15.3 | 436 | 299 | positional binary — no field names | close | yes | 79 |
| protobuf-es | 2.17.0 | 15.9 | 21.1 | 39.5 | 368 | 275 | Protocol Buffers | slower | yes | 93 |
| msgpackr | 1.12.1 | 23.1 | 16.3 | 40.6 | 348 | 272 | MessagePack | slower | yes | 90 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 7.72 | 9.96 | 17.6 | 1073 | 1089 | positional binary — no field names | fastest | yes | 91 |
| JSON.stringify | node-20.20.2 | 18.4 | 14.7 | 32.6 | 2407 | 1221 | JSON — ships with JavaScript | slower | yes | 88 |
| msgpackr | 1.12.1 | 24.9 | 11.3 | 36.2 | 1214 | 1169 | MessagePack | slower | yes | 91 |
| protobuf-es | 2.17.0 | 28.8 | 16.2 | 46.9 | 1061 | 1076 | Protocol Buffers | slower | yes | 94 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`, `JSON.stringify`. Small gap: —. Time/size front: `gld-kiln`, `protobuf-es`.

**sample E (words), N = 1, memory** — not clearly slower: `JSON.stringify`. Small gap: `gld-kiln`. Time/size front: `JSON.stringify`, `protobuf-es`, `msgpackr`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf-es`.

