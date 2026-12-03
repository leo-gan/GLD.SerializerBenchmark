# When is JSON too big for a sensor?

**Question:** As a list of sensor numbers grows, when does JSON no longer fit a small radio packet?
**Date:** 2026-12-03
**Sample:** `telemetry`, one record, list lengths [8, 32, 128, 512] · [`sample.json`](sample.json)
**Settings:** [`experiment.yaml`](experiment.yaml)
**Machine-readable file:** [`results.json`](results.json)

Times in two languages are **not** one contest. **Size** is the first number on this curve. We mark two example packet sizes: **128 bytes** and **512 bytes**. Your radio may differ.

We do not name a single winner. Groups are separate for each list length.

## Size curve (in memory)

Bytes written. Lower is smaller. Marks: 128 B, 512 B.

### rust

| Library | 8 nums | 32 nums | 128 nums | 512 nums | vs 128 / 512 at 512 nums | Role |
|---------|--------|--------|--------|--------|--------------------------|------|
| gld-kiln | 107 | 302 | 1066 | 4143 | >128, >512 | positional binary — no field names |
| postcard | 91 | 286 | 1051 | 4128 | >128, >512 | postcard — compact Rust |
| prost | 94 | 290 | 1054 | 4131 | >128, >512 | Protocol Buffers |
| rmp-serde | 135 | 356 | 1216 | 4677 | >128, >512 | MessagePack |
| ciborium | 135 | 355 | 1215 | 4677 | >128, >512 | CBOR |
| sonic-rs | 234 | 672 | 2420 | 9415 | >128, >512 | JSON — fast writer fast named JSON |
| serde_json | 234 | 672 | 2420 | 9415 | >128, >512 | JSON — usual Rust library |

### c

| Library | 8 nums | 32 nums | 128 nums | 512 nums | vs 128 / 512 at 512 nums | Role |
|---------|--------|--------|--------|--------|--------------------------|------|
| gld-kiln | 112 | 300 | 1074 | 4143 | >128, >512 | positional binary — no field names |
| nanopb | 105 | 317 | 1187 | 4640 | >128, >512 | Protocol Buffers — nanopb (read the C page before quoting) |
| protobuf-wire | 105 | 317 | 1187 | 4640 | >128, >512 | Protocol Buffers — in-tree wire helper |
| mpack | 129 | 343 | 1213 | 4666 | >128, >512 | MessagePack |
| tinycbor | 129 | 342 | 1212 | 4666 | >128, >512 | CBOR — Intel tinycbor |
| qcbor | 129 | 342 | 1212 | 4666 | >128, >512 | CBOR — small-device writer |
| yyjson | 226 | 661 | 2418 | 9371 | >128, >512 | JSON — fast writer fast named JSON |
| zcbor | 132 | 344 | 1214 | 4667 | >128, >512 | CBOR — structured (zcbor) |
| cJSON | 226 | 667 | 2448 | 9482 | >128, >512 | JSON — common C library |

### kotlin

| Library | 8 nums | 32 nums | 128 nums | 512 nums | vs 128 / 512 at 512 nums | Role |
|---------|--------|--------|--------|--------|--------------------------|------|
| moshi-codegen | 220 | 663 | 2407 | 9363 | >128, >512 | JSON — fast writer fast named JSON |
| protobuf | 94 | 291 | 1061 | 4128 | >128, >512 | Protocol Buffers |
| kotlinx-cbor | 127 | 347 | 1213 | 4664 | >128, >512 | CBOR |
| kotlinx-json | 220 | 663 | 2407 | 9363 | >128, >512 | JSON — compiler-generated kotlinx.serialization |
| jackson-cbor | 125 | 346 | 1212 | 4664 | >128, >512 | CBOR — Jackson |
| msgpack | 124 | 346 | 1212 | 4663 | >128, >512 | MessagePack |

### php

| Library | 8 nums | 32 nums | 128 nums | 512 nums | vs 128 / 512 at 512 nums | Role |
|---------|--------|--------|--------|--------|--------------------------|------|
| json | 217 | 654 | 2406 | 9380 | >128, >512 | JSON — stdlib |
| rybakit-msgpack | 121 | 339 | 1203 | 4659 | >128, >512 | MessagePack |
| cbor | 121 | 338 | 1202 | 4659 | >128, >512 | CBOR |
| protobuf | 91 | 284 | 1052 | 4124 | >128, >512 | Protocol Buffers |

### zig

| Library | 8 nums | 32 nums | 128 nums | 512 nums | vs 128 / 512 at 512 nums | Role |
|---------|--------|--------|--------|--------|--------------------------|------|
| comptime-bin | 107 | 303 | 1073 | 4140 | >128, >512 | comptime packed |
| flatbuffers | 156 | 348 | 1124 | 4188 | >128, >512 | FlatBuffers |
| serde.msgpack | 124 | 346 | 1212 | 4663 | >128, >512 | MessagePack |
| protobuf | 94 | 291 | 1061 | 4128 | >128, >512 | Protocol Buffers |
| serde.json | 220 | 663 | 2407 | 9363 | >128, >512 | JSON — serde.zig |
| std.json | 220 | 663 | 2407 | 9363 | >128, >512 | JSON — stdlib |
| gld-kiln | 107 | 303 | 1073 | 4140 | >128, >512 | positional binary — no field names |
| capnproto | 152 | 344 | 1120 | 4184 | >128, >512 | Cap’n Proto |

### mojo

| Library | 8 nums | 32 nums | 128 nums | 512 nums | vs 128 / 512 at 512 nums | Role |
|---------|--------|--------|--------|--------|--------------------------|------|
| gld-kiln | 107 | 303 | 1073 | 4140 | >128, >512 | positional binary — no field names |
| gld-avro | 92 | 288 | 1059 | 4126 | >128, >512 | Avro |
| gld-protobuf | 94 | 291 | 1061 | 4128 | >128, >512 | Protocol Buffers |
| gld-cbor | 124 | 345 | 1211 | 4663 | >128, >512 | CBOR |
| gld-json | 177 | 486 | 1716 | 6621 | >128, >512 | JSON — gld-json |
| gld-flatbuffers | 160 | 352 | 1128 | 4192 | >128, >512 | FlatBuffers |
| EmberJson | 220 | 663 | 2407 | 9363 | >128, >512 | JSON — EmberJson |
| ehsanmok-json | 220 | 663 | 2407 | 9363 | >128, >512 | JSON — ehsanmok/json |
| mojo-toml | 227 | 694 | 2534 | 9874 | >128, >512 | TOML |

## Time and groups, by list length

Write + read middle values in microseconds. Lower is better **inside that language**.

### rust

**8 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.66 | 107 | fastest |
| postcard | 0.79 | 91 | slower |
| prost | 0.88 | 94 | slower |
| rmp-serde | 1.43 | 135 | slower |
| ciborium | 2.40 | 135 | slower |
| sonic-rs | 2.56 | 234 | slower |
| serde_json | 2.56 | 234 | slower |

**32 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.65 | 302 | fastest |
| postcard | 0.88 | 286 | slower |
| prost | 1.15 | 290 | slower |
| rmp-serde | 1.68 | 356 | slower |
| ciborium | 2.99 | 355 | slower |
| sonic-rs | 3.79 | 672 | slower |
| serde_json | 3.85 | 672 | slower |

**128 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.70 | 1066 | fastest |
| postcard | 1.16 | 1051 | slower |
| prost | 1.68 | 1054 | slower |
| rmp-serde | 2.20 | 1216 | slower |
| ciborium | 4.63 | 1215 | slower |
| serde_json | 8.79 | 2420 | slower |
| sonic-rs | 9.11 | 2420 | slower |

**512 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.94 | 4143 | fastest |
| postcard | 2.05 | 4128 | slower |
| prost | 2.83 | 4131 | slower |
| rmp-serde | 3.93 | 4677 | slower |
| ciborium | 11.6 | 4677 | slower |
| serde_json | 26.9 | 9415 | slower |
| sonic-rs | 27.9 | 9415 | slower |

### c

**8 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.38 | 112 | fastest |
| nanopb | 0.46 | 105 | slower |
| protobuf-wire | 0.49 | 105 | slower |
| mpack | 1.45 | 129 | slower |
| tinycbor | 2.07 | 129 | slower |
| qcbor | 2.52 | 129 | slower |
| yyjson | 2.53 | 226 | slower |
| zcbor | 2.94 | 132 | slower |
| cJSON | 11.3 | 226 | slower |

**32 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.40 | 300 | fastest |
| protobuf-wire | 0.58 | 317 | slower |
| nanopb | 0.58 | 317 | slower |
| mpack | 1.92 | 343 | slower |
| yyjson | 4.25 | 661 | slower |
| tinycbor | 7.25 | 342 | slower |
| qcbor | 7.98 | 342 | slower |
| zcbor | 8.60 | 344 | slower |
| cJSON | 32.6 | 667 | slower |

**128 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.52 | 1074 | fastest |
| nanopb | 0.86 | 1187 | slower |
| protobuf-wire | 0.86 | 1187 | slower |
| mpack | 2.93 | 1213 | slower |
| yyjson | 9.65 | 2418 | slower |
| tinycbor | 76.9 | 1212 | slower |
| qcbor | 79.1 | 1212 | slower |
| zcbor | 83.7 | 1214 | slower |
| cJSON | 118 | 2448 | slower |

**512 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.84 | 4143 | fastest |
| protobuf-wire | 1.85 | 4640 | slower |
| nanopb | 2.09 | 4640 | slower |
| mpack | 7.36 | 4666 | slower |
| yyjson | 30.7 | 9371 | slower |
| cJSON | 559 | 9482 | slower |
| tinycbor | 1186 | 4666 | slower |
| qcbor | 1188 | 4666 | slower |
| zcbor | 1246 | 4667 | slower |

### kotlin

**8 numbers** — not clearly slower: `moshi-codegen`, `protobuf`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| moshi-codegen | 48.7 | 220 | fastest |
| protobuf | 59.0 | 94 | similar |
| kotlinx-cbor | 86.1 | 127 | slower |
| kotlinx-json | 115 | 220 | slower |
| jackson-cbor | 129 | 125 | slower |
| msgpack | 145 | 124 | slower |

**32 numbers** — not clearly slower: `protobuf`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| protobuf | 37.0 | 291 | fastest |
| moshi-codegen | 49.5 | 663 | slower |
| kotlinx-cbor | 61.9 | 347 | slower |
| jackson-cbor | 91.5 | 346 | slower |
| kotlinx-json | 100 | 663 | slower |
| msgpack | 103 | 346 | slower |

**128 numbers** — not clearly slower: `protobuf`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| protobuf | 26.8 | 1061 | fastest |
| kotlinx-cbor | 36.3 | 1213 | slower |
| jackson-cbor | 57.7 | 1212 | slower |
| moshi-codegen | 59.1 | 2407 | slower |
| msgpack | 60.2 | 1212 | slower |
| kotlinx-json | 88.8 | 2407 | slower |

**512 numbers** — not clearly slower: `protobuf`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| protobuf | 30.6 | 4128 | fastest |
| kotlinx-cbor | 61.6 | 4664 | slower |
| jackson-cbor | 75.5 | 4664 | slower |
| msgpack | 85.3 | 4663 | slower |
| moshi-codegen | 180 | 9363 | slower |
| kotlinx-json | 183 | 9363 | slower |

### php

**8 numbers** — not clearly slower: `json`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| json | 7.74 | 217 | fastest |
| rybakit-msgpack | 10.9 | 121 | slower |
| cbor | 54.5 | 121 | slower |
| protobuf | 65.7 | 91 | slower |

**32 numbers** — not clearly slower: `rybakit-msgpack`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| rybakit-msgpack | 19.2 | 339 | fastest |
| json | 22.9 | 654 | slower |
| cbor | 94.7 | 338 | slower |
| protobuf | 107 | 284 | slower |

**128 numbers** — not clearly slower: `rybakit-msgpack`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| rybakit-msgpack | 53.2 | 1203 | fastest |
| json | 83.8 | 2406 | slower |
| cbor | 264 | 1202 | slower |
| protobuf | 284 | 1052 | slower |

**512 numbers** — not clearly slower: `rybakit-msgpack`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| rybakit-msgpack | 174 | 4659 | fastest |
| json | 323 | 9380 | slower |
| cbor | 912 | 4659 | slower |
| protobuf | 947 | 4124 | slower |

### zig

**8 numbers** — not clearly slower: `comptime-bin`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| comptime-bin | 0.34 | 107 | fastest |
| flatbuffers | 0.56 | 156 | slower |
| serde.msgpack | 0.62 | 124 | slower |
| protobuf | 0.82 | 94 | slower |
| serde.json | 1.44 | 220 | slower |
| std.json | 1.85 | 220 | slower |
| gld-kiln | 7.21 | 107 | slower |
| capnproto | 7.46 | 152 | slower |

**32 numbers** — not clearly slower: `comptime-bin`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| comptime-bin | 0.40 | 303 | fastest |
| flatbuffers | 0.74 | 348 | slower |
| serde.msgpack | 0.88 | 346 | slower |
| protobuf | 1.40 | 291 | slower |
| serde.json | 3.48 | 663 | slower |
| std.json | 4.01 | 663 | slower |
| gld-kiln | 7.43 | 303 | slower |
| capnproto | 8.76 | 344 | slower |

**128 numbers** — not clearly slower: `comptime-bin`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| comptime-bin | 0.61 | 1073 | fastest |
| flatbuffers | 0.94 | 1124 | slower |
| serde.msgpack | 1.42 | 1212 | slower |
| protobuf | 2.56 | 1061 | slower |
| gld-kiln | 7.75 | 1073 | slower |
| serde.json | 11.1 | 2407 | slower |
| capnproto | 11.3 | 1120 | slower |
| std.json | 12.8 | 2407 | slower |

**512 numbers** — not clearly slower: `comptime-bin`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| comptime-bin | 1.10 | 4140 | fastest |
| serde.msgpack | 3.54 | 4663 | slower |
| flatbuffers | 6.45 | 4188 | slower |
| protobuf | 7.11 | 4128 | slower |
| gld-kiln | 9.09 | 4140 | slower |
| capnproto | 19.2 | 4184 | slower |
| serde.json | 42.3 | 9363 | slower |
| std.json | 47.4 | 9363 | slower |

### mojo

**8 numbers** — not clearly slower: `gld-kiln`, `gld-avro`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 2.03 | 107 | fastest |
| gld-avro | 2.28 | 92 | similar |
| gld-protobuf | 3.46 | 94 | slower |
| gld-cbor | 3.51 | 124 | slower |
| gld-json | 4.78 | 177 | slower |
| gld-flatbuffers | 5.30 | 160 | slower |
| EmberJson | 7.62 | 220 | slower |
| ehsanmok-json | 15.2 | 220 | slower |
| mojo-toml | 39.9 | 227 | slower |

**32 numbers** — not clearly slower: `gld-kiln`. Small gap: `gld-avro`.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.68 | 303 | fastest |
| gld-avro | 2.49 | 288 | close |
| gld-protobuf | 2.99 | 291 | slower |
| gld-cbor | 3.48 | 345 | slower |
| gld-flatbuffers | 4.23 | 352 | slower |
| gld-json | 5.11 | 486 | slower |
| EmberJson | 8.21 | 663 | slower |
| ehsanmok-json | 18.8 | 663 | slower |
| mojo-toml | 70.4 | 694 | slower |

**128 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 3.02 | 1073 | fastest |
| gld-avro | 4.52 | 1059 | slower |
| gld-protobuf | 5.15 | 1061 | slower |
| gld-cbor | 7.31 | 1211 | slower |
| gld-flatbuffers | 7.70 | 1128 | slower |
| gld-json | 13.3 | 1716 | slower |
| EmberJson | 18.7 | 2407 | slower |
| ehsanmok-json | 48.4 | 2407 | slower |
| mojo-toml | 228 | 2534 | slower |

**512 numbers** — not clearly slower: `gld-kiln`. Small gap: —.

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 3.30 | 4140 | fastest |
| gld-protobuf | 6.79 | 4128 | slower |
| gld-flatbuffers | 9.73 | 4192 | slower |
| gld-avro | 10.4 | 4126 | slower |
| gld-cbor | 18.5 | 4663 | slower |
| gld-json | 36.3 | 6621 | slower |
| EmberJson | 49.9 | 9363 | slower |
| ehsanmok-json | 145 | 9363 | slower |
| mojo-toml | 809 | 9874 | slower |

## What we saw

Read the **Rust** size curve. C sizes do **not** grow with the list, so C cannot answer this question on this machine.

In Rust, JSON is 234 bytes at 8 numbers (already over a 128-byte packet) and 672 bytes at 32 numbers (over a 512-byte packet). `postcard` and `prost` stay about half that size. They still fit a 512-byte packet at 32 numbers (about 286–290 bytes) and overflow it at 128 numbers (about 1051 bytes). MessagePack and CBOR sit between JSON and postcard.

C rows stay near 320–670 bytes at every list length. That is not a growing list of numbers on the wire. Do not quote those C sizes as a device answer.

## What this page is not

- It is not a ranking of languages.
- It is not the size of the library in flash memory.
- It is not battery use, and it is not a promise that your radio uses 128 or 512 bytes.
- C `nanopb` and `protobuf-wire` are not a full generated Google pack.

