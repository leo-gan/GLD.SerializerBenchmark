# Experiment 9 results — python

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/python/logs/python/2026-12-03-124644.csv`
**Language:** python
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 1.11 | 1.25 | 2.35 | 52 | 72 | MessagePack | fastest | yes | 85 |
| orjson | 3.13.0 | 1.34 | 2.26 | 3.64 | 168 | 138 | JSON | slower | yes | 95 |
| protobuf | 7.36.2 | 2.72 | 2.44 | 5.20 | 50 | 71 | Protocol Buffers | slower | yes | 80 |
| gld-kiln | 0.2.2 | 2.93 | 2.98 | 5.89 | 57 | 72 | positional binary — no field names | slower | yes | 81 |
| json | python-3.14.0 | 9.16 | 7.47 | 16.7 | 168 | 138 | JSON — ships with Python | slower | yes | 85 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 2.04 | 2.39 | 4.46 | 339 | 260 | MessagePack | fastest | yes | 93 |
| orjson | 3.13.0 | 2.11 | 2.89 | 5.03 | 410 | 270 | JSON | close | yes | 89 |
| protobuf | 7.36.2 | 3.56 | 3.97 | 7.61 | 367 | 266 | Protocol Buffers | slower | yes | 97 |
| gld-kiln | 0.2.2 | 6.48 | 7.31 | 13.8 | 435 | 286 | positional binary — no field names | slower | yes | 88 |
| json | python-3.14.0 | 12.1 | 7.73 | 20.1 | 410 | 270 | JSON — ships with Python | slower | yes | 94 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 3.25 | 3.51 | 6.71 | 1190 | 1152 | MessagePack | fastest | yes | 95 |
| protobuf | 7.36.2 | 5.60 | 4.17 | 9.65 | 1061 | 1080 | Protocol Buffers | slower | yes | 98 |
| orjson | 3.13.0 | 4.70 | 5.98 | 10.6 | 2407 | 1317 | JSON | slower | yes | 95 |
| gld-kiln | 0.2.2 | 5.57 | 5.98 | 11.5 | 1073 | 1089 | positional binary — no field names | slower | yes | 95 |
| json | python-3.14.0 | 51.6 | 32.7 | 84.6 | 2407 | 1317 | JSON — ships with Python | slower | yes | 94 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: —. Time/size front: `msgspec-msgpack`, `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: `orjson`. Time/size front: `msgspec-msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: —. Time/size front: `msgspec-msgpack`, `protobuf`.

