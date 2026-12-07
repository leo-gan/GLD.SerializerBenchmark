#!/usr/bin/env bash
# Generate Protocol Buffer stubs for Data Model v2 (delegates to python/scripts/compile_protos.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
exec "$ROOT/python/scripts/compile_protos.sh" "$@"
