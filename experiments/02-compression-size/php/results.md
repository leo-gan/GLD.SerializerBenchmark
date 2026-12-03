# Experiment 9 results — php

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/php/logs/php/2026-12-03-153056.csv`
**Language:** php
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| json | 8.3.19 | 1.46 | 1.86 | 3.28 | 168 | 137 | JSON — stdlib | fastest | yes | 94 |
| rybakit-msgpack | v0.9.2 | 4.16 | 5.63 | 9.84 | 126 | 127 | MessagePack | slower | yes | 80 |
| protobuf | v4.33.6+php | 35.0 | 19.6 | 54.7 | 54 | 75 | Protocol Buffers | slower | yes | 77 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| json | 8.3.19 | 1.18 | 2.51 | 3.71 | 326 | 227 | JSON — stdlib | fastest | yes | 92 |
| rybakit-msgpack | v0.9.2 | 5.56 | 7.87 | 13.4 | 261 | 215 | MessagePack | slower | yes | 93 |
| protobuf | v4.33.6+php | 67.8 | 56.9 | 125 | 283 | 220 | Protocol Buffers | slower | yes | 96 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| rybakit-msgpack | v0.9.2 | 21.7 | 31.7 | 53.1 | 1203 | 1155 | MessagePack | fastest | yes | 90 |
| json | 8.3.19 | 60.7 | 27.6 | 88.2 | 2406 | 1320 | JSON — stdlib | slower | yes | 89 |
| protobuf | v4.33.6+php | 179 | 113 | 294 | 1052 | 1064 | Protocol Buffers | slower | yes | 90 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `json`. Small gap: —. Time/size front: `json`, `rybakit-msgpack`, `protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `json`. Small gap: —. Time/size front: `json`, `rybakit-msgpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `rybakit-msgpack`. Small gap: —. Time/size front: `rybakit-msgpack`, `protobuf`.

