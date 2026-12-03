# Experiment 9 results — c

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/c/logs/c/2026-12-03-153003.csv`
**Language:** c
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.14 | 0.18 | 0.33 | 61 | 76 | positional binary — no field names | fastest | yes | 93 |
| protobuf-wire | wire-v2 | 0.27 | 0.31 | 0.58 | 56 | 77 | Protocol Buffers — in-tree wire helper | slower | yes | 94 |
| mpack | 1.1.1 | 0.49 | 1.24 | 1.74 | 128 | 127 | MessagePack | slower | yes | 92 |
| yyjson | 0.10.0 | 1.52 | 1.03 | 2.57 | 171 | 141 | JSON — fast writer fast named JSON | slower | yes | 90 |
| cJSON | 1.7.19 | 3.77 | 2.34 | 6.13 | 172 | 141 | JSON — common C library | slower | yes | 90 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| protobuf-wire | wire-v2 | 0.48 | 0.39 | 0.88 | 356 | 270 | Protocol Buffers — in-tree wire helper | fastest | yes | 91 |
| gld-kiln | 0.2.1 | 0.43 | 0.71 | 1.14 | 424 | 290 | positional binary — no field names | slower | yes | 89 |
| mpack | 1.1.1 | 0.59 | 1.47 | 2.06 | 334 | 264 | MessagePack | slower | yes | 90 |
| yyjson | 0.10.0 | 1.49 | 2.33 | 3.83 | 399 | 276 | JSON — fast writer fast named JSON | slower | yes | 87 |
| cJSON | 1.7.19 | 3.87 | 4.79 | 8.69 | 399 | 276 | JSON — common C library | slower | yes | 85 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 0.22 | 0.26 | 0.48 | 1068 | 1082 | positional binary — no field names | fastest | yes | 83 |
| protobuf-wire | wire-v2 | 0.39 | 0.50 | 0.89 | 1181 | 1139 | Protocol Buffers — in-tree wire helper | slower | yes | 81 |
| mpack | 1.1.1 | 0.86 | 2.11 | 2.99 | 1207 | 1166 | MessagePack | slower | yes | 88 |
| yyjson | 0.10.0 | 5.56 | 4.43 | 9.99 | 2409 | 1324 | JSON — fast writer fast named JSON | slower | yes | 86 |
| cJSON | 1.7.19 | 100 | 25.3 | 126 | 2446 | 1345 | JSON — common C library | slower | yes | 87 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| yyjson | 1 | 1.07 | 0.68 | 1.75 | real |
| yyjson | 1 | 1.05 | 1.72 | 2.77 | real |
| yyjson | 1 | 4.67 | 3.71 | 8.38 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `protobuf-wire`.

**sample E (words), N = 1, memory** — not clearly slower: `protobuf-wire`. Small gap: —. Time/size front: `protobuf-wire`, `mpack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`.

