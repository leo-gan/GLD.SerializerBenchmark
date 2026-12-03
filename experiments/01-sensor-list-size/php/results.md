# Experiment 4 results — php

**Date:** 2026-12-03
**Raw file:** `experiments/01-sensor-list-size/php/logs/php/2026-12-03-152954.csv`
**Language:** php
**Sample:** one sensor record (`telemetry`), list lengths 8, 32, 128, 512
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 8 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| json | 8.3.19 | 4.58 | 3.13 | 7.74 | 217 | 859 | JSON — stdlib | fastest | yes | 96 |
| rybakit-msgpack | v0.9.2 | 4.99 | 5.85 | 10.9 | 121 | 758 | MessagePack | slower | yes | 87 |
| cbor | 3.4.2 | 27.8 | 26.5 | 54.5 | 121 | 757 | CBOR | slower | yes | 87 |
| protobuf | v4.33.6+php | 40.2 | 25.5 | 65.7 | 91 | 686 | Protocol Buffers | slower | yes | 86 |

## In memory — 32 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| rybakit-msgpack | v0.9.2 | 8.42 | 10.8 | 19.2 | 339 | 758 | MessagePack | fastest | yes | 80 |
| json | 8.3.19 | 15.2 | 7.64 | 22.9 | 654 | 859 | JSON — stdlib | slower | yes | 91 |
| cbor | 3.4.2 | 45.3 | 49.3 | 94.7 | 338 | 757 | CBOR | slower | yes | 78 |
| protobuf | v4.33.6+php | 65.6 | 41.3 | 107 | 284 | 686 | Protocol Buffers | slower | yes | 82 |

## In memory — 128 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| rybakit-msgpack | v0.9.2 | 21.6 | 31.5 | 53.2 | 1203 | 758 | MessagePack | fastest | yes | 90 |
| json | 8.3.19 | 57.7 | 26.0 | 83.8 | 2406 | 859 | JSON — stdlib | slower | yes | 81 |
| cbor | 3.4.2 | 120 | 142 | 264 | 1202 | 757 | CBOR | slower | yes | 90 |
| protobuf | v4.33.6+php | 175 | 108 | 284 | 1052 | 686 | Protocol Buffers | slower | yes | 90 |

## In memory — 512 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| rybakit-msgpack | v0.9.2 | 68.3 | 106 | 174 | 4659 | 758 | MessagePack | fastest | yes | 91 |
| json | 8.3.19 | 225 | 97.7 | 323 | 9380 | 859 | JSON — stdlib | slower | yes | 88 |
| cbor | 3.4.2 | 407 | 506 | 912 | 4659 | 757 | CBOR | slower | yes | 93 |
| protobuf | v4.33.6+php | 583 | 364 | 947 | 4124 | 686 | Protocol Buffers | slower | yes | 95 |

## Stream call (side note)

| Library | Points | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|--------|------------|-----------|-------------------|---------------------------|
| json | 8 | 4.83 | 3.47 | 8.29 | text_on_stream |
| rybakit-msgpack | 8 | 5.34 | 6.25 | 11.7 | copied |
| cbor | 8 | 28.3 | 27.2 | 55.6 | copied |
| protobuf | 8 | 41.3 | 26.1 | 67.5 | copied |
| rybakit-msgpack | 32 | 8.66 | 11.2 | 19.8 | copied |
| json | 32 | 15.5 | 7.92 | 23.4 | text_on_stream |
| cbor | 32 | 45.8 | 49.9 | 95.6 | copied |
| protobuf | 32 | 66.0 | 42.1 | 108 | copied |
| rybakit-msgpack | 128 | 20.5 | 29.9 | 50.4 | copied |
| json | 128 | 57.1 | 26.0 | 83.4 | text_on_stream |
| cbor | 128 | 116 | 140 | 257 | copied |
| protobuf | 128 | 169 | 106 | 276 | copied |
| rybakit-msgpack | 512 | 68.0 | 106 | 174 | copied |
| json | 512 | 226 | 97.5 | 324 | text_on_stream |
| cbor | 512 | 399 | 507 | 911 | copied |
| protobuf | 512 | 581 | 365 | 947 | copied |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each list length. Size is the first number we care about.

**8 numbers, memory** — not clearly slower: `json`. Small gap: —. Time/size front: `json`, `rybakit-msgpack`, `protobuf`.

**32 numbers, memory** — not clearly slower: `rybakit-msgpack`. Small gap: —. Time/size front: `rybakit-msgpack`, `cbor`, `protobuf`.

**128 numbers, memory** — not clearly slower: `rybakit-msgpack`. Small gap: —. Time/size front: `rybakit-msgpack`, `cbor`, `protobuf`.

**512 numbers, memory** — not clearly slower: `rybakit-msgpack`. Small gap: —. Time/size front: `rybakit-msgpack`, `protobuf`.

