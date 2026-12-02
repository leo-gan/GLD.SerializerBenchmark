# Bebop

Bebop is a schema-based binary format. A message is a sequence of fields
with a length prefix. The wire rules are in the
[Bebop wire format](https://github.com/6over3/bebop/wiki/Wire-format).

The cases under `compliance/data/bebop/spec.json` are original. They check
that a reader accepts a well-formed message and rejects a truncated one.
They are not the upstream Bebop test suite. The JavaScript `bebop` row is
the only wired decoder, and its coverage is limited. An empty cell is a
missing adapter.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| 1 | The single wire version in this catalog. |

## What the cases cover

- An empty struct, bool true (`0x01`), and bool false (`0x00`)
- Rejects: a GUID shorter than 16 bytes, and a string shorter than its declared length

Catalog: `compliance/data/bebop/`. Inputs are hex.
