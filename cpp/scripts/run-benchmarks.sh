#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CPP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$CPP_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

bench_init_runner cpp nlohmann_json "$@"
mkdir -p "$CPP_DIR/build"

if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -x "$CPP_DIR/build/serializer_benchmark_cpp" ]]; then
  if ! command -v cmake >/dev/null 2>&1; then
    echo "[ERROR] cmake not found. Run: ./scripts/install-host-requirements.sh cpp" >&2
    exit 1
  fi
  if ! command -v g++ >/dev/null 2>&1 && ! command -v clang++ >/dev/null 2>&1; then
    echo "[ERROR] C++ compiler not found (g++/clang++)" >&2
    exit 1
  fi
  bench_ensure_kiln_asm
  echo "[INFO] Building C++ benchmark (mode=$MODE reps=$REPS seed=$BENCHMARK_SEED)..."
  if [[ ! -f "$CPP_DIR/build/CMakeCache.txt" ]]; then
    cmake -S "$CPP_DIR" -B "$CPP_DIR/build" -DCMAKE_BUILD_TYPE=Release
  fi
  cmake --build "$CPP_DIR/build" -j"$(nproc 2>/dev/null || echo 2)" --target serializer_benchmark_cpp
fi

CPP_ARGS=("--reps" "$REPS" "--log-dir" "$LOG_DIR")
if [[ -n "$FILTER_SER" ]]; then
  CPP_ARGS+=("--serializer" "$FILTER_SER")
fi
if [[ -n "$FILTER_DATA" ]]; then
  CPP_ARGS+=("--data" "$FILTER_DATA")
fi
echo "[INFO] Running serializer_benchmark_cpp ${CPP_ARGS[*]}"
"$CPP_DIR/build/serializer_benchmark_cpp" "${CPP_ARGS[@]}"

bench_finish_runner "C++"
