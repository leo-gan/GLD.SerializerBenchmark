# Experiment 9 results — python

**Date:** 2027-01-01
**Raw file:** `experiments/02-compression-size/python/logs/python/2026-12-31-175520.csv`
**Language:** python
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 1.52 | 1.38 | 2.93 | 52 | 72 | MessagePack | fastest | yes | 89 |
| orjson | 3.13.0 | 1.73 | 2.83 | 4.51 | 168 | 138 | JSON | slower | yes | 88 |
| protobuf | 7.36.2 | 3.88 | 2.93 | 6.80 | 50 | 71 | Protocol Buffers | slower | yes | 84 |
| gld-kiln | 0.2.2 | 3.44 | 3.41 | 6.88 | 57 | 72 | positional binary — no field names | slower | yes | 83 |
| json | python-3.14.0 | 11.1 | 8.61 | 19.7 | 168 | 138 | JSON — ships with Python | slower | yes | 91 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 2.73 | 3.13 | 5.77 | 339 | 260 | MessagePack | fastest | yes | 93 |
| orjson | 3.13.0 | 2.90 | 3.48 | 6.63 | 410 | 270 | JSON | similar | yes | 83 |
| protobuf | 7.36.2 | 7.11 | 5.91 | 13.1 | 367 | 266 | Protocol Buffers | slower | yes | 96 |
| gld-kiln | 0.2.2 | 7.92 | 8.64 | 16.8 | 435 | 286 | positional binary — no field names | slower | yes | 95 |
| json | python-3.14.0 | 16.2 | 10.5 | 27.1 | 410 | 270 | JSON — ships with Python | slower | yes | 98 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| msgspec-msgpack | 0.21.1 | 4.85 | 5.10 | 10.1 | 1190 | 1152 | MessagePack | fastest | yes | 93 |
| protobuf | 7.36.2 | 9.70 | 6.57 | 16.2 | 1061 | 1080 | Protocol Buffers | slower | yes | 98 |
| gld-kiln | 0.2.2 | 9.07 | 8.46 | 17.2 | 1073 | 1089 | positional binary — no field names | slower | yes | 98 |
| orjson | 3.13.0 | 7.52 | 9.57 | 17.3 | 2407 | 1317 | JSON | slower | yes | 90 |
| json | python-3.14.0 | 62.2 | 40.1 | 101 | 2407 | 1317 | JSON — ships with Python | slower | yes | 94 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: —. Time/size front: `msgspec-msgpack`, `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `msgspec-msgpack`, `orjson`. Small gap: —. Time/size front: `msgspec-msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `msgspec-msgpack`. Small gap: —. Time/size front: `msgspec-msgpack`, `protobuf`.

