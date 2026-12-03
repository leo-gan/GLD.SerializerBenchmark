# What does a Fortran call add?

**Question:** For one shop order, how much time does a Fortran call add over the C runner calling the same C library?
**Date:** 2026-12-03
**Sample:** `document`, 1 record(s) per write · [`sample.json`](sample.json)
**Settings:** [`experiment.yaml`](experiment.yaml)
**Machine-readable file:** [`results.json`](results.json)

Times in two languages are **not** one contest. Read each row as an answer inside that language only.

We do not name a single winner. This sample is one small order. A different record can change who is first. **Similar** means we cannot tell the library apart from the fastest named-JSON library on this sample. **Close** means a small gap.

## At a glance

| Language | Status | Not clearly slower | Small gap | Not both slower and larger | Full table |
|----------|--------|--------------------|-----------|----------------------------|------------|
| c | ok | `flatcc` | — | `flatcc`, `avro-c`, `nanopb` | [c/results.md](c/results.md) |
| fortran | ok | `flatcc` | — | `flatcc`, `nanopb` | [fortran/results.md](fortran/results.md) |

## Named JSON, in memory, by language

Only libraries that write ordinary named fields, in-memory call. Times are middle values in microseconds. Lower is better **inside that language**.

### c

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| flatcc | 0.35 | 236 | fastest |
| avro-c | 0.49 | 210 | slower |
| nanopb | 0.70 | 166 | slower |
| mpack | 1.35 | 335 | slower |
| yyjson | 3.01 | 460 | slower |
| libbson | 4.64 | 577 | slower |
| tinycbor | 6.15 | 343 | slower |
| ion-c | 12.4 | 249 | slower |
| cJSON | 13.5 | 460 | slower |
| libyaml | 20.7 | 461 | slower |

### fortran

| Library | Write + read (µs) | Size (bytes) | Group |
|---------|-------------------|--------------|-------|
| flatcc | 0.87 | 240 | fastest |
| nanopb | 1.07 | 169 | slower |
| avro-c | 1.23 | 214 | slower |
| mpack | 2.33 | 337 | slower |
| yyjson | 5.17 | 464 | slower |
| tinycbor | 6.80 | 344 | slower |
| libbson | 7.30 | 581 | slower |
| cJSON | 10.6 | 464 | slower |
| ion-c | 15.2 | 251 | slower |
| libyaml | 22.2 | 465 | slower |

## What this page is not

- It is not a ranking of languages.
- It is not a ranking of formats. Everyone here writes JSON text.
- It is not a promise that the same names stay on top if you change the record.

