# Experiment 15 results — fortran

**Date:** 2026-12-03
**Raw file:** `experiments/04-fortran-ffi-tax/fortran/logs/fortran/ffi-2026-12-03-153210.csv`
**Language:** fortran
**Sample:** one nested document (`document`, one record)
**Cleaning:** first trial dropped; default stall filter (same as the project)

## In-memory call (the main comparison)

Times are middle values in microseconds (µs). Lower time is better.

| Library | Version | Write (µs) | Read (µs) | Write + read (µs) | Size (bytes) | Size after gzip (bytes) | Named fields? | Group | Same information? | Trials kept |
|---------|---------|------------|-----------|-------------------|--------------|-------------------------|---------------|-------|-------------------|-------------|
| flatcc | 0.6.4 | 0.64 | 0.23 | 0.87 | 240 | — | yes | fastest | yes | 92 |
| nanopb | 0.4.93 | 0.68 | 0.40 | 1.07 | 169 | — | yes | slower | yes | 94 |
| avro-c | 1.12.2 | 0.67 | 0.56 | 1.23 | 214 | — | yes | slower | yes | 94 |
| mpack | 1.1.1 | 0.81 | 1.53 | 2.33 | 337 | — | yes | slower | yes | 95 |
| yyjson | 0.10.0 | 3.40 | 1.78 | 5.17 | 464 | — | yes | slower | yes | 90 |
| tinycbor | 0.6.1 | 1.16 | 5.66 | 6.80 | 344 | — | yes | slower | yes | 97 |
| libbson | 1.30.17 | 4.48 | 2.82 | 7.30 | 581 | — | yes | slower | yes | 94 |
| cJSON | 1.7.19 | 6.39 | 4.20 | 10.6 | 464 | — | yes | slower | yes | 90 |
| ion-c | 1.1.6 | 6.68 | 8.52 | 15.2 | 251 | — | yes | slower | yes | 92 |
| libyaml | 0.2.7 | 8.70 | 13.4 | 22.2 | 465 | — | yes | slower | yes | 91 |

## Libraries that belong in the conversation

We do not name a single winner. This sample is one small order. A different record can change who is first. Instead we ask: across the timed trials, how often is this library slower than the fastest named-JSON library?

**Not clearly slower on this sample:** `flatcc`.
**Not both slower and larger than another named-JSON library:** `flatcc`, `nanopb`.

