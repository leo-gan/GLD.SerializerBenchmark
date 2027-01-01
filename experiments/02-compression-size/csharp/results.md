# Experiment 9 results — csharp

**Date:** 2027-01-01
**Raw file:** `experiments/02-compression-size/csharp/logs/csharp/2026-12-31-175527.csv`
**Language:** csharp
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 3.12 | 2.80 | 5.91 | 57 | 75 | positional binary — no field names | fastest | yes | 97 |
| SpanJson | 4.2.1 | 7.10 | 2.92 | 9.77 | 157 | 140 | JSON — fast writer fast named JSON | slower | yes | 97 |
| Google.Protobuf | 3.37.1 | 6.36 | 4.54 | 10.9 | 50 | 71 | Protocol Buffers — Google library | slower | yes | 91 |
| System.Text.Json | 10.0.0.0 | 11.0 | 6.70 | 17.5 | 157 | 140 | JSON — ships with modern .NET | slower | yes | 91 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 3.63 | 6.47 | 10.2 | 435 | 286 | positional binary — no field names | fastest | yes | 91 |
| Google.Protobuf | 3.37.1 | 8.18 | 8.13 | 16.3 | 367 | 265 | Protocol Buffers — Google library | slower | yes | 94 |
| SpanJson | 4.2.1 | 13.2 | 9.34 | 22.6 | 410 | 273 | JSON — fast writer fast named JSON | slower | yes | 91 |
| System.Text.Json | 10.0.0.0 | 16.2 | 17.9 | 34.2 | 410 | 273 | JSON — ships with modern .NET | slower | yes | 90 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| gld-kiln | 0.2.1 | 5.03 | 5.17 | 10.5 | 1073 | 1089 | positional binary — no field names | fastest | yes | 96 |
| Google.Protobuf | 3.37.1 | 12.5 | 9.77 | 22.6 | 1061 | 1076 | Protocol Buffers — Google library | slower | yes | 97 |
| System.Text.Json | 10.0.0.0 | 66.9 | 41.8 | 109 | 2407 | 1224 | JSON — ships with modern .NET | slower | yes | 98 |
| SpanJson | 4.2.1 | 77.0 | 34.8 | 114 | 2407 | 1224 | JSON — fast writer fast named JSON | slower | yes | 93 |

## Stream call (side note)

| Library | N | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|---|------------|-----------|-------------------|---------------------------|
| Google.Protobuf | 1 | 3.08 | 3.41 | 6.45 | real |
| Google.Protobuf | 1 | 6.06 | 10.2 | 16.2 | real |
| Google.Protobuf | 1 | 12.6 | 9.56 | 22.1 | real |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `Google.Protobuf`.

**sample E (words), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `Google.Protobuf`.

**sample C (sensor), N = 1, memory** — not clearly slower: `gld-kiln`. Small gap: —. Time/size front: `gld-kiln`, `Google.Protobuf`.

