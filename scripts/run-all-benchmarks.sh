#!/usr/bin/env bash
# Unified benchmark runner for all languages (registry from config/benchmark_config.yaml)
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# shellcheck source=lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; NC='\033[0m'

MODE="all-single"
GENERATE_ARTIFACTS=false
CHECK_REGRESSION=false
REGRESSION_THRESHOLD=""
SAVE_BASELINE=false
LANG_FILTER=""  # empty = all enabled

print_usage() {
    cat << USAGE
Usage: $(basename "$0") [OPTIONS]

Run serializer benchmarks for enabled languages (languages.*.enabled in
config/benchmark_config.yaml) and optionally generate reports.

OPTIONS:
    -m, --mode MODE             Mode from config modes: (default: all-single)
    -l, --lang LANG             Only run one language id from config
    -a, --analyze               Write stats JSON via analyze-benchmarks
    -r, --regression-check      Check for performance regressions
    -t, --threshold PERCENT     Regression threshold (default: regression.threshold_percent)
    -b, --save-baseline         Save current results as baseline
    -h, --help                  Show this help message

Reports default to reports/ (gitignored). For GitHub Pages snapshots, run
analyze-benchmarks (optionally -l LANG) and commit docs/.
USAGE
}

while [[ $# -gt 0 ]]; do
    case $1 in
        -m|--mode) MODE="$2"; shift 2 ;;
        -l|--lang) LANG_FILTER="$2"; shift 2 ;;
        -a|--analyze) GENERATE_ARTIFACTS=true; shift ;;
        -r|--regression-check) CHECK_REGRESSION=true; shift ;;
        -t|--threshold) REGRESSION_THRESHOLD="$2"; shift 2 ;;
        -b|--save-baseline) SAVE_BASELINE=true; shift ;;
        -h|--help) print_usage; exit 0 ;;
        *) echo "Unknown option: $1"; print_usage; exit 1 ;;
    esac
done

# Single Python invocation reads logs_root, reports_root, valid modes, reps, seed, runners.
eval "$(bench_read_config --orchestrator-env "$MODE")"
REGRESSION_THRESHOLD="${REGRESSION_THRESHOLD:-$DEFAULT_REGRESSION_THRESHOLD}"

case " $VALID_MODES " in
  *" $MODE "*) ;;
  *) echo -e "${RED}Error: Invalid mode '$MODE' (valid: $VALID_MODES)${NC}"; exit 1 ;;
esac

run_lang() {
    local id="$1" dir="$2" script="$3"
    if [[ -n "$LANG_FILTER" && "$LANG_FILTER" != "$id" ]]; then return 0; fi
    if [[ ! -x "$PROJECT_ROOT/$dir/$script" && ! -f "$PROJECT_ROOT/$dir/$script" ]]; then
        echo -e "${YELLOW}⚠ Skip $id (no runner at $dir/$script)${NC}"
        return 0
    fi
    echo -e "${BLUE}Running $id benchmarks...${NC}"
    cd "$PROJECT_ROOT/$dir"
    # The language list is this loop's stdin. A runner that reads stdin
    # (Maven does) would otherwise consume the remaining languages.
    if bash "$script" "$MODE" </dev/null; then
        echo -e "${GREEN}✓ $id benchmarks completed${NC}"
    else
        echo -e "${YELLOW}⚠ $id benchmarks failed or partially completed${NC}"
    fi
}

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Serializer Benchmark Runner${NC}"
echo -e "${BLUE}============================================${NC}"
echo -e "Config: ${YELLOW}$PROJECT_ROOT/config/benchmark_config.yaml${NC}"
echo -e "Mode: ${YELLOW}$MODE${NC} (reps=${MODE_REPS})  Lang filter: ${YELLOW}${LANG_FILTER:-all enabled}${NC}"
echo -e "Data model: ${YELLOW}v2${NC} (type_ids: message document telemetry strings event)"

# Timestamp used for all result files in this run so they share the same stem.
TS=$(date +%Y-%m-%d-%H%M%S)
export BENCHMARK_TS="$TS"
export BENCHMARK_SEED="${BENCHMARK_SEED:-$DEFAULT_SEED}"
echo -e "Run timestamp: ${YELLOW}$TS${NC}  seed: ${YELLOW}$BENCHMARK_SEED${NC}"

mkdir -p "$LOG_DIR" "$REPORT_DIR"

if [[ -z "$LANG_RUNNERS" ]]; then
    echo -e "${RED}Error: no enabled languages from config (bench_read_config --orchestrator-env)${NC}"
    exit 1
fi
ENABLED_LANGS=()
while IFS='|' read -r id runner_dir runner_script; do
    [[ -z "$id" ]] && continue
    ENABLED_LANGS+=("$id")
    run_lang "$id" "$runner_dir" "$runner_script"
done <<< "$LANG_RUNNERS"

echo ""
echo -e "${BLUE}Capturing missing run config sidecars (configs.json)...${NC}"
cd "$PROJECT_ROOT"
PY_BIN="$(bench_config_py)"
for lang in "${ENABLED_LANGS[@]}"; do
    f="$LOG_DIR/$lang/${BENCHMARK_TS}.csv"
    [[ -f "$f" ]] || f="$PROJECT_ROOT/logs/$lang/${BENCHMARK_TS}.csv"
    if [[ -f "$f" && ! -f "${f%.csv}.configs.json" ]]; then
        PYTHONPATH="$PROJECT_ROOT/analysis/src" "$PY_BIN" -m benchmark_analysis.environment "$f" >/dev/null 2>&1 \
            && echo -e "  $lang: ${GREEN}✓${NC} configs.json written" \
            || echo -e "  $lang: ${YELLOW}skipped${NC} (analysis package not available)"
    fi
done

echo ""
echo -e "${BLUE}Verifying Results...${NC}"
cd "$PROJECT_ROOT"
for lang in "${ENABLED_LANGS[@]}"; do
    f="$LOG_DIR/$lang/${BENCHMARK_TS}.csv"
    [[ -f "$f" ]] || f="$PROJECT_ROOT/logs/$lang/${BENCHMARK_TS}.csv"
    if [[ -f "$f" ]]; then
        n=$(tail -n +2 "$f" | wc -l 2>/dev/null || echo 0)
        echo -e "  $lang: ${GREEN}$n${NC} records  (${BENCHMARK_TS}.csv)"
    else
        echo -e "  $lang: ${YELLOW}no log${NC}"
    fi
done

if [ "$GENERATE_ARTIFACTS" = true ] || [ "$CHECK_REGRESSION" = true ] || [ "$SAVE_BASELINE" = true ]; then
    echo ""
    echo -e "${BLUE}Generating Reports...${NC}"
    ANALYSIS_ARGS=(--logs-root "$LOG_DIR" --config "$PROJECT_ROOT/config/benchmark_config.yaml")
    if [[ -n "$LANG_FILTER" ]]; then
        ANALYSIS_ARGS+=(-l "$LANG_FILTER")
    fi
    for lang in "${ENABLED_LANGS[@]}"; do
        f="$LOG_DIR/$lang/${BENCHMARK_TS}.csv"
        [[ -f "$f" ]] || f="$PROJECT_ROOT/logs/$lang/${BENCHMARK_TS}.csv"
        [[ -f "$f" ]] || continue
        ANALYSIS_ARGS+=(--logs "${lang}=${f}")
    done
    [ "$CHECK_REGRESSION" = true ] && ANALYSIS_ARGS+=(--check-regression --regression-threshold "$REGRESSION_THRESHOLD")
    [ "$SAVE_BASELINE" = true ] && ANALYSIS_ARGS+=(--save-baseline)
    if command -v analyze-benchmarks >/dev/null 2>&1; then
        analyze-benchmarks "${ANALYSIS_ARGS[@]}" || true
    else
        PYTHONPATH="$PROJECT_ROOT/analysis/src" "$PY_BIN" -m benchmark_analysis.cli "${ANALYSIS_ARGS[@]}" || true
    fi
fi

echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Benchmark Run Complete${NC}"
echo -e "${GREEN}============================================${NC}"
echo -e "Results: ${YELLOW}$LOG_DIR${NC}"
echo -e "Config:  ${YELLOW}$PROJECT_ROOT/config/benchmark_config.yaml${NC}"
