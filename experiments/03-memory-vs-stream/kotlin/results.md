# Experiment 11 results — kotlin

**Date:** 2026-12-03
**Raw file:** `experiments/03-memory-vs-stream/kotlin/logs/kotlin/2026-12-03-153307.csv`
**Language:** kotlin
**Sample:** one flat record (`message`), 1 record per write
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| moshi-codegen | 1.15.2 | 26.1 | 28.1 | 53.9 | 440 | 230 | JSON | fastest | yes | 84 |
| protobuf | 4.36.2 | 43.9 | 38.6 | 85.8 | 155 | 174 | Protocol Buffers | slower | yes | 90 |
| jackson | 2.23.0 | 80.8 | 126 | 203 | 440 | 230 | JSON — common default | slower | yes | 89 |
| msgpack | 0.9.12 | 107 | 122 | 236 | 317 | 227 | MessagePack | slower | yes | 93 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| moshi-codegen | 1 | 22.3 | 28.3 | 50.4 | real |
| protobuf | 1 | 39.9 | 38.7 | 77.2 | real |
| jackson | 1 | 49.7 | 80.7 | 132 | real |
| msgpack | 1 | 61.2 | 88.0 | 151 | real |

## Libraries that belong in the conversation

We do not name a single winner. This sample is one small flat record. A different record can change who is first. A faster one-language library is not proof that the store is safe.

**N = 1, memory** — not clearly slower: `moshi-codegen`. Small gap: —. Time/size front: `moshi-codegen`, `protobuf`.

