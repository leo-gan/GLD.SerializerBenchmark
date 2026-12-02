# SBE

Simple Binary Encoding (SBE) is a fixed-layout message format. This catalog
scores SBE 1.0. The message layout is in the
[SBE 1.0 message structure](https://github.com/FIXTradingCommunity/fix-simple-binary-encoding/blob/master/v1-0-STANDARD/doc/03MessageStructure.md).
The SBE 2.0 draft is not a column.

The cases under `compliance/data/sbe/v1.0.json` are one `Signal` message
from this repository's schema (template id 1, schema id 1, version 0,
little-endian). The header is the 8-byte block length, template id, schema
id, and version. Each language uses the sbe-tool 1.40.2 codec generated
for that schema. Python has no SBE row, so it has no cell.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| 1.0 | Little-endian `Signal`. The header is 8 bytes. |

## What the cases cover

- One message with one leg, and one message with no legs
- Rejects: an empty buffer, a truncated block, and a wrong template id

Catalog: `compliance/data/sbe/`. Inputs are hex.
