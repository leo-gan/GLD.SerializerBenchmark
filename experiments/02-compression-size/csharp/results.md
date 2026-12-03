# Experiment 9 results — csharp

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/csharp/logs/csharp/2026-12-03-153010.csv`
**Language:** csharp
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 2.55 | 2.60 | 5.19 | 57 | 75 | positional binary — no field names | fastest | yes | 87 |
| SpanJson | 4.2.1 | 5.94 | 2.45 | 8.36 | 157 | 140 | JSON — fast writer fast named JSON | slower | yes | 94 |
| Google.Protobuf | 3.36.2 | 5.17 | 3.78 | 9.06 | 50 | 71 | Protocol Buffers — Google library | slower | yes | 91 |
| System.Text.Json | 10.0.0.0 | 8.78 | 5.52 | 14.1 | 157 | 140 | JSON — ships with modern .NET | slower | yes | 91 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 3.45 | 5.72 | 9.28 | 435 | 286 | positional binary — no field names | fastest | yes | 97 |
| Google.Protobuf | 3.36.2 | 7.76 | 9.28 | 17.2 | 367 | 265 | Protocol Buffers — Google library | slower | yes | 88 |
| SpanJson | 4.2.1 | 11.3 | 9.13 | 20.4 | 410 | 273 | JSON — fast writer fast named JSON | slower | yes | 91 |
| System.Text.Json | 10.0.0.0 | 13.9 | 14.5 | 29.0 | 410 | 273 | JSON — ships with modern .NET | slower | yes | 96 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 3.73 | 3.98 | 7.66 | 1073 | 1089 | positional binary — no field names | fastest | yes | 92 |
| Google.Protobuf | 3.36.2 | 9.79 | 7.64 | 17.5 | 1061 | 1076 | Protocol Buffers — Google library | slower | yes | 87 |
| System.Text.Json | 10.0.0.0 | 61.0 | 37.1 | 97.7 | 2407 | 1224 | JSON — ships with modern .NET | slower | yes | 95 |
| SpanJson | 4.2.1 | 66.8 | 31.4 | 99.3 | 2407 | 1224 | JSON — fast writer fast named JSON | slower | yes | 84 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| Google.Protobuf | 1 | 3.09 | 3.22 | 6.26 | real |
| Google.Protobuf | 1 | 5.33 | 9.17 | 14.5 | real |
| Google.Protobuf | 1 | 7.98 | 7.67 | 15.3 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `Google.Protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `Google.Protobuf`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `Google.Protobuf`.

