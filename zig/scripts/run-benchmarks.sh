#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ZIG_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$ZIG_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

if [[ -x "${HOME}/.local/zig/zig" ]]; then
  export PATH="${HOME}/.local/zig:${PATH}"
elif [[ -x "${HOME}/.local/zig-x86_64-linux-0.16.0/zig" ]]; then
  export PATH="${HOME}/.local/zig-x86_64-linux-0.16.0:${PATH}"
fi

bench_init_runner zig "std.json" "$@"

if ! command -v zig >/dev/null 2>&1; then
  echo "[ERROR] zig not found. Run: ./scripts/install-host-requirements.sh zig" >&2
  exit 1
fi

cd "$ZIG_DIR"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -x "$ZIG_DIR/zig-out/bin/serializer-benchmark-zig" ]]; then
  bench_ensure_kiln_asm
  echo "[INFO] Building Zig benchmark (release, mode=$MODE reps=$REPS seed=$BENCHMARK_SEED) $(zig version)..."
  zig build -Doptimize=ReleaseFast
fi
# Cap’n Proto C ABI is a system-linked .so (not Zig LLD + libkj.a).
export LD_LIBRARY_PATH="${ZIG_DIR}/zig-out/lib:${HOME}/.local/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

CSV="$LOG_DIR/${BENCHMARK_TS}.csv"
RESOLVED="$(mktemp "${TMPDIR:-/tmp}/zig-resolved.XXXXXX.json")"
trap 'rm -f "$RESOLVED"' EXIT
PYTHONPATH="$PROJECT_ROOT/analysis/src${PYTHONPATH:+:$PYTHONPATH}" \
  python3 "$PROJECT_ROOT/scripts/resolve_run_config.py" "${BENCHMARK_RUN_CONFIG}" --seed "$BENCHMARK_SEED" \
  > "$RESOLVED"

STRAT="${BENCHMARK_SCHEDULE:-block_shuffle}"
echo "[INFO] Running: zig-out/bin/serializer-benchmark-zig $REPS $CSV $RESOLVED ${FILTER_SER:-} ${FILTER_DATA:-} $BENCHMARK_SEED $STRAT"
./zig-out/bin/serializer-benchmark-zig \
  "$REPS" \
  "$CSV" \
  "$RESOLVED" \
  "${FILTER_SER:-}" \
  "${FILTER_DATA:-}" \
  "$BENCHMARK_SEED" \
  "$STRAT"

bench_finish_runner Zig
