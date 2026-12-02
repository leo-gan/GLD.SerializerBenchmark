# Cap'n Proto

Cap'n Proto stores a message as words in one or more segments. A pointer
names a segment and an offset. The packed form compresses those words.
The rules are in [Encoding](https://capnproto.org/encoding.html) and
[Packing](https://capnproto.org/encoding.html#packing).

The cases under `compliance/data/capnp/` check the framing, not a decoded
table. Reading a table needs code generated from a schema, and no runner
is wired, so the cells stay empty.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| encoding | Unpacked segment and pointer framing. |
| packed | The same words after packing. |

## What the cases cover

- An empty struct pointer, which is the null pointer
- Rejects: a buffer shorter than one pointer word, an empty buffer, a segment table that names a missing segment, an empty packed stream, and a truncated packed tag

Catalog: `compliance/data/capnp/`. Inputs are hex.
