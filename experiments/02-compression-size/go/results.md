# Experiment 9 results — go

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/go/logs/go/2026-12-03-153028.csv`
**Language:** go
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.29 | 0.34 | 0.63 | 57 | 82 | positional binary — no field names | fastest | yes | 87 |
| protobuf | 1.36.12 | 1.29 | 1.01 | 2.28 | 50 | 75 | Protocol Buffers | slower | yes | 94 |
| goccy/go-json | 0.10.6 | 1.22 | 1.61 | 2.90 | 168 | 138 | JSON — fast writer fast named JSON | slower | yes | 88 |
| vmihailenco/msgpack | 5.4.1 | 1.37 | 2.07 | 3.43 | 128 | 130 | MessagePack | slower | yes | 93 |
| encoding/json | go1.27.1 | 1.69 | 2.84 | 4.46 | 168 | 138 | JSON — ships with Go | slower | yes | 89 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.48 | 0.75 | 1.25 | 436 | 300 | positional binary — no field names | fastest | yes | 83 |
| goccy/go-json | 0.10.6 | 1.28 | 1.97 | 3.20 | 411 | 288 | JSON — fast writer fast named JSON | slower | yes | 82 |
| vmihailenco/msgpack | 5.4.1 | 1.13 | 2.29 | 3.43 | 346 | 371 | MessagePack | slower | yes | 82 |
| protobuf | 1.36.12 | 1.38 | 2.10 | 3.48 | 368 | 393 | Protocol Buffers | slower | yes | 80 |
| encoding/json | go1.27.1 | 1.77 | 3.41 | 5.20 | 411 | 288 | JSON — ships with Go | slower | yes | 90 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.44 | 0.68 | 1.11 | 1073 | 1089 | positional binary — no field names | fastest | yes | 82 |
| protobuf | 1.36.12 | 1.62 | 1.57 | 3.20 | 1061 | 1086 | Protocol Buffers | slower | yes | 84 |
| vmihailenco/msgpack | 5.4.1 | 4.14 | 6.42 | 10.6 | 1212 | 1237 | MessagePack | slower | yes | 81 |
| goccy/go-json | 0.10.6 | 8.34 | 13.8 | 22.1 | 2407 | 1226 | JSON — fast writer fast named JSON | slower | yes | 85 |
| encoding/json | go1.27.1 | 8.98 | 19.1 | 28.0 | 2407 | 1226 | JSON — ships with Go | slower | yes | 82 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| goccy/go-json | 1 | 1.11 | 1.42 | 2.55 | real |
| vmihailenco/msgpack | 1 | 1.39 | 1.88 | 3.28 | real |
| encoding/json | 1 | 2.46 | 4.29 | 6.75 | real |
| goccy/go-json | 1 | 0.71 | 1.56 | 2.29 | real |
| vmihailenco/msgpack | 1 | 1.02 | 1.62 | 2.63 | real |
| encoding/json | 1 | 1.53 | 3.41 | 4.92 | real |
| vmihailenco/msgpack | 1 | 3.68 | 5.44 | 9.08 | real |
| goccy/go-json | 1 | 6.86 | 15.3 | 22.2 | real |
| encoding/json | 1 | 8.07 | 22.0 | 29.9 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `goccy/go-json`, `vmihailenco/msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf`.

