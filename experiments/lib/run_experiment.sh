#!/usr/bin/env bash
# Shared experiment runner. Called by experiments/<id>/run.sh.
# Called by experiments/<id>/run.sh with EXPERIMENT_DIR set (or inferred from caller).
set -euo pipefail

HERE="${EXPERIMENT_DIR:-$(cd "$(dirname "${BASH_SOURCE[1]}")" && pwd)}"
REPO="$(cd "$HERE/../.." && pwd)"
EXP_FOLDER="$(basename "$HERE")"
EXP_TAG="${EXP_TAG:-[exp-${EXP_FOLDER%%-*}]}"

# User-local toolchains (same places install-host-requirements.sh uses).
export PATH="${HOME}/.local/go/bin:${HOME}/.cargo/bin:${HOME}/.dotnet:${HOME}/.local/zig:${PATH}"

declare -A RUNNER=(
  [python]="$REPO/python/scripts/run-benchmarks.sh"
  [go]="$REPO/go/scripts/run-benchmarks.sh"
  [java]="$REPO/java/scripts/run-benchmarks.sh"
  [kotlin]="$REPO/kotlin/scripts/run-benchmarks.sh"
  [php]="$REPO/php/scripts/run-benchmarks.sh"
  [javascript]="$REPO/javascript/scripts/run-benchmarks.sh"
  [rust]="$REPO/rust/scripts/run-benchmarks.sh"
  [c]="$REPO/c/scripts/run-benchmarks.sh"
  [cpp]="$REPO/cpp/scripts/run-benchmarks.sh"
  [csharp]="$REPO/c-sharp/scripts/run-benchmarks.sh"
  [swift]="$REPO/swift/scripts/run-benchmarks.sh"
  [zig]="$REPO/zig/scripts/run-benchmarks.sh"
  [mojo]="$REPO/mojo/scripts/run-benchmarks.sh"
  [fortran]="$REPO/fortran/scripts/run-benchmarks.sh"
)

# experiment.yaml is the file to edit. run.yaml is written from it.
(
  cd "$REPO/analysis"
  uv run python "$REPO/experiments/lib/experiment_config.py" write-run "$HERE/experiment.yaml"
)

mapfile -t CONFIG_LANGS < <(
  cd "$REPO/analysis"
  uv run python "$REPO/experiments/lib/experiment_config.py" languages "$HERE/experiment.yaml"
)

if [[ $# -eq 0 ]]; then
  LANGS=("${CONFIG_LANGS[@]}")
else
  LANGS=("$@")
fi

export BENCHMARK_RUN_CONFIG="$HERE/run.yaml"
export BENCHMARK_REPO_ROOT="$REPO"
export BENCHMARK_SEED="${BENCHMARK_SEED:-42}"

if [[ -f "$HERE/python/save_sample.py" && "${SAVE_SAMPLE_WHEN:-always}" == "always" ]]; then
  (
    cd "$REPO/analysis"
    uv run python "$HERE/python/save_sample.py"
  )
fi

run_one() {
  local lang="$1"
  local script="${RUNNER[$lang]:-}"
  if [[ -z "$script" ]]; then
    echo "$EXP_TAG unknown language: $lang" >&2
    return 1
  fi
  if [[ ! -f "$script" ]]; then
    echo "$EXP_TAG missing runner: $script" >&2
    return 1
  fi

  local dest="$HERE/$lang"
  mkdir -p "$dest/logs"
  # Language id as the last folder name so the Python runner does not nest again.
  local log_dir="$dest/logs/$lang"
  mkdir -p "$log_dir"

  echo ""
  echo "$EXP_TAG ===== $lang ====="
  echo "$EXP_TAG logs: $log_dir"

  if [[ "$lang" == "python" && -f "$HERE/python/save_sample.py" && "${SAVE_SAMPLE_WHEN:-always}" == "python" ]]; then
    (
      cd "$REPO/analysis"
      uv run python "$HERE/python/save_sample.py"
    )
  fi

  if LOG_DIR="$log_dir" BENCHMARK_RUN_CONFIG="$HERE/run.yaml" \
      BENCHMARK_REPO_ROOT="$REPO" BENCHMARK_SEED="${BENCHMARK_SEED}" \
      bash "$script" full; then
    local csv
    csv="$(ls -1t "$log_dir"/*.csv 2>/dev/null | grep -v '\.errors\.csv$' | head -n1 || true)"
    if [[ -z "$csv" ]]; then
      echo "$EXP_TAG $lang: runner finished but no CSV" >&2
      return 1
    fi
    (
      cd "$REPO/analysis"
      uv run python "$HERE/summarize.py" --language "$lang" --csv "$csv"
    )
  else
    echo "$EXP_TAG $lang: runner failed" >&2
    return 1
  fi
}

failed=()
for lang in "${LANGS[@]}"; do
  if ! run_one "$lang"; then
    failed+=("$lang")
  fi
done

# --language already refreshed the combined results.json. --all rebuilds
# every language from leftover CSVs and would rewrite other languages.
if [[ $# -eq 0 ]]; then
  (
    cd "$REPO/analysis"
    uv run python "$HERE/summarize.py" --all
  )
fi

if [[ ${#failed[@]} -gt 0 ]]; then
  echo "$EXP_TAG failed: ${failed[*]}" >&2
  exit 1
fi
echo "$EXP_TAG all requested languages finished"
