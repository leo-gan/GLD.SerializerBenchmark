# HOCON

HOCON (Human-Optimized Config Object Notation) is a superset of JSON used
for configuration. It allows substitutions, includes, and a looser syntax
than JSON. The rules are in the
[HOCON specification](https://github.com/lightbend/config/blob/main/HOCON.md).

The cases under `compliance/data/hocon/v1.json` are original. They accept
an empty object, an unquoted key, `=` as a separator, a `//` comment, and
a nested object. They reject an unclosed object and a bare `=`. No Python
adapter is wired, so the Python cell is empty.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| 1 | The Lightbend HOCON document. |

## What the cases cover

- An empty object, an unquoted key and value, `=` as a separator, a comment, and a nested object
- Rejects: an unclosed object, and `=` with no key

Catalog: `compliance/data/hocon/`. Inputs are text.
