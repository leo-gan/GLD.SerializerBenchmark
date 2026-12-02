# ORC

Apache ORC is a columnar file format. A file ends with a postscript that
names the writer version. This catalog scores the released ORC v1
([ORC v1 specification](https://orc.apache.org/specification/ORCv1/)).
The ORC v2 draft is not a column.

The cases under `compliance/data/orc/v1.json` are original. One file holds
two uncompressed `berth` rows. The rejects are an empty buffer, a
postscript length of 0, and a truncated header. `orc` and
`orc-uncompressed` share that language's ORC reader. A language with no
ORC library has no cell.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| v1 | Postscript version list is the Hive 0.12 ORC v1 release. |

## What the cases cover

- One uncompressed ORC v1 file with two rows
- Rejects: an empty buffer, a postscript length of 0, and a file whose tail is cut off

Catalog: `compliance/data/orc/`. Inputs are hex.
