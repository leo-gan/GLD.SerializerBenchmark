# Config

| File | Purpose |
|------|---------|
| `benchmark_config.yaml` | Suite-wide run settings (languages, modes, data sets, serializer → data set map, analysis) |
| `compliance-catalog.json` | Authored serializer roster: language, name, formats, docs URL, and evidence. A citation shared by many rows lives once under `libraries`. A `corpus` id appends the validity-case sentence for that format. |
| `serializer-specifics.json` | Source-URL overrides and origin paragraphs. A paragraph is written once and shared with `spec_key`. |
| `serializer-sources.json` | Generated source-repo URL and last measured `SerializerVersion` (from `<lang>_latest.json.gz`) for every registered serializer. The Dashboard reads the URL and the version. |
| `library/` | Named run configs (smoke / default matrix) |
| `dimensions.yaml` | Standard primary rules and optional I/O. Data Set membership is `data_sets` in `benchmark_config.yaml` |

`compliance/serializer-standards.json` is a generated projection of `compliance-catalog.json` (language, name, and formats only). Every compliance runner reads that file. `dashboard/scripts/write-compliance-catalog.py` rewrites it.

Language-page provenance drawers read the URL from `serializer-sources.json` and the paragraph from `serializer-specifics.json`. They do not read the measured version.

Do not hand-edit `serializer-sources.json` or `compliance/serializer-standards.json`. Edit `compliance-catalog.json` and `serializer-specifics.json`, then run:

```bash
python3 dashboard/scripts/write-compliance-catalog.py
python3 dashboard/scripts/write-serializer-sources.py
python3 scripts/apply-serializer-sources-to-docs.py
```
