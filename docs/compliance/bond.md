# Bond

Microsoft Bond is a schema and two binary layouts, Compact Binary and Fast
Binary. Both end a struct with a stop marker. The layouts are described in
the [Bond C++ manual](https://microsoft.github.io/bond/manual/bond_cpp.html).

The cases under `compliance/data/bond/` are original. Each layout accepts
an empty payload and rejects an empty buffer and an unknown type nibble.
No language runner decodes them yet, so the Dashboard cells stay empty.
An empty cell is a missing adapter, not a pass.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| compact | Compact Binary. This corpus checks an empty payload. |
| fast | Fast Binary. This corpus checks an empty payload. |

## What the cases cover

- An empty Compact Binary payload and an empty Fast Binary payload
- Rejects: an empty buffer, and an unknown type nibble, in each layout

Catalog: `compliance/data/bond/`. Inputs are hex.
