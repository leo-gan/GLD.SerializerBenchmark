# Property List

An Apple property list is either an XML document or a binary file that
starts with `bplist`. The XML form is described in
[Understanding XML property lists](https://developer.apple.com/library/archive/documentation/Cocoa/Conceptual/PropertyLists/UnderstandXMLPlist/UnderstandXMLPlist.html).

The cases under `compliance/data/plist/` are original. XML accepts an empty
dictionary, the string `kelp`, the integer 7, and true. Binary only rejects
a bad magic and a short header. Python calls stdlib `plistlib`. Other
languages have no adapter, so those cells are empty.

## Versions

| Version | Parser-visible difference |
|---------|---------------------------|
| xml | XML plist 1.0. |
| binary | `bplist` magic and header. |

## What the cases cover

- An empty XML dictionary, the string `kelp`, the integer 7, and XML true
- Rejects: an unclosed plist, an empty buffer, a bad `bplist` magic, and a truncated `bplist` header

Catalog: `compliance/data/plist/`. XML inputs are text. Binary inputs are hex.
