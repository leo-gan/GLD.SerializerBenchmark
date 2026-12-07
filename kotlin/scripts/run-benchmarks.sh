#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KOTLIN_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$KOTLIN_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

bench_init_runner kotlin kotlinx-json "$@"
bench_require_jdk21 kotlin

cd "$KOTLIN_DIR"
CP_FILE="$KOTLIN_DIR/build/runtime-classpath.txt"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -s "$CP_FILE" ]]; then
  echo "[INFO] Building Kotlin benchmark (mode=$MODE reps=$REPS seed=$BENCHMARK_SEED) $(java -version 2>&1 | head -1)"
  bench_ensure_kiln_asm jni
  GRADLEW="$KOTLIN_DIR/gradlew"
  if [[ ! -x "$GRADLEW" ]]; then
    echo "[ERROR] gradle wrapper missing at $GRADLEW" >&2
    exit 1
  fi
  "$GRADLEW" -q writeRuntimeClasspath -x test
fi

KT_ARGS=("--reps" "$REPS" "--log-dir" "$LOG_DIR")
if [[ -n "$FILTER_SER" ]]; then
  KT_ARGS+=("--serializer" "$FILTER_SER")
fi
if [[ -n "$FILTER_DATA" ]]; then
  KT_ARGS+=("--data" "$FILTER_DATA")
fi

JAVA_OPTS="${JAVA_OPTS:-} --add-opens java.base/java.lang=ALL-UNNAMED --add-opens java.base/java.util=ALL-UNNAMED --add-opens java.base/java.lang.reflect=ALL-UNNAMED --add-opens java.base/java.text=ALL-UNNAMED --add-opens java.base/java.io=ALL-UNNAMED --add-opens java.base/java.nio=org.apache.arrow.memory.core,ALL-UNNAMED --add-opens java.base/jdk.internal.misc=ALL-UNNAMED"
CP="$(cat "$CP_FILE")"
echo "[INFO] Running: java $JAVA_OPTS -cp <classpath> benchmark.MainKt ${KT_ARGS[*]}"
# shellcheck disable=SC2086
java $JAVA_OPTS -cp "$CP" benchmark.MainKt "${KT_ARGS[@]}"

bench_finish_runner Kotlin
