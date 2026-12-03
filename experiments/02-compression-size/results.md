# Does squeezing the bytes make JSON small enough?

**Question:** After gzip or zstd, does JSON stay larger than a dense binary format?
**Date:** 2026-12-03
**Sample:** `['strings', 'telemetry', 'message']`, 1 record(s) per write · [`sample.json`](sample.json)
**Settings:** [`experiment.yaml`](experiment.yaml)
**Machine-readable file:** [`results.json`](results.json)

Times in two languages are **not** one contest. Named JSON only. A rank that flips when the sample or the stall rule changes was never a fact about the libraries.

## Does the fastest named-JSON library stay the same? (N = 1)

| Language | A order | B flat | C sensor | D event | E words | Same as A? | Full table |
|----------|---------|--------|----------|---------|---------|------------|------------|
| python | — | msgspec-msgpack | msgspec-msgpack | — | msgspec-msgpack | no | [python/results.md](python/results.md) |
| go | — | gld-kiln | gld-kiln | — | gld-kiln | no | [go/results.md](go/results.md) |
| java | — | gld-kiln | gld-kiln | — | gld-kiln | no | [java/results.md](java/results.md) |
| kotlin | — | protobuf | protobuf | — | moshi-codegen | no | [kotlin/results.md](kotlin/results.md) |
| php | — | json | rybakit-msgpack | — | json | no | [php/results.md](php/results.md) |
| javascript | — | JSON.stringify | gld-kiln | — | JSON.stringify | no | [javascript/results.md](javascript/results.md) |
| rust | — | gld-kiln | gld-kiln | — | gld-kiln | no | [rust/results.md](rust/results.md) |
| c | — | gld-kiln | gld-kiln | — | protobuf-wire | no | [c/results.md](c/results.md) |
| cpp | — | gld-kiln | gld-kiln | — | gld-kiln | no | [cpp/results.md](cpp/results.md) |
| csharp | — | gld-kiln | gld-kiln | — | gld-kiln | no | [csharp/results.md](csharp/results.md) |
| swift | — | gld-kiln | gld-kiln | — | gld-kiln | no | [swift/results.md](swift/results.md) |
| zig | — | comptime-bin | comptime-bin | — | comptime-bin | no | [zig/results.md](zig/results.md) |
| mojo | — | gld-kiln | gld-kiln | — | gld-kiln | no | [mojo/results.md](mojo/results.md) |
| fortran | — | custom-binary | custom-binary | — | custom-binary | no | [fortran/results.md](fortran/results.md) |

## Does the fastest stay the same at 100 records?

| Language | Sample | Fastest at 1 | Fastest at 100 | Same? |
|----------|--------|--------------|----------------|-------|
| python | B (flat) | msgspec-msgpack | — | no |
| python | C (sensor) | msgspec-msgpack | — | no |
| python | E (words) | msgspec-msgpack | — | no |
| go | B (flat) | gld-kiln | — | no |
| go | C (sensor) | gld-kiln | — | no |
| go | E (words) | gld-kiln | — | no |
| java | B (flat) | gld-kiln | — | no |
| java | C (sensor) | gld-kiln | — | no |
| java | E (words) | gld-kiln | — | no |
| kotlin | B (flat) | protobuf | — | no |
| kotlin | C (sensor) | protobuf | — | no |
| kotlin | E (words) | moshi-codegen | — | no |
| php | B (flat) | json | — | no |
| php | C (sensor) | rybakit-msgpack | — | no |
| php | E (words) | json | — | no |
| javascript | B (flat) | JSON.stringify | — | no |
| javascript | C (sensor) | gld-kiln | — | no |
| javascript | E (words) | JSON.stringify | — | no |
| rust | B (flat) | gld-kiln | — | no |
| rust | C (sensor) | gld-kiln | — | no |
| rust | E (words) | gld-kiln | — | no |
| c | B (flat) | gld-kiln | — | no |
| c | C (sensor) | gld-kiln | — | no |
| c | E (words) | protobuf-wire | — | no |
| cpp | B (flat) | gld-kiln | — | no |
| cpp | C (sensor) | gld-kiln | — | no |
| cpp | E (words) | gld-kiln | — | no |
| csharp | B (flat) | gld-kiln | — | no |
| csharp | C (sensor) | gld-kiln | — | no |
| csharp | E (words) | gld-kiln | — | no |
| swift | B (flat) | gld-kiln | — | no |
| swift | C (sensor) | gld-kiln | — | no |
| swift | E (words) | gld-kiln | — | no |
| zig | B (flat) | comptime-bin | — | no |
| zig | C (sensor) | comptime-bin | — | no |
| zig | E (words) | comptime-bin | — | no |
| mojo | B (flat) | gld-kiln | — | no |
| mojo | C (sensor) | gld-kiln | — | no |
| mojo | E (words) | gld-kiln | — | no |
| fortran | B (flat) | custom-binary | — | no |
| fortran | C (sensor) | custom-binary | — | no |
| fortran | E (words) | custom-binary | — | no |

## One order (n=1) — not clearly slower

| Language | Status | Not clearly slower | Small gap |
|----------|--------|--------------------|-----------|
| python | ok | — | — |
| go | ok | — | — |
| java | ok | — | — |
| kotlin | ok | — | — |
| php | ok | — | — |
| javascript | ok | — | — |
| rust | ok | — | — |
| c | ok | — | — |
| cpp | ok | — | — |
| csharp | ok | — | — |
| swift | ok | — | — |
| zig | ok | — | — |
| mojo | ok | — | — |
| fortran | ok | — | — |

## In memory, by language and sample

### python

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| msgspec-msgpack | 2.55 | 52 | fastest |
| orjson | 3.69 | 168 | slower |
| protobuf | 5.44 | 50 | slower |
| gld-kiln | 6.30 | 57 | slower |
| json | 17.3 | 168 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| msgspec-msgpack | 4.32 | 339 | fastest |
| orjson | 5.08 | 410 | slower |
| protobuf | 7.24 | 367 | slower |
| gld-kiln | 14.0 | 435 | slower |
| json | 19.3 | 410 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| msgspec-msgpack | 7.75 | 1190 | fastest |
| orjson | 11.2 | 2407 | slower |
| protobuf | 11.9 | 1061 | slower |
| gld-kiln | 12.6 | 1073 | slower |
| json | 90.2 | 2407 | slower |

### go

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.63 | 57 | fastest |
| protobuf | 2.28 | 50 | slower |
| goccy/go-json | 2.90 | 168 | slower |
| vmihailenco/msgpack | 3.43 | 128 | slower |
| encoding/json | 4.46 | 168 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.25 | 436 | fastest |
| goccy/go-json | 3.20 | 411 | slower |
| vmihailenco/msgpack | 3.43 | 346 | slower |
| protobuf | 3.48 | 368 | slower |
| encoding/json | 5.20 | 411 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.11 | 1073 | fastest |
| protobuf | 3.20 | 1061 | slower |
| vmihailenco/msgpack | 10.6 | 1212 | slower |
| goccy/go-json | 22.1 | 2407 | slower |
| encoding/json | 28.0 | 2407 | slower |

### java

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 14.0 | 57 | fastest |
| jsoniter | 31.1 | 150 | slower |
| protobuf | 37.2 | 50 | slower |
| jackson | 61.5 | 158 | slower |
| msgpack | 65.2 | 114 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 21.8 | 436 | fastest |
| jsoniter | 41.1 | 411 | slower |
| jackson | 69.8 | 411 | slower |
| protobuf | 71.3 | 368 | slower |
| msgpack | 95.0 | 346 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 24.3 | 1073 | fastest |
| jsoniter | 64.6 | 1328 | slower |
| msgpack | 94.1 | 1212 | slower |
| protobuf | 99.8 | 1061 | slower |
| jackson | 157 | 2407 | slower |

### kotlin

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| protobuf | 18.9 | 50 | fastest |
| moshi-codegen | 21.0 | 158 | similar |
| msgpack | 74.1 | 114 | slower |
| jackson | 74.4 | 158 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| moshi-codegen | 40.9 | 411 | fastest |
| protobuf | 44.6 | 368 | similar |
| jackson | 110 | 411 | slower |
| msgpack | 119 | 346 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| protobuf | 70.6 | 1061 | fastest |
| moshi-codegen | 102 | 2407 | slower |
| msgpack | 139 | 1212 | slower |
| jackson | 214 | 2407 | slower |

### php

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| json | 3.28 | 168 | fastest |
| rybakit-msgpack | 9.84 | 126 | slower |
| protobuf | 54.7 | 54 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| json | 3.71 | 326 | fastest |
| rybakit-msgpack | 13.4 | 261 | slower |
| protobuf | 125 | 283 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| rybakit-msgpack | 53.1 | 1203 | fastest |
| json | 88.2 | 2406 | slower |
| protobuf | 294 | 1052 | slower |

### javascript

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| JSON.stringify | 6.17 | 168 | fastest |
| gld-kiln | 6.19 | 57 | similar |
| msgpackr | 16.0 | 126 | slower |
| protobuf-es | 19.5 | 50 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| JSON.stringify | 8.05 | 411 | fastest |
| gld-kiln | 8.14 | 436 | close |
| msgpackr | 13.5 | 348 | slower |
| protobuf-es | 19.4 | 368 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 10.0 | 1073 | fastest |
| msgpackr | 18.0 | 1214 | slower |
| JSON.stringify | 24.1 | 2407 | slower |
| protobuf-es | 30.7 | 1061 | slower |

### rust

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.41 | 60 | fastest |
| prost | 0.64 | 55 | slower |
| rmp-serde | 1.56 | 136 | slower |
| sonic-rs | 2.01 | 182 | slower |
| serde_json | 2.08 | 182 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.30 | 403 | fastest |
| rmp-serde | 2.64 | 322 | slower |
| sonic-rs | 2.77 | 390 | slower |
| prost | 2.82 | 335 | slower |
| serde_json | 3.63 | 390 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.70 | 1066 | fastest |
| prost | 1.63 | 1054 | slower |
| rmp-serde | 2.19 | 1216 | slower |
| serde_json | 9.03 | 2420 | slower |
| sonic-rs | 9.19 | 2420 | slower |

### c

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.33 | 61 | fastest |
| protobuf-wire | 0.58 | 56 | slower |
| mpack | 1.74 | 128 | slower |
| yyjson | 2.57 | 171 | slower |
| cJSON | 6.13 | 172 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| protobuf-wire | 0.88 | 356 | fastest |
| gld-kiln | 1.14 | 424 | slower |
| mpack | 2.06 | 334 | slower |
| yyjson | 3.83 | 399 | slower |
| cJSON | 8.69 | 399 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.48 | 1068 | fastest |
| protobuf-wire | 0.89 | 1181 | slower |
| mpack | 2.99 | 1207 | slower |
| yyjson | 9.99 | 2409 | slower |
| cJSON | 126 | 2446 | slower |

### cpp

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 0.60 | 57 | fastest |
| protobuf-wire | 1.14 | 50 | slower |
| msgpack | 2.23 | 124 | slower |
| simdjson | 4.57 | 168 | slower |
| nlohmann_json | 6.36 | 168 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.46 | 435 | fastest |
| protobuf-wire | 1.92 | 367 | slower |
| msgpack | 2.27 | 345 | slower |
| simdjson | 6.29 | 410 | slower |
| nlohmann_json | 7.98 | 410 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.45 | 1067 | fastest |
| msgpack | 5.19 | 1206 | slower |
| protobuf-wire | 5.97 | 1180 | slower |
| simdjson | 20.9 | 2400 | slower |
| nlohmann_json | 39.8 | 2400 | slower |

### csharp

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 5.19 | 57 | fastest |
| SpanJson | 8.36 | 157 | slower |
| Google.Protobuf | 9.06 | 50 | slower |
| System.Text.Json | 14.1 | 157 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 9.28 | 435 | fastest |
| Google.Protobuf | 17.2 | 367 | slower |
| SpanJson | 20.4 | 410 | slower |
| System.Text.Json | 29.0 | 410 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 7.66 | 1073 | fastest |
| Google.Protobuf | 17.5 | 1061 | slower |
| System.Text.Json | 97.7 | 2407 | slower |
| SpanJson | 99.3 | 2407 | slower |

### swift

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 2.21 | 57 | fastest |
| SwiftProtobuf | 4.54 | 50 | slower |
| IkigaJSON | 21.8 | 168 | slower |
| Foundation.JSONEncoder | 22.4 | 168 | slower |
| SwiftMsgpack | 28.2 | 124 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 4.09 | 436 | fastest |
| SwiftProtobuf | 5.85 | 368 | slower |
| IkigaJSON | 36.0 | 411 | slower |
| Foundation.JSONEncoder | 39.6 | 411 | slower |
| SwiftMsgpack | 59.4 | 346 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 4.19 | 1073 | fastest |
| SwiftProtobuf | 8.52 | 1061 | slower |
| IkigaJSON | 136 | 2407 | slower |
| Foundation.JSONEncoder | 148 | 2407 | slower |
| SwiftMsgpack | 182 | 1212 | slower |

### zig

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| comptime-bin | 0.19 | 57 | fastest |
| flatbuffers | 0.38 | 108 | slower |
| protobuf | 0.42 | 50 | slower |
| serde.msgpack | 0.48 | 124 | slower |
| std.json | 1.15 | 168 | slower |
| gld-kiln | 3.53 | 57 | slower |
| capnproto | 4.09 | 96 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| comptime-bin | 0.73 | 436 | fastest |
| serde.msgpack | 0.86 | 346 | slower |
| flatbuffers | 0.91 | 660 | slower |
| protobuf | 1.31 | 368 | slower |
| std.json | 2.83 | 411 | slower |
| gld-kiln | 7.55 | 436 | slower |
| capnproto | 15.8 | 736 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| comptime-bin | 0.61 | 1073 | fastest |
| flatbuffers | 0.94 | 1124 | slower |
| serde.msgpack | 1.44 | 1212 | slower |
| protobuf | 2.47 | 1061 | slower |
| gld-kiln | 7.03 | 1073 | slower |
| capnproto | 10.1 | 1120 | slower |
| std.json | 12.2 | 2407 | slower |

### mojo

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.05 | 57 | fastest |
| gld-avro | 1.20 | 44 | close |
| gld-protobuf | 1.36 | 50 | close |
| gld-json | 2.15 | 164 | slower |
| gld-flatbuffers | 2.50 | 104 | slower |
| gld-cbor | 2.66 | 124 | slower |
| EmberJson | 4.90 | 168 | slower |
| ehsanmok-json | 6.46 | 168 | slower |
| mojo-toml | 20.5 | 167 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 2.14 | 436 | fastest |
| gld-json | 4.45 | 411 | slower |
| gld-protobuf | 4.53 | 368 | slower |
| gld-cbor | 4.80 | 345 | slower |
| gld-avro | 5.83 | 338 | slower |
| EmberJson | 5.95 | 411 | slower |
| gld-flatbuffers | 7.28 | 660 | slower |
| ehsanmok-json | 9.52 | 411 | slower |
| mojo-toml | 43.8 | 441 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| gld-kiln | 1.90 | 1073 | fastest |
| gld-protobuf | 3.96 | 1061 | slower |
| gld-avro | 4.06 | 1059 | slower |
| gld-flatbuffers | 5.39 | 1128 | slower |
| gld-cbor | 6.96 | 1211 | slower |
| gld-json | 11.7 | 1716 | slower |
| EmberJson | 16.6 | 2407 | slower |
| ehsanmok-json | 41.7 | 2407 | slower |
| mojo-toml | 210 | 2534 | slower |

### fortran

**B (flat), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| custom-binary | 1.02 | 44 | fastest |
| toml-f | 21.7 | 169 | slower |
| json-fortran | 27.2 | 172 | slower |
| fortran-messagepack | 30.2 | 120 | slower |

**E (words), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| custom-binary | 1.93 | 383 | fastest |
| json-fortran | 30.6 | 430 | slower |
| fortran-messagepack | 45.9 | 362 | slower |
| toml-f | 50.1 | 462 | slower |

**C (sensor), 1 record(s)**

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| custom-binary | 2.02 | 1059 | fastest |
| fortran-messagepack | 66.2 | 1209 | slower |
| toml-f | 306 | 2758 | slower |
| json-fortran | 321 | 3008 | slower |

## What we saw

On named JSON, some languages keep one first place; others flip.

- **Python:** `orjson` is first on every sample and at both 1 and 100 records. On Sample A it is about **5.3 times** faster than `json`. That ratio stays put if we keep every trial after warm-up, drop more stalls (IQR 3.0), or keep the first trial. That gap is a stable fact for named JSON in Python.
- **JavaScript, C, Rust, Swift (N = 1):** the fast named-JSON library stays first on every sample (`JSON.stringify`, `yyjson`, `sonic-rs`, `IkigaJSON`).
- **Go, Java, C++, C#:** the first place **depends on the sample**. Go moves among `goccy/go-json`, `segmentio/encoding/json`, and `sonic`. Java is `jsoniter` on A–C and `dsl-json` on D–E. C++ moves among `simdjson`, `yyjson`, and `nlohmann_json`. C# is `SpanJson` except `NetJSON` on the sensor list.
- **1 vs 100:** Python, JavaScript, and C keep the same name. Go, Swift, and some Java / Rust / C++ / C# cells flip. Quote the number of records that matches the product.

Never quote a rank without naming the sample and N. A close contest (Go on Sample A) is not the same kind of fact as `orjson` versus `json`.

## What this page is not

- It is not a ranking of languages.
- It is not three separate evenings on this machine.
- It is not shuffled-order vs fixed-order (the runner always shuffles blocks).
- It is not two versions of the same library.

