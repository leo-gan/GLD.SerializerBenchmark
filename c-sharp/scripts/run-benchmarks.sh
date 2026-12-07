#!/usr/bin/env bash
# Native .NET 10 runner (same pattern as go/rust/javascript/c — no Docker).
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$CS_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

bench_init_runner csharp Json.Net "$@"

if ! command -v dotnet >/dev/null 2>&1; then
  echo "[ERROR] dotnet not found. Run: ./scripts/install-host-requirements.sh csharp" >&2
  echo "        Or install .NET SDK 10.0+: https://dotnet.microsoft.com/download" >&2
  exit 1
fi

cd "$CS_DIR"
DLL="$CS_DIR/src/bin/Release/net10.0/GLD.SerializerBenchmark.dll"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -f "$DLL" ]]; then
  echo "[INFO] Building C# benchmark (mode=$MODE reps=$REPS seed=$BENCHMARK_SEED)..."
  bash "$SCRIPT_DIR/fetch-gld-kiln.sh"
  bench_ensure_kiln_asm so
  RESTORE_FLAG=()
  if [[ -f src/obj/project.assets.json && src/obj/project.assets.json -nt src/GLD.SerializerBenchmark.csproj ]]; then
    RESTORE_FLAG=(--no-restore)
  fi
  dotnet build src/GLD.SerializerBenchmark.csproj -c Release "${RESTORE_FLAG[@]}" --nologo -v q
fi

export PYTHONPATH="$PROJECT_ROOT/analysis/src${PYTHONPATH:+:$PYTHONPATH}"
echo "[INFO] Running: dotnet $DLL ${ARGS[*]}"
dotnet "$DLL" "${ARGS[@]}"

bench_finish_runner "C#"
