# ZON

ZON (Zig Object Notation) is the text notation Zig uses for configuration
and for `std.zon`. A document is a struct, an array, or a literal. The
rules are in the
[Zig language reference](https://ziglang.org/documentation/master/#Zig-Object-Notation-ZON).

The cases under `compliance/data/zon/v1.json` are original. They accept an
empty struct, the integer 7, the string `kelp`, and a named field. They
reject an unclosed struct and a bare `=`. No runner is wired, so the cells
stay empty.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| 1 | The notation in the current Zig language reference. |

## What the cases cover

- An empty struct, the integer 7, the string `kelp`, and the field `harbor`
- Rejects: an unclosed struct, and `=` with no field name

Catalog: `compliance/data/zon/`. Inputs are text.
