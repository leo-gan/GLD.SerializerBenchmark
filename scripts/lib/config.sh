# shellcheck shell=bash
# Shared helpers to read config/benchmark_config.yaml.
# Source from repo scripts:
#   SCRIPT_DIR=...; source "$SCRIPT_DIR/../lib/config.sh"   # from scripts/foo/
#   source "$PROJECT_ROOT/scripts/lib/config.sh"

_BENCH_CONFIG_SH_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
_BENCH_REPO_ROOT="$(cd "$_BENCH_CONFIG_SH_DIR/../.." && pwd)"
_BENCH_READ_CONFIG="${_BENCH_REPO_ROOT}/scripts/read-config.py"
_BENCH_CONFIG_FILE="${BENCH_CONFIG:-${_BENCH_REPO_ROOT}/config/benchmark_config.yaml}"

# User-local toolchains (dotnet-install, go tarball, cargo, uv, zig, pixi, php)
# often live outside a login shell PATH. Prepend each missing dir independently.
bench_extend_host_path() {
  local d
  for d in \
    "${HOME}/.dotnet" \
    "${HOME}/.local/go/bin" \
    "${HOME}/.local/bin" \
    "${HOME}/.local/jdk-21/bin" \
    "${HOME}/.local/maven/bin" \
    "${HOME}/.cargo/bin" \
    "${HOME}/.local/swift/usr/bin" \
    "${HOME}/.local/zig" \
    "${HOME}/.local/php/bin" \
    "${HOME}/.pixi/bin"; do
    if [[ -d "$d" && ":${PATH:-}:" != *":${d}:"* ]]; then
      export PATH="${d}${PATH:+:$PATH}"
    fi
  done
  if [[ -d "${HOME}/.local/jdk-21" && -z "${JAVA_HOME:-}" ]]; then
    export JAVA_HOME="${HOME}/.local/jdk-21"
  fi
  if [[ -d "${HOME}/.dotnet" && -z "${DOTNET_ROOT:-}" ]]; then
    export DOTNET_ROOT="${HOME}/.dotnet"
  fi
  # Go module may request a newer toolchain than the host bootstrap (go.mod).
  export GOTOOLCHAIN="${GOTOOLCHAIN:-auto}"
}
bench_extend_host_path

# Shared helpers for language runners and host-requirement scripts.
BENCH_KNOWN_LANGS=(csharp python rust c javascript go java kotlin php cpp swift zig mojo fortran blood rattle)

# Resolve host-requirement target arguments into the global TARGETS array.
# Usage: bench_resolve_targets "$@"
bench_resolve_targets() {
  TARGETS=()
  if (($# == 0)); then
    local enabled
    enabled="$(bench_read_config --enabled-langs 2>/dev/null || true)"
    TARGETS=(analysis)
    if [[ -n "$enabled" ]]; then
      # shellcheck disable=SC2206
      TARGETS+=( $enabled )
    else
      TARGETS+=("${BENCH_KNOWN_LANGS[@]}")
    fi
    return 0
  fi
  local raw=() arg t found k
  for arg in "$@"; do
    case "$arg" in
      --all|all) raw+=(analysis "${BENCH_KNOWN_LANGS[@]}") ;;
      analysis|analyze) raw+=(analysis) ;;
      cs|c-sharp|c#|dotnet) raw+=(csharp) ;;
      py) raw+=(python) ;;
      rs) raw+=(rust) ;;
      js|node|nodejs) raw+=(javascript) ;;
      golang) raw+=(go) ;;
      native) raw+=(c) ;;
      jvm|jdk) raw+=(java) ;;
      kt) raw+=(kotlin) ;;
      c++|cxx|cplusplus) raw+=(cpp) ;;
      f90|gfortran) raw+=(fortran) ;;
      *) raw+=("$arg") ;;
    esac
  done
  for t in "${raw[@]}"; do
    found=0
    for k in "${TARGETS[@]+"${TARGETS[@]}"}"; do
      [[ "$k" == "$t" ]] && found=1 && break
    done
    ((!found)) && TARGETS+=("$t")
  done
}

# Ensure libkiln_asm_bench artifacts are present (and up to date).
# Usage: bench_ensure_kiln_asm [a|so|jni]
bench_ensure_kiln_asm() {
  local kind="${1:-a}"
  local target
  case "$kind" in
    a)   target="${_BENCH_REPO_ROOT}/build/kiln-asm/libkiln_asm_bench.a" ;;
    so)  target="${_BENCH_REPO_ROOT}/build/kiln-asm/libkiln_asm_bench.so" ;;
    jni) target="${_BENCH_REPO_ROOT}/build/kiln-asm/libkiln_asm_jni.so" ;;
    *)   target="${_BENCH_REPO_ROOT}/build/kiln-asm/libkiln_asm_bench.a" ;;
  esac
  if [[ ! -f "$target" && -x "${_BENCH_REPO_ROOT}/scripts/build-kiln-asm-bench.sh" ]]; then
    "${_BENCH_REPO_ROOT}/scripts/build-kiln-asm-bench.sh"
  fi
}

# Verify JDK >= 21 in a single `java -version` invocation.
bench_require_jdk21() {
  local label="${1:-JVM}"
  if ! command -v java >/dev/null 2>&1; then
    echo "[ERROR] java not found on PATH. Run: ./scripts/install-host-requirements.sh java" >&2
    return 1
  fi
  local ver major
  ver="$(java -version 2>&1 | head -n 1)"
  major="$(printf '%s\n' "$ver" | sed -nE 's/.*"([0-9]+)(\.[0-9]+)?.*".*/\1/p')"
  if [[ -z "$major" || "$major" -lt 21 ]]; then
    echo "[ERROR] ${label} runner requires JDK 21+ (found: ${ver}). Run: ./scripts/install-host-requirements.sh java" >&2
    return 1
  fi
}

bench_config_py() {
  # Prefer analysis venv python if present, else python3
  if [[ -x "${_BENCH_REPO_ROOT}/analysis/.venv/bin/python" ]]; then
    echo "${_BENCH_REPO_ROOT}/analysis/.venv/bin/python"
  elif [[ -x "${_BENCH_REPO_ROOT}/python/.venv/bin/python" ]]; then
    echo "${_BENCH_REPO_ROOT}/python/.venv/bin/python"
  else
    echo "python3"
  fi
}

bench_read_config() {
  local py
  py="$(bench_config_py)"
  PYTHONPATH="${_BENCH_REPO_ROOT}/analysis/src${PYTHONPATH:+:$PYTHONPATH}" \
    "$py" "$_BENCH_READ_CONFIG" --config "$_BENCH_CONFIG_FILE" "$@"
}

# Echo repetitions for mode (smoke|all-single|full|research). Fallback on failure.
bench_mode_reps() {
  local mode="$1"
  local reps
  reps="$(bench_read_config --mode-reps "$mode" 2>/dev/null)" || true
  if [[ -z "$reps" || ! "$reps" =~ ^[0-9]+$ ]]; then
    case "$mode" in
      smoke) echo 2 ;;
      all-single) echo 10 ;;
      full) echo 100 ;;
      research) echo 500 ;;
      *) echo 10 ;;
    esac
    return
  fi
  echo "$reps"
}

bench_random_seed() {
  local s
  s="$(bench_read_config --seed 2>/dev/null)" || true
  if [[ -z "$s" || ! "$s" =~ ^[0-9]+$ ]]; then
    echo 42
    return
  fi
  echo "$s"
}

bench_logs_root() {
  local d
  d="$(bench_read_config --logs-root 2>/dev/null)" || true
  if [[ -z "$d" ]]; then
    echo "${_BENCH_REPO_ROOT}/logs"
    return
  fi
  echo "$d"
}

# Absolute path to library run-config YAML for a benchmark-runner mode (from master config).
# smoke → data_model_v2.smoke_run_config; all other modes → default_run_config.
bench_run_config_for_mode() {
  local mode="${1:-all-single}"
  local path
  path="$(bench_read_config --run-config-for-mode "$mode" 2>/dev/null)" || true
  if [[ -n "$path" && -f "$path" ]]; then
    echo "$path"
    return
  fi
  if [[ "$mode" == "smoke" ]]; then
    echo "${_BENCH_REPO_ROOT}/config/library/smoke.yaml"
  else
    echo "${_BENCH_REPO_ROOT}/config/library/default.yaml"
  fi
}

# Language id from a run-benchmarks.sh path. c-sharp before c.
# The caller path is often relative (./scripts/run-benchmarks.sh). Resolve it
# before matching, or Go and C# never receive the data-set filter.
_bench_lang_id() {
  local src="$1" dir base
  dir="$(cd "$(dirname "$src")" 2>/dev/null && pwd)" || dir="$(dirname "$src")"
  base="$(basename "$src")"
  src="${dir}/${base}"
  case "$src" in
    */c-sharp/*|*/csharp/*) echo csharp ;;
    */cpp/*) echo cpp ;;
    */python/*) echo python ;;
    */rust/*) echo rust ;;
    */javascript/*) echo javascript ;;
    */go/*) echo go ;;
    */java/*) echo java ;;
    */kotlin/*) echo kotlin ;;
    */php/*) echo php ;;
    */swift/*) echo swift ;;
    */zig/*) echo zig ;;
    */mojo/*) echo mojo ;;
    */fortran/*) echo fortran ;;
    */blood/*) echo blood ;;
    */rattle/*) echo rattle ;;
    */c/*) echo c ;;
    *) echo "" ;;
  esac
}

# Fill an empty FILTER_SER from serializer_data_sets on specialized run configs.
# Suite prints SKIP and is left alone. Runners that are not exact-comma also
# print SKIP (Python applies the map itself; substring runners must not
# receive a comma list).
_bench_apply_dataset_filter() {
  local src="$1"
  local lang line py
  lang="$(_bench_lang_id "$src")"
  if [[ -z "$lang" || -z "${BENCHMARK_RUN_CONFIG:-}" ]]; then
    return 0
  fi
  if [[ -n "${FILTER_SER:-}" ]]; then
    return 0
  fi
  py="$(bench_config_py)"
  if ! line="$(PYTHONPATH="${_BENCH_REPO_ROOT}/analysis/src${PYTHONPATH:+:$PYTHONPATH}" \
      "$py" "${_BENCH_REPO_ROOT}/scripts/serializer_data_sets.py" \
      --lang "$lang" --run-config "$BENCHMARK_RUN_CONFIG")"; then
    echo "[ERROR] serializer_data_sets lookup failed for $lang" >&2
    return 1
  fi
  if [[ "$line" == "SKIP" || -z "$line" ]]; then
    return 0
  fi
  FILTER_SER="$line"
  echo "[INFO] serializer data set filter ($lang): $FILTER_SER"
}

# Export BENCHMARK_RUN_CONFIG from master config unless already set (caller override).
# Usage in run-benchmarks.sh after MODE is known:
#   bench_export_run_config "$MODE"
# Also fills an empty FILTER_SER for specialized sets on exact-comma runners.
bench_export_run_config() {
  local mode="${1:-all-single}"
  local caller="${2:-${BASH_SOURCE[1]:-}}"
  if [[ -z "${BENCHMARK_RUN_CONFIG:-}" ]]; then
    export BENCHMARK_RUN_CONFIG
    BENCHMARK_RUN_CONFIG="$(bench_run_config_for_mode "$mode")"
  fi
  _bench_apply_dataset_filter "$caller"
}

# Initialize a language benchmark runner:
#   bench_init_runner <lang_id> <default_smoke_serializer> "$@"
# Sets and exports LOG_DIR, MODE, REPS, FILTER_SER, FILTER_DATA, ARGS,
# BENCHMARK_TS, BENCHMARK_SEED, BENCHMARK_MODE, BENCHMARK_REPETITIONS,
# BENCHMARK_REPO_ROOT, BENCHMARK_LANGUAGE, and BENCHMARK_RUN_CONFIG.
bench_init_runner() {
  local lang="$1"
  local smoke_ser="$2"
  shift 2

  export LOG_DIR="${LOG_DIR:-${_BENCH_REPO_ROOT}/logs/${lang}}"
  mkdir -p "$LOG_DIR"

  MODE="${1:-all-single}"
  FILTER_SER="${2:-}"
  FILTER_DATA="${3:-}"

  # Single Python invocation reads valid modes, reps, seed, run config, and dataset filter.
  local _BENCH_VALID_MODES="" _BENCH_REPS="" _BENCH_SEED="" _BENCH_RUN_CONFIG="" _BENCH_DATASET_FILTER="SKIP"
  local _env_out
  if _env_out="$(bench_read_config --runner-env "$lang" "$MODE" "${BENCHMARK_RUN_CONFIG:-}" 2>/dev/null)"; then
    eval "$_env_out"
  else
    _BENCH_VALID_MODES="smoke all-single full research"
    _BENCH_REPS="$(bench_mode_reps "$MODE")"
    _BENCH_SEED="${BENCHMARK_SEED:-42}"
    _BENCH_RUN_CONFIG="${BENCHMARK_RUN_CONFIG:-$(bench_run_config_for_mode "$MODE")}"
    _BENCH_DATASET_FILTER="SKIP"
  fi

  local valid_modes="${_BENCH_VALID_MODES:-smoke all-single full research}"
  case " $valid_modes custom " in
    *" $MODE "*) ;;
    *)
      echo "Usage: ${BASH_SOURCE[1]:-$0} [smoke|all-single|full|research|custom] [serializerFilter] [dataFilter]"
      echo "  custom: ${BASH_SOURCE[1]:-$0} custom <reps> [serializerFilter] [dataFilter]"
      echo "  dataFilter type_ids: message|document|telemetry|strings|event (smoke default: message)"
      exit 1
      ;;
  esac

  if [[ "$MODE" == "custom" ]]; then
    REPS="${2:-10}"
    FILTER_SER="${3:-}"
    FILTER_DATA="${4:-}"
  else
    REPS="${_BENCH_REPS:-10}"
    if [[ "$MODE" == "smoke" ]]; then
      FILTER_SER="${FILTER_SER:-$smoke_ser}"
      if [[ -z "${BENCHMARK_RUN_CONFIG:-}" ]]; then
        FILTER_DATA="${FILTER_DATA:-message}"
      fi
    fi
  fi

  export BENCHMARK_TS="${BENCHMARK_TS:-$(date +%Y-%m-%d-%H%M%S)}"
  export BENCHMARK_SEED="${BENCHMARK_SEED:-${_BENCH_SEED:-42}}"
  export BENCHMARK_MODE="${BENCHMARK_MODE:-$MODE}"
  export BENCHMARK_REPETITIONS="${BENCHMARK_REPETITIONS:-$REPS}"
  export BENCHMARK_REPO_ROOT="${BENCHMARK_REPO_ROOT:-${_BENCH_REPO_ROOT}}"
  export BENCHMARK_LANGUAGE="${BENCHMARK_LANGUAGE:-$lang}"
  export BENCHMARK_RUN_CONFIG="${BENCHMARK_RUN_CONFIG:-$_BENCH_RUN_CONFIG}"

  if [[ -z "${FILTER_SER:-}" && "$_BENCH_DATASET_FILTER" != "SKIP" && -n "$_BENCH_DATASET_FILTER" ]]; then
    FILTER_SER="$_BENCH_DATASET_FILTER"
    echo "[INFO] serializer data set filter ($lang): $FILTER_SER"
  fi

  ARGS=("$REPS")
  if [[ -n "$FILTER_SER" ]]; then
    ARGS+=("$FILTER_SER")
  fi
  if [[ -n "$FILTER_DATA" ]]; then
    ARGS+=("$FILTER_DATA")
  fi
}

# Capture run environment metadata into <timestamp>.configs.json (if not already
# written by the runner itself), optionally fail on errors.csv, and print completion.
#   bench_finish_runner [display_label]
bench_finish_runner() {
  local label="${1:-${BENCHMARK_LANGUAGE:-benchmark}}"
  local csv="$LOG_DIR/${BENCHMARK_TS}.csv"
  if [[ ! -f "$csv" && -n "${BENCHMARK_LANGUAGE:-}" && -f "$LOG_DIR/${BENCHMARK_LANGUAGE}/${BENCHMARK_TS}.csv" ]]; then
    csv="$LOG_DIR/${BENCHMARK_LANGUAGE}/${BENCHMARK_TS}.csv"
  fi
  local env_json="${csv%.csv}.configs.json"
  local err_csv="${csv%.csv}.errors.csv"
  if [[ -f "$csv" && ! -f "$env_json" ]]; then
    local py
    py="$(bench_config_py)"
    if BENCHMARK_TS="${BENCHMARK_TS}" BENCHMARK_LANGUAGE="${BENCHMARK_LANGUAGE:-}" \
        PYTHONPATH="${_BENCH_REPO_ROOT}/analysis/src${PYTHONPATH:+:$PYTHONPATH}" \
        "$py" -m benchmark_analysis.environment "$csv" >/dev/null 2>&1; then
      echo "[INFO] Run config captured -> $env_json"
    else
      echo "[WARN] Could not write configs.json (analysis package optional for standalone runs)"
    fi
  fi
  if [[ "${BENCHMARK_FAIL_ON_ERRORS:-0}" == "1" && -f "$err_csv" ]]; then
    local err_rows
    err_rows="$(tail -n +2 "$err_csv" | wc -l 2>/dev/null || echo 0)"
    if (( err_rows > 0 )); then
      echo "[ERROR] ${label} wrote ${err_rows} error row(s) to $err_csv" >&2
      cat "$err_csv" >&2
      return 1
    fi
  fi
  echo "[SUCCESS] ${label} logs in $(dirname "$csv")"
}
