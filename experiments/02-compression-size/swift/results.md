# Experiment 9 results — swift

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/swift/logs/swift/2026-12-03-124649.csv`
**Language:** swift
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 1.45 | 0.58 | 2.02 | 57 | 72 | positional binary — no field names | fastest | yes | 86 |
| SwiftProtobuf | 1.38.1 | 2.25 | 1.96 | 4.21 | 50 | 71 | Protocol Buffers | slower | yes | 80 |
| IkigaJSON | 2.5.4 | 8.04 | 12.4 | 20.4 | 168 | 138 | JSON — fast writer fast named JSON | slower | yes | 80 |
| Foundation.JSONEncoder | Foundation | 8.92 | 12.1 | 21.0 | 168 | 139 | JSON — ships with Swift | slower | yes | 82 |
| SwiftMsgpack | 1.2.1 | 15.6 | 10.6 | 26.0 | 124 | 124 | MessagePack | slower | yes | 89 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 2.25 | 1.67 | 3.94 | 436 | 300 | positional binary — no field names | fastest | yes | 88 |
| SwiftProtobuf | 1.38.1 | 2.27 | 3.42 | 5.70 | 368 | 278 | Protocol Buffers | slower | yes | 81 |
| IkigaJSON | 2.5.4 | 13.8 | 19.1 | 32.9 | 411 | 281 | JSON — fast writer fast named JSON | slower | yes | 85 |
| Foundation.JSONEncoder | Foundation | 20.2 | 16.8 | 37.3 | 411 | 281 | JSON — ships with Swift | slower | yes | 85 |
| SwiftMsgpack | 1.2.1 | 30.3 | 24.8 | 55.1 | 346 | 274 | MessagePack | slower | yes | 86 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 2.67 | 1.48 | 4.15 | 1073 | 1089 | positional binary — no field names | fastest | yes | 95 |
| SwiftProtobuf | 1.38.1 | 4.47 | 4.31 | 9.00 | 1061 | 1080 | Protocol Buffers | slower | yes | 98 |
| IkigaJSON | 2.5.4 | 68.3 | 63.5 | 133 | 2407 | 1317 | JSON — fast writer fast named JSON | slower | yes | 93 |
| Foundation.JSONEncoder | Foundation | 76.4 | 63.3 | 140 | 2407 | 1318 | JSON — ships with Swift | slower | yes | 97 |
| SwiftMsgpack | 1.2.1 | 97.7 | 76.9 | 175 | 1212 | 1172 | MessagePack | slower | yes | 93 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `SwiftProtobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `SwiftProtobuf`, `SwiftMsgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `SwiftProtobuf`.

