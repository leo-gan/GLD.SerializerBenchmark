# Experiment 4 results — kotlin

**Date:** 2026-12-03
**Raw file:** `experiments/01-sensor-list-size/kotlin/logs/kotlin/2026-12-03-152946.csv`
**Language:** kotlin
**Sample:** one sensor record (`telemetry`), list lengths 8, 32, 128, 512
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 8 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| moshi-codegen | 1.15.2 | 21.3 | 26.2 | 48.7 | 220 | 862 | JSON — fast writer fast named JSON | fastest | yes | 87 |
| protobuf | 4.36.2 | 35.8 | 21.9 | 59.0 | 94 | 697 | Protocol Buffers | similar | yes | 92 |
| kotlinx-cbor | 1.12.0 | 42.5 | 42.4 | 86.1 | 127 | 771 | CBOR | slower | yes | 89 |
| kotlinx-json | 1.12.0 | 40.4 | 74.8 | 115 | 220 | 862 | JSON — compiler-generated kotlinx.serialization | slower | yes | 91 |
| jackson-cbor | 2.23.0 | 53.3 | 79.4 | 129 | 125 | 771 | CBOR — Jackson | slower | yes | 89 |
| msgpack | 0.9.12 | 61.5 | 82.8 | 145 | 124 | 770 | MessagePack | slower | yes | 93 |

## In memory — 32 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| protobuf | 4.36.2 | 20.8 | 15.4 | 37.0 | 291 | 697 | Protocol Buffers | fastest | yes | 92 |
| moshi-codegen | 1.15.2 | 18.1 | 31.7 | 49.5 | 663 | 862 | JSON — fast writer fast named JSON | slower | yes | 92 |
| kotlinx-cbor | 1.12.0 | 31.6 | 28.6 | 61.9 | 347 | 771 | CBOR | slower | yes | 93 |
| jackson-cbor | 2.23.0 | 39.5 | 53.4 | 91.5 | 346 | 771 | CBOR — Jackson | slower | yes | 95 |
| kotlinx-json | 1.12.0 | 36.6 | 63.0 | 100 | 663 | 862 | JSON — compiler-generated kotlinx.serialization | slower | yes | 91 |
| msgpack | 0.9.12 | 48.1 | 53.4 | 103 | 346 | 770 | MessagePack | slower | yes | 89 |

## In memory — 128 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| protobuf | 4.36.2 | 11.5 | 11.9 | 26.8 | 1061 | 697 | Protocol Buffers | fastest | yes | 86 |
| kotlinx-cbor | 1.12.0 | 15.4 | 20.8 | 36.3 | 1213 | 771 | CBOR | slower | yes | 91 |
| jackson-cbor | 2.23.0 | 19.2 | 37.9 | 57.7 | 1212 | 771 | CBOR — Jackson | slower | yes | 87 |
| moshi-codegen | 1.15.2 | 19.7 | 39.8 | 59.1 | 2407 | 862 | JSON — fast writer fast named JSON | slower | yes | 91 |
| msgpack | 0.9.12 | 27.8 | 30.7 | 60.2 | 1212 | 770 | MessagePack | slower | yes | 91 |
| kotlinx-json | 1.12.0 | 27.8 | 60.7 | 88.8 | 2407 | 862 | JSON — compiler-generated kotlinx.serialization | slower | yes | 92 |

## In memory — 512 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| protobuf | 4.36.2 | 15.6 | 14.8 | 30.6 | 4128 | 697 | Protocol Buffers | fastest | yes | 90 |
| kotlinx-cbor | 1.12.0 | 30.7 | 28.9 | 61.6 | 4664 | 771 | CBOR | slower | yes | 92 |
| jackson-cbor | 2.23.0 | 27.5 | 47.5 | 75.5 | 4664 | 771 | CBOR — Jackson | slower | yes | 91 |
| msgpack | 0.9.12 | 44.0 | 41.2 | 85.3 | 4663 | 770 | MessagePack | slower | yes | 94 |
| moshi-codegen | 1.15.2 | 54.9 | 125 | 180 | 9363 | 862 | JSON — fast writer fast named JSON | slower | yes | 91 |
| kotlinx-json | 1.12.0 | 63.0 | 119 | 183 | 9363 | 862 | JSON — compiler-generated kotlinx.serialization | slower | yes | 93 |

## Stream call (side note)

| Library | Points | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|--------|------------|-----------|-------------------|---------------------------|
| protobuf | 8 | 19.1 | 16.9 | 36.4 | real |
| moshi-codegen | 8 | 14.4 | 21.4 | 36.9 | real |
| kotlinx-cbor | 8 | 23.9 | 24.5 | 48.5 | copied |
| kotlinx-json | 8 | 24.3 | 42.8 | 66.9 | real |
| jackson-cbor | 8 | 27.8 | 46.4 | 74.5 | real |
| msgpack | 8 | 36.3 | 55.4 | 92.3 | real |
| protobuf | 32 | 17.2 | 14.1 | 31.8 | real |
| moshi-codegen | 32 | 12.8 | 25.2 | 37.8 | real |
| kotlinx-cbor | 32 | 18.9 | 18.1 | 38.0 | copied |
| jackson-cbor | 32 | 21.3 | 35.5 | 56.6 | real |
| msgpack | 32 | 24.7 | 34.8 | 59.0 | real |
| kotlinx-json | 32 | 22.0 | 42.4 | 65.2 | real |
| protobuf | 128 | 10.6 | 9.02 | 19.8 | real |
| kotlinx-cbor | 128 | 16.3 | 18.5 | 34.9 | copied |
| jackson-cbor | 128 | 19.8 | 34.9 | 56.0 | real |
| msgpack | 128 | 25.6 | 33.8 | 60.5 | real |
| moshi-codegen | 128 | 20.6 | 39.9 | 60.8 | real |
| kotlinx-json | 128 | 25.9 | 53.1 | 78.7 | real |
| protobuf | 512 | 14.0 | 16.7 | 31.0 | real |
| kotlinx-cbor | 512 | 26.2 | 24.4 | 50.6 | copied |
| jackson-cbor | 512 | 18.0 | 34.0 | 51.6 | real |
| msgpack | 512 | 23.4 | 32.0 | 56.2 | real |
| kotlinx-json | 512 | 54.6 | 105 | 161 | real |
| moshi-codegen | 512 | 52.6 | 128 | 180 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each list length. Size is the first number we care about.

**8 numbers, memory** — not clearly slower: `moshi-codegen`, `protobuf`. Small gap: —. Time/size front: `moshi-codegen`, `protobuf`.

**32 numbers, memory** — not clearly slower: `protobuf`. Small gap: —. Time/size front: `protobuf`.

**128 numbers, memory** — not clearly slower: `protobuf`. Small gap: —. Time/size front: `protobuf`.

**512 numbers, memory** — not clearly slower: `protobuf`. Small gap: —. Time/size front: `protobuf`.

