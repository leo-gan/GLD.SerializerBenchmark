# Experiment 15 results — c

**Date:** 2026-12-03
**Raw file:** `experiments/04-fortran-ffi-tax/c/logs/c/ffi.csv`
**Language:** c
**Sample:** one nested document (`document`, one record)
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In-memory call (the main comparison)

Times are middle values in microseconds (µs). Lower time is better.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Named fields? | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|---------------|-------|-------------------|-------------|
| flatcc | 0.6.4 | 0.27 | 0.08 | 0.35 | 236 | 201 | yes | fastest | yes | 79 |
| avro-c | 1.12.2 | 0.26 | 0.23 | 0.49 | 210 | 185 | yes | slower | yes | 86 |
| nanopb | 0.4.93 | 0.48 | 0.22 | 0.70 | 166 | 183 | yes | slower | yes | 93 |
| mpack | 1.1.1 | 0.41 | 0.93 | 1.35 | 335 | 236 | yes | slower | yes | 88 |
| yyjson | 0.10.0 | 1.92 | 1.08 | 3.01 | 460 | 239 | yes | slower | yes | 86 |
| libbson | 1.30.17 | 2.60 | 2.04 | 4.64 | 577 | 296 | yes | slower | yes | 85 |
| tinycbor | 0.6.1 | 0.68 | 5.49 | 6.15 | 343 | 226 | yes | slower | yes | 90 |
| ion-c | 1.1.6 | 5.51 | 6.92 | 12.4 | 249 | 264 | yes | slower | yes | 84 |
| cJSON | 1.7.19 | 7.66 | 5.87 | 13.5 | 460 | 239 | yes | slower | yes | 97 |
| libyaml | 0.2.7 | 7.21 | 13.5 | 20.7 | 461 | 232 | yes | slower | yes | 84 |

## Stream call (side note)

| Library | Write (µs) | Read (µs) | Write + read (µs) | How the stream path works |
|---------|------------|-----------|-------------------|---------------------------|
| yyjson | 2.23 | 1.31 | 3.54 | real |
| ion-c | 5.87 | 8.01 | 13.8 | real |

## Libraries that belong in the conversation

We do not name a single winner. This sample is one small order. A different record can change who is first. Instead we ask: across the timed trials, how often is this library slower than the fastest named-JSON library?

**Not clearly slower on this sample:** `flatcc`.
**Not both slower and larger than another named-JSON library:** `flatcc`, `avro-c`, `nanopb`.

