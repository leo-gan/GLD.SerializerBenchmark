# Experiment 11 results — cpp

**Date:** 2026-12-03
**Raw file:** `experiments/03-memory-vs-stream/cpp/logs/cpp/2026-12-03-153123.csv`
**Language:** cpp
**Sample:** one flat record (`message`), 1 record per write
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| protobuf-wire | wire-v2 | 2.06 | 1.05 | 3.08 | 164 | 182 | Protocol Buffers — wire helper | fastest | yes | 94 |
| msgpack | msgpack-cxx | 1.48 | 2.02 | 3.51 | 332 | 228 | MessagePack | slower | yes | 90 |
| simdjson | 3.13.0 | 2.70 | 6.81 | 9.53 | 458 | 238 | JSON — fast read | slower | yes | 93 |
| nlohmann_json | 3.12.0 | 2.86 | 9.76 | 12.6 | 458 | 238 | JSON | slower | yes | 92 |

## Libraries that belong in the conversation

We do not name a single winner. This sample is one small flat record. A different record can change who is first. A faster one-language library is not proof that the store is safe.

**N = 1, memory** — not clearly slower: `protobuf-wire`. Small gap: —. Time/size front: `protobuf-wire`.

