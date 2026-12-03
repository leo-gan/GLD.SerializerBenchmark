# Experiment 11 results — go

**Date:** 2026-12-03
**Raw file:** `experiments/03-memory-vs-stream/go/logs/go/2026-12-03-153127.csv`
**Language:** go
**Sample:** one flat record (`message`), 1 record per write
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| goccy/go-json | 0.10.6 | 2.00 | 2.78 | 4.80 | 448 | 233 | JSON | fastest | yes | 75 |
| protobuf | 1.36.12 | 2.35 | 2.59 | 4.95 | 155 | 180 | Protocol Buffers | similar | yes | 72 |
| vmihailenco/msgpack | 5.4.1 | 2.83 | 4.78 | 7.63 | 405 | 235 | MessagePack | slower | yes | 73 |
| encoding/json | go1.27.1 | 3.45 | 6.27 | 9.84 | 448 | 233 | JSON — stdlib | slower | yes | 92 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| goccy/go-json | 1 | 0.82 | 1.90 | 2.73 | real |
| vmihailenco/msgpack | 1 | 2.16 | 3.13 | 5.24 | real |
| encoding/json | 1 | 2.29 | 5.08 | 7.36 | real |

## Libraries that belong in the conversation

We do not name a single winner. This sample is one small flat record. A different record can change who is first. A faster one-language library is not proof that the store is safe.

**N = 1, memory** — not clearly slower: `goccy/go-json`, `protobuf`. Small gap: —. Time/size front: `goccy/go-json`, `protobuf`.

