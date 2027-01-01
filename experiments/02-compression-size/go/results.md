# Experiment 9 results — go

**Date:** 2027-01-01
**Raw file:** `experiments/02-compression-size/go/logs/go/2026-12-31-175543.csv`
**Language:** go
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.30 | 0.36 | 0.67 | 57 | 82 | positional binary — no field names | fastest | yes | 87 |
| protobuf | 1.36.12 | 1.38 | 1.16 | 2.54 | 50 | 75 | Protocol Buffers | slower | yes | 86 |
| goccy/go-json | 0.10.6 | 1.26 | 1.76 | 3.08 | 168 | 138 | JSON — fast writer fast named JSON | slower | yes | 85 |
| vmihailenco/msgpack | 5.4.1 | 1.47 | 1.95 | 3.46 | 128 | 130 | MessagePack | slower | yes | 93 |
| encoding/json | go1.27.1 | 1.79 | 2.88 | 4.70 | 168 | 138 | JSON — ships with Go | slower | yes | 90 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.61 | 0.94 | 1.54 | 436 | 300 | positional binary — no field names | fastest | yes | 80 |
| goccy/go-json | 0.10.6 | 1.60 | 2.22 | 3.82 | 411 | 288 | JSON — fast writer fast named JSON | slower | yes | 84 |
| vmihailenco/msgpack | 5.4.1 | 1.50 | 2.58 | 4.06 | 346 | 371 | MessagePack | slower | yes | 90 |
| protobuf | 1.36.12 | 1.75 | 2.57 | 4.35 | 368 | 393 | Protocol Buffers | slower | yes | 95 |
| encoding/json | go1.27.1 | 2.25 | 3.96 | 6.40 | 411 | 288 | JSON — ships with Go | slower | yes | 87 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.45 | 0.70 | 1.16 | 1073 | 1089 | positional binary — no field names | fastest | yes | 76 |
| protobuf | 1.36.12 | 1.65 | 1.63 | 3.38 | 1061 | 1086 | Protocol Buffers | slower | yes | 86 |
| vmihailenco/msgpack | 5.4.1 | 4.15 | 6.25 | 10.5 | 1212 | 1237 | MessagePack | slower | yes | 88 |
| goccy/go-json | 0.10.6 | 8.42 | 13.3 | 21.4 | 2407 | 1226 | JSON — fast writer fast named JSON | slower | yes | 85 |
| encoding/json | go1.27.1 | 9.06 | 18.6 | 28.4 | 2407 | 1226 | JSON — ships with Go | slower | yes | 90 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| goccy/go-json | 1 | 0.41 | 0.75 | 1.17 | real |
| vmihailenco/msgpack | 1 | 0.65 | 0.80 | 1.45 | real |
| encoding/json | 1 | 0.84 | 1.82 | 2.73 | real |
| goccy/go-json | 1 | 0.92 | 1.89 | 2.74 | real |
| vmihailenco/msgpack | 1 | 1.34 | 1.66 | 2.98 | real |
| encoding/json | 1 | 1.71 | 3.73 | 5.48 | real |
| vmihailenco/msgpack | 1 | 3.56 | 5.03 | 8.56 | real |
| goccy/go-json | 1 | 6.45 | 13.3 | 19.9 | real |
| encoding/json | 1 | 7.17 | 20.7 | 28.1 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `goccy/go-json`, `vmihailenco/msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf`.

