# Experiment 9 results — python

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/python/logs/python/2026-12-03-153059.csv`
**Language:** python
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 1.16 | 1.37 | 2.55 | 52 | 72 | MessagePack | fastest | yes | 87 |
| orjson | 3.13.0 | 1.46 | 2.18 | 3.69 | 168 | 138 | JSON | slower | yes | 96 |
| protobuf | 7.36.2 | 2.84 | 2.59 | 5.44 | 50 | 71 | Protocol Buffers | slower | yes | 82 |
| gld-kiln | 0.2.2 | 3.06 | 3.22 | 6.30 | 57 | 72 | positional binary — no field names | slower | yes | 83 |
| json | python-3.14.0 | 9.53 | 7.69 | 17.3 | 168 | 138 | JSON — ships with Python | slower | yes | 83 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 1.92 | 2.41 | 4.32 | 339 | 260 | MessagePack | fastest | yes | 87 |
| orjson | 3.13.0 | 2.27 | 2.83 | 5.08 | 410 | 270 | JSON | slower | yes | 88 |
| protobuf | 7.36.2 | 3.41 | 3.82 | 7.24 | 367 | 266 | Protocol Buffers | slower | yes | 87 |
| gld-kiln | 0.2.2 | 6.50 | 7.64 | 14.0 | 435 | 286 | positional binary — no field names | slower | yes | 85 |
| json | python-3.14.0 | 11.5 | 7.68 | 19.3 | 410 | 270 | JSON — ships with Python | slower | yes | 84 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 3.64 | 4.17 | 7.75 | 1190 | 1152 | MessagePack | fastest | yes | 93 |
| orjson | 3.13.0 | 5.20 | 6.03 | 11.2 | 2407 | 1317 | JSON | slower | yes | 91 |
| protobuf | 7.36.2 | 6.39 | 5.26 | 11.9 | 1061 | 1080 | Protocol Buffers | slower | yes | 94 |
| gld-kiln | 0.2.2 | 6.12 | 6.30 | 12.6 | 1073 | 1089 | positional binary — no field names | slower | yes | 88 |
| json | python-3.14.0 | 55.6 | 35.0 | 90.2 | 2407 | 1317 | JSON — ships with Python | slower | yes | 97 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: —. Time/size front: `msgspec-msgpack`, `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: —. Time/size front: `msgspec-msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: —. Time/size front: `msgspec-msgpack`, `protobuf`.

