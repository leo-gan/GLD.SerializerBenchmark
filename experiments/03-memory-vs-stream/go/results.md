# Experiment 11 results — go

**Date:** 2027-01-01
**Raw file:** `experiments/03-memory-vs-stream/go/logs/go/2026-12-31-175545.csv`
**Language:** go
**Sample:** one flat record (`message`), 1 record per write
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| goccy/go-json | 0.10.6 | 2.17 | 3.03 | 5.22 | 448 | 233 | JSON | fastest | yes | 78 |
| protobuf | 1.36.12 | 2.47 | 2.78 | 5.28 | 155 | 180 | Protocol Buffers | similar | yes | 79 |
| vmihailenco/msgpack | 5.4.1 | 2.92 | 4.52 | 7.46 | 405 | 235 | MessagePack | slower | yes | 84 |
| encoding/json | go1.27.1 | 3.36 | 6.42 | 9.89 | 448 | 233 | JSON — stdlib | slower | yes | 89 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| goccy/go-json | 1 | 0.77 | 1.73 | 2.59 | real |
| vmihailenco/msgpack | 1 | 2.16 | 2.91 | 5.11 | real |
| encoding/json | 1 | 2.14 | 4.94 | 7.16 | real |

## Libraries that belong in the conversation

We do not name a single winner. This sample is one small flat record. A different record can change who is first. A faster one-language library is not proof that the store is safe.

**N = 1, memory** — not clearly slower: `goccy/go-json`, `protobuf`. Small gap: —. Time/size front: `goccy/go-json`, `protobuf`.

