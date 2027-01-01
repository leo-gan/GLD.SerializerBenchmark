#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RATTLE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$RATTLE_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

bench_init_runner rattle "gld-kiln" "$@"

RATTLE_BIN="${RATTLE_PREFIX:-${HOME}/.local/rattle}/bin/rattle"
if [[ ! -x "$RATTLE_BIN" ]]; then
  echo "[ERROR] rattle is not at $RATTLE_BIN. Use the compiler pin from gld-kiln-rattle." >&2
  exit 1
fi

if [[ -n "${BENCHMARK_RUN_CONFIG:-}" && "${BENCHMARK_RUN_CONFIG}" != /* ]]; then
  BENCHMARK_RUN_CONFIG="$PROJECT_ROOT/$BENCHMARK_RUN_CONFIG"
fi

cd "$RATTLE_DIR"
BIN="$RATTLE_DIR/build/serializer-benchmark-rattle"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -x "$BIN" ]]; then
  echo "[INFO] Building Rattle benchmark (mode=$MODE reps=$REPS seed=$BENCHMARK_SEED)"
  bash "$RATTLE_DIR/scripts/rattle-build.sh" bench "$BIN" "$RATTLE_DIR/src/main.rs"
fi

CSV="$LOG_DIR/${BENCHMARK_TS}.csv"
RESOLVED="$(mktemp "${TMPDIR:-/tmp}/rattle-resolved.XXXXXX.json")"
trap 'rm -f "$RESOLVED"' EXIT
PYTHONPATH="$PROJECT_ROOT/analysis/src${PYTHONPATH:+:$PYTHONPATH}" \
  python3 "$PROJECT_ROOT/scripts/resolve_run_config.py" "${BENCHMARK_RUN_CONFIG}" --seed "$BENCHMARK_SEED" \
  > "$RESOLVED"

STRAT="${BENCHMARK_SCHEDULE:-block_shuffle}"
echo "[INFO] Running: $BIN $REPS $CSV $RESOLVED ${FILTER_SER:-} ${FILTER_DATA:-} $BENCHMARK_SEED $STRAT"
"$BIN" \
  "$REPS" \
  "$CSV" \
  "$RESOLVED" \
  "${FILTER_SER:-}" \
  "${FILTER_DATA:-}" \
  "$BENCHMARK_SEED" \
  "$STRAT"

bench_finish_runner Rattle
