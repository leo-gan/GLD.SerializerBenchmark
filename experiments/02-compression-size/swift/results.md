# Experiment 9 results — swift

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/swift/logs/swift/2026-12-03-153106.csv`
**Language:** swift
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 1.55 | 0.66 | 2.21 | 57 | 72 | positional binary — no field names | fastest | yes | 85 |
| SwiftProtobuf | 1.42.1 | 2.36 | 2.19 | 4.54 | 50 | 71 | Protocol Buffers | slower | yes | 80 |
| IkigaJSON | 2.5.4 | 8.53 | 13.3 | 21.8 | 168 | 138 | JSON — fast writer fast named JSON | slower | yes | 78 |
| Foundation.JSONEncoder | Foundation | 9.28 | 13.1 | 22.4 | 168 | 138 | JSON — ships with Swift | slower | yes | 81 |
| SwiftMsgpack | 1.2.1 | 16.9 | 11.3 | 28.2 | 124 | 124 | MessagePack | slower | yes | 85 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 2.30 | 1.78 | 4.09 | 436 | 300 | positional binary — no field names | fastest | yes | 81 |
| SwiftProtobuf | 1.42.1 | 2.24 | 3.61 | 5.85 | 368 | 278 | Protocol Buffers | slower | yes | 75 |
| IkigaJSON | 2.5.4 | 16.1 | 20.1 | 36.0 | 411 | 281 | JSON — fast writer fast named JSON | slower | yes | 83 |
| Foundation.JSONEncoder | Foundation | 22.7 | 17.2 | 39.6 | 411 | 281 | JSON — ships with Swift | slower | yes | 82 |
| SwiftMsgpack | 1.2.1 | 33.8 | 25.7 | 59.4 | 346 | 274 | MessagePack | slower | yes | 86 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 2.80 | 1.49 | 4.19 | 1073 | 1089 | positional binary — no field names | fastest | yes | 98 |
| SwiftProtobuf | 1.42.1 | 4.31 | 4.23 | 8.52 | 1061 | 1080 | Protocol Buffers | slower | yes | 97 |
| IkigaJSON | 2.5.4 | 69.9 | 65.9 | 136 | 2407 | 1317 | JSON — fast writer fast named JSON | slower | yes | 95 |
| Foundation.JSONEncoder | Foundation | 81.5 | 67.3 | 148 | 2407 | 1318 | JSON — ships with Swift | slower | yes | 96 |
| SwiftMsgpack | 1.2.1 | 102 | 79.3 | 182 | 1212 | 1172 | MessagePack | slower | yes | 94 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `SwiftProtobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `SwiftProtobuf`, `SwiftMsgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `SwiftProtobuf`.

