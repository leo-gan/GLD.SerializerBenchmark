# Parquet

Apache Parquet is a columnar file format. A file starts and ends with the
magic `PAR1`, and the footer holds the schema and the row-group offsets.
The rules are in the
[Parquet file format](https://parquet.apache.org/docs/file-format/).

The cases under `compliance/data/parquet/file-format.json` are original.
The accept file uses uncompressed pages, so the check is the file layout
and not a compression codec. The rejects are an empty buffer, a bad
trailing magic, and a truncated footer. `parquet` and
`parquet-uncompressed` share that language's Parquet reader.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| file | One `PAR1` file. The pages are uncompressed. |

## What the cases cover

- One file with two `berth` rows
- Rejects: an empty buffer, a bad trailing magic, and a truncated footer

Catalog: `compliance/data/parquet/`. Inputs are hex.
