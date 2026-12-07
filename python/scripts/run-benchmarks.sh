#!/usr/bin/env bash
# Native Python runner via uv (same pattern as go/rust/javascript/c — no Docker).
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$PY_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

bench_init_runner python json "$@"

if ! command -v uv >/dev/null 2>&1; then
  echo "[ERROR] uv not found. Run: ./scripts/install-host-requirements.sh python" >&2
  echo "        Or: curl -LsSf https://astral.sh/uv/install.sh | sh" >&2
  exit 1
fi

cd "$PY_DIR"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -f .venv/pyvenv.cfg ]]; then
  if [[ ! -f .venv/pyvenv.cfg || uv.lock -nt .venv/pyvenv.cfg || pyproject.toml -nt .venv/pyvenv.cfg ]]; then
    echo "[INFO] Syncing Python deps (mode=$MODE reps=$REPS seed=$BENCHMARK_SEED)..."
    uv sync
    touch .venv/pyvenv.cfg
  fi
  "$SCRIPT_DIR/build-kiln-asm-ext.sh"
fi

# Package lives under src/ (not installed as an editable wheel).
export PYTHONPATH="$PY_DIR/src:$PROJECT_ROOT/analysis/src${PYTHONPATH:+:$PYTHONPATH}"
echo "[INFO] Running: uv run --no-sync python -m benchmark.runner ${ARGS[*]}"
uv run --no-sync python -m benchmark.runner "${ARGS[@]}"

bench_finish_runner Python
