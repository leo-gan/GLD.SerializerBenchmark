# Experiment 9 results — kotlin

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/kotlin/logs/kotlin/2026-12-03-153051.csv`
**Language:** kotlin
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| protobuf | 4.36.2 | 12.3 | 6.63 | 18.9 | 50 | 71 | Protocol Buffers | fastest | yes | 86 |
| moshi-codegen | 1.15.2 | 9.11 | 11.7 | 21.0 | 158 | 141 | JSON — fast writer fast named JSON | similar | yes | 85 |
| msgpack | 0.9.12 | 33.2 | 40.7 | 74.1 | 114 | 118 | MessagePack | slower | yes | 86 |
| jackson | 2.23.0 | 33.1 | 42.3 | 74.4 | 158 | 141 | JSON — common default | slower | yes | 87 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| moshi-codegen | 1.15.2 | 19.2 | 20.2 | 40.9 | 411 | 281 | JSON — fast writer fast named JSON | fastest | yes | 87 |
| protobuf | 4.36.2 | 27.0 | 17.1 | 44.6 | 368 | 278 | Protocol Buffers | similar | yes | 91 |
| jackson | 2.23.0 | 44.2 | 63.5 | 110 | 411 | 281 | JSON — common default | slower | yes | 90 |
| msgpack | 0.9.12 | 57.2 | 62.5 | 119 | 346 | 274 | MessagePack | slower | yes | 92 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| protobuf | 4.36.2 | 43.4 | 27.2 | 70.6 | 1061 | 1080 | Protocol Buffers | fastest | yes | 95 |
| moshi-codegen | 1.15.2 | 36.7 | 64.7 | 102 | 2407 | 1317 | JSON — fast writer fast named JSON | slower | yes | 96 |
| msgpack | 0.9.12 | 65.2 | 74.9 | 139 | 1212 | 1172 | MessagePack | slower | yes | 93 |
| jackson | 2.23.0 | 84.9 | 127 | 214 | 2407 | 1317 | JSON — common default | slower | yes | 93 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `protobuf`, `moshi-codegen`. Small gap: —. Time/size front: `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `moshi-codegen`, `protobuf`. Small gap: —. Time/size front: `moshi-codegen`, `protobuf`, `msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `protobuf`. Small gap: —. Time/size front: `protobuf`.

