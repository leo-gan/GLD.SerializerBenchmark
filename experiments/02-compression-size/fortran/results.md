# Experiment 9 results — fortran

**Date:** 2026-12-03
**Raw file:** `experiments/02-compression-size/fortran/logs/fortran/2026-12-03-153025.csv`
**Language:** fortran
**Sample:** A–E (`document`, `message`, `telemetry`, `event`, `strings`), 1 and 100 records
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In memory — sample B (flat), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| custom-binary | v2-1.0 | 0.14 | 0.88 | 1.02 | 44 | 62 | length-prefixed binary | fastest | yes | 90 |
| toml-f | 0.5.2 | 11.0 | 10.7 | 21.7 | 169 | 139 | TOML | slower | yes | 91 |
| json-fortran | 9.3.1 | 13.0 | 14.2 | 27.2 | 172 | 142 | JSON — json-fortran | slower | yes | 86 |
| fortran-messagepack | 0.3.2 | 15.3 | 15.1 | 30.2 | 120 | 121 | MessagePack | slower | yes | 92 |

## In memory — sample E (words), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| custom-binary | v2-1.0 | 0.51 | 1.43 | 1.93 | 383 | 290 | length-prefixed binary | fastest | yes | 83 |
| json-fortran | 9.3.1 | 15.9 | 14.7 | 30.6 | 430 | 294 | JSON — json-fortran | slower | yes | 87 |
| fortran-messagepack | 0.3.2 | 22.3 | 23.4 | 45.9 | 362 | 285 | MessagePack | slower | yes | 85 |
| toml-f | 0.5.2 | 25.8 | 24.2 | 50.1 | 462 | 299 | TOML | slower | yes | 83 |

## In memory — sample C (sensor), 1 record(s) per write

Times are middle values in microseconds (µs). Lower time is better **inside this language**.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Role | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|------|-------|-------------------|-------------|
| custom-binary | v2-1.0 | 0.72 | 1.29 | 2.02 | 1059 | 1071 | length-prefixed binary | fastest | yes | 87 |
| fortran-messagepack | 0.3.2 | 32.0 | 34.2 | 66.2 | 1209 | 1163 | MessagePack | slower | yes | 84 |
| toml-f | 0.5.2 | 169 | 137 | 306 | 2758 | 1486 | TOML | slower | yes | 84 |
| json-fortran | 9.3.1 | 193 | 127 | 321 | 3008 | 1417 | JSON — json-fortran | slower | yes | 90 |

## Libraries that belong in the conversation

We do not name a single winner. Groups are separate for each sample and each number of records. Named JSON only.

**sample B (flat), N = 1, memory** — not clearly slower: `custom-binary`. Small gap: —. Time/size front: `custom-binary`.

**sample E (words), N = 1, memory** — not clearly slower: `custom-binary`. Small gap: —. Time/size front: `custom-binary`, `fortran-messagepack`.

**sample C (sensor), N = 1, memory** — not clearly slower: `custom-binary`. Small gap: —. Time/size front: `custom-binary`.

