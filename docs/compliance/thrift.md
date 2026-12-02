# Thrift

Apache Thrift has two binary protocols in this catalog. The binary protocol
writes a field id and a type byte. The compact protocol writes a smaller
header and still ends an empty struct with stop byte `0x00`. The rules are
in the [binary protocol](https://github.com/apache/thrift/blob/master/doc/specs/thrift-binary-protocol.md)
and the [compact protocol](https://github.com/apache/thrift/blob/master/doc/specs/thrift-compact-protocol.md).

The cases under `compliance/data/thrift/` are original. Binary accepts a
STOP byte, a bool, an i32, and the string `kelp`. Compact accepts an empty
struct. No Python adapter is wired, so those cells stay empty until a
runner decodes them.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| binary | Type byte plus a 16-bit field id. |
| compact | A short header. An empty struct ends with `0x00`. |

## What the cases cover

- An empty binary struct (one STOP byte), bool true, i32 7, and the string `kelp`
- An empty compact struct
- Rejects: an empty binary buffer, an i32 shorter than 4 bytes, an unknown field type, and an empty compact buffer

Catalog: `compliance/data/thrift/`. Inputs are hex.
