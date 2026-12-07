#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOJO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$MOJO_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

if [[ -x "${HOME}/.pixi/bin/pixi" ]]; then
  export PATH="${HOME}/.pixi/bin:${PATH}"
fi

bench_init_runner mojo EmberJson "$@"

if ! command -v pixi >/dev/null 2>&1; then
  echo "[ERROR] pixi not found. Run: ./scripts/install-host-requirements.sh mojo" >&2
  exit 1
fi

cd "$MOJO_DIR"
BIN="$MOJO_DIR/build/serializer-benchmark-mojo"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -x "$BIN" ]]; then
  if [[ ! -d .pixi/envs/default ]]; then
    echo "[INFO] pixi install..."
    pixi install
  fi
  if [[ ! -d vendor/gldjson_src ]]; then
    echo "[INFO] Fetching Mojo vendor trees..."
    ./scripts/fetch-vendors.sh
  fi
  bench_ensure_kiln_asm so
  need_build=0
  if [[ ! -x "$BIN" ]]; then
    need_build=1
  elif [[ -n "$(find src vendor -name '*.mojo' -newer "$BIN" -print -quit 2>/dev/null)" ]]; then
    need_build=1
  fi
  if [[ "$need_build" -eq 1 ]]; then
    mkdir -p "$MOJO_DIR/build"
    INCLUDE=(-I src -I src/gen/dagr -I vendor/cbor_src -I vendor/pb_src -I vendor/toml_src -I vendor/gldtoml_src -I vendor/ehsanmok_src -I vendor/gldjson_src -I vendor/yaml_src -I vendor/msgpack_src -I vendor/fb_src -I vendor/avro_src -I vendor/emberjson_src -I vendor/bson_src -I vendor/ion_src -I vendor/smile_src -I vendor/arrow_src -I vendor/parquet_src -I vendor/hdf5_src -I vendor/kiln_src)
    echo "[INFO] Building Mojo benchmark (AOT -> $BIN)..."
    pixi run mojo build "${INCLUDE[@]}" src/main.mojo -o "$BIN"
  fi
fi

RESOLVED="$(mktemp "${TMPDIR:-/tmp}/mojo-resolved.XXXXXX.json")"
trap 'rm -f "$RESOLVED"' EXIT
PYTHONPATH="$PROJECT_ROOT/analysis/src${PYTHONPATH:+:$PYTHONPATH}" \
  python3 "$PROJECT_ROOT/scripts/resolve_run_config.py" \
    "${BENCHMARK_RUN_CONFIG}" --seed "$BENCHMARK_SEED" > "$RESOLVED"
export BENCHMARK_RESOLVED_JSON="$RESOLVED"

echo "[INFO] Running $BIN ${ARGS[*]} (mode=$MODE reps=$REPS seed=$BENCHMARK_SEED)"
"$BIN" "${ARGS[@]}"

bench_finish_runner Mojo
