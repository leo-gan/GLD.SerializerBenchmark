# Experiment 11 results — java

**Date:** 2026-12-03
**Raw file:** `experiments/03-memory-vs-stream/java/logs/java/2026-12-03-153129.csv`
**Language:** java
**Sample:** one flat record (`message`), 1 record per write
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| jsoniter | 0.9.23 | 26.8 | 28.5 | 58.1 | 440 | 230 | JSON | fastest | yes | 93 |
| jackson | 2.23.0 | 47.7 | 58.3 | 108 | 440 | 230 | JSON — common default | slower | yes | 85 |
| protobuf | 4.36.2 | 61.7 | 47.0 | 112 | 155 | 174 | Protocol Buffers | slower | yes | 83 |
| msgpack | 0.9.12 | 90.6 | 63.4 | 160 | 317 | 227 | MessagePack | slower | yes | 90 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| jsoniter | 1 | 19.0 | 19.5 | 38.8 | copied |
| msgpack | 1 | 33.5 | 30.0 | 64.0 | real |
| jackson | 1 | 27.1 | 39.6 | 67.2 | real |
| protobuf | 1 | 37.2 | 37.6 | 75.9 | real |

## Libraries that belong in the conversation

We do not name a single winner. This sample is one small flat record. A different record can change who is first. A faster one-language library is not proof that the store is safe.

**N = 1, memory** — not clearly slower: `jsoniter`. Small gap: —. Time/size front: `jsoniter`, `protobuf`.

