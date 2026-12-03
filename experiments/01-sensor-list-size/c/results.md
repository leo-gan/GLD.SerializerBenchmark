# Experiment 4 results — c

**Date:** 2026-12-03
**Raw file:** `experiments/01-sensor-list-size/c/logs/c/2026-12-03-152942.csv`
**Language:** c
**Sample:** one sensor record (`telemetry`), list lengths 8, 32, 128, 512
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — 8 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.16 | 0.21 | 0.38 | 112 | 706 | positional binary — no field names | fastest | yes | 93 |
| nanopb | 0.4.93 | 0.21 | 0.25 | 0.46 | 105 | 741 | Protocol Buffers — nanopb (read the C page before quoting) | slower | yes | 99 |
| protobuf-wire | wire-v2 | 0.23 | 0.26 | 0.49 | 105 | 741 | Protocol Buffers — in-tree wire helper | slower | yes | 96 |
| mpack | 1.1.1 | 0.42 | 1.03 | 1.45 | 129 | 768 | MessagePack | slower | yes | 91 |
| tinycbor | 0.6.1 | 0.52 | 1.55 | 2.07 | 129 | 766 | CBOR — Intel tinycbor | slower | yes | 92 |
| qcbor | 1.7.0 | 0.92 | 1.54 | 2.52 | 129 | 766 | CBOR — small-device writer | slower | yes | 93 |
| yyjson | 0.10.0 | 1.41 | 1.12 | 2.53 | 226 | 865 | JSON — fast writer fast named JSON | slower | yes | 93 |
| zcbor | 0.9 | 0.64 | 2.31 | 2.94 | 132 | 768 | CBOR — structured (zcbor) | slower | yes | 95 |
| cJSON | 1.7.19 | 8.29 | 3.06 | 11.3 | 226 | 874 | JSON — common C library | slower | yes | 94 |

## In memory — 32 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.18 | 0.22 | 0.40 | 300 | 706 | positional binary — no field names | fastest | yes | 95 |
| protobuf-wire | wire-v2 | 0.25 | 0.33 | 0.58 | 317 | 741 | Protocol Buffers — in-tree wire helper | slower | yes | 97 |
| nanopb | 0.4.93 | 0.26 | 0.32 | 0.58 | 317 | 741 | Protocol Buffers — nanopb (read the C page before quoting) | slower | yes | 95 |
| mpack | 1.1.1 | 0.54 | 1.36 | 1.92 | 343 | 768 | MessagePack | slower | yes | 98 |
| yyjson | 0.10.0 | 2.25 | 2.02 | 4.25 | 661 | 865 | JSON — fast writer fast named JSON | slower | yes | 90 |
| tinycbor | 0.6.1 | 0.70 | 6.56 | 7.25 | 342 | 766 | CBOR — Intel tinycbor | slower | yes | 91 |
| qcbor | 1.7.0 | 1.45 | 6.56 | 7.98 | 342 | 766 | CBOR — small-device writer | slower | yes | 89 |
| zcbor | 0.9 | 0.83 | 7.75 | 8.60 | 344 | 768 | CBOR — structured (zcbor) | slower | yes | 89 |
| cJSON | 1.7.19 | 25.9 | 6.76 | 32.6 | 667 | 874 | JSON — common C library | slower | yes | 91 |

## In memory — 128 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.23 | 0.28 | 0.52 | 1074 | 706 | positional binary — no field names | fastest | yes | 91 |
| nanopb | 0.4.93 | 0.35 | 0.49 | 0.86 | 1187 | 741 | Protocol Buffers — nanopb (read the C page before quoting) | slower | yes | 80 |
| protobuf-wire | wire-v2 | 0.35 | 0.50 | 0.86 | 1187 | 741 | Protocol Buffers — in-tree wire helper | slower | yes | 89 |
| mpack | 1.1.1 | 0.83 | 2.08 | 2.93 | 1213 | 768 | MessagePack | slower | yes | 91 |
| yyjson | 0.10.0 | 5.33 | 4.33 | 9.65 | 2418 | 865 | JSON — fast writer fast named JSON | slower | yes | 89 |
| tinycbor | 0.6.1 | 1.30 | 75.6 | 76.9 | 1212 | 766 | CBOR — Intel tinycbor | slower | yes | 92 |
| qcbor | 1.7.0 | 3.12 | 76.1 | 79.1 | 1212 | 766 | CBOR — small-device writer | slower | yes | 87 |
| zcbor | 0.9 | 1.50 | 82.2 | 83.7 | 1214 | 768 | CBOR — structured (zcbor) | slower | yes | 83 |
| cJSON | 1.7.19 | 93.5 | 24.2 | 118 | 2448 | 874 | JSON — common C library | slower | yes | 95 |

## In memory — 512 numbers in the list

Times are middle values in microseconds (µs). Lower time is better **inside this language**. Size is the first number we care about on this curve.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.37 | 0.46 | 0.84 | 4143 | 706 | positional binary — no field names | fastest | yes | 92 |
| protobuf-wire | wire-v2 | 0.67 | 1.17 | 1.85 | 4640 | 741 | Protocol Buffers — in-tree wire helper | slower | yes | 92 |
| nanopb | 0.4.93 | 0.80 | 1.22 | 2.09 | 4640 | 741 | Protocol Buffers — nanopb (read the C page before quoting) | slower | yes | 96 |
| mpack | 1.1.1 | 1.97 | 5.39 | 7.36 | 4666 | 768 | MessagePack | slower | yes | 94 |
| yyjson | 0.10.0 | 17.1 | 13.6 | 30.7 | 9371 | 865 | JSON — fast writer fast named JSON | slower | yes | 95 |
| cJSON | 1.7.19 | 363 | 196 | 559 | 9482 | 874 | JSON — common C library | slower | yes | 91 |
| tinycbor | 0.6.1 | 3.76 | 1182 | 1186 | 4666 | 766 | CBOR — Intel tinycbor | slower | yes | 88 |
| qcbor | 1.7.0 | 9.97 | 1178 | 1188 | 4666 | 766 | CBOR — small-device writer | slower | yes | 88 |
| zcbor | 0.9 | 4.12 | 1241 | 1246 | 4667 | 768 | CBOR — structured (zcbor) | slower | yes | 81 |

## Stream call (side note)

| Library | Points | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|--------|------------|-----------|-------------------|---------------------------|
| yyjson | 8 | 0.90 | 0.68 | 1.59 | real |
| yyjson | 32 | 1.53 | 1.18 | 2.70 | real |
| yyjson | 128 | 4.48 | 3.56 | 8.06 | real |
| yyjson | 512 | 16.0 | 11.8 | 27.8 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each list length. Size is the first number we care about.

**8 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `nanopb`.

**32 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`.

**128 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`.

**512 numbers, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`.

