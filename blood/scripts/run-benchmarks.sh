#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BLOOD_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$BLOOD_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

export PATH="${HOME}/.blood:${PATH}"
bench_init_runner blood "gld-kiln" "$@"

if ! command -v blood >/dev/null 2>&1; then
  echo "[ERROR] blood not found. Install Blood 0.0.28 and put it on PATH." >&2
  exit 1
fi

if [[ -n "${BENCHMARK_RUN_CONFIG:-}" && "${BENCHMARK_RUN_CONFIG}" != /* ]]; then
  BENCHMARK_RUN_CONFIG="$PROJECT_ROOT/$BENCHMARK_RUN_CONFIG"
fi

cd "$BLOOD_DIR"
BIN="$BLOOD_DIR/build/serializer-benchmark-blood"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -x "$BIN" ]]; then
  echo "[INFO] Building Blood benchmark (release, mode=$MODE reps=$REPS seed=$BENCHMARK_SEED)"
  blood build bench.main -o "$BIN" --release --opt=3
fi

CSV="$LOG_DIR/${BENCHMARK_TS}.csv"
RESOLVED="$(mktemp "${TMPDIR:-/tmp}/blood-resolved.XXXXXX.json")"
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

bench_finish_runner Blood
