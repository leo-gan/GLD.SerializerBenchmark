#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JAVA_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$JAVA_DIR/.." && pwd)"
# shellcheck source=../../scripts/lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

# Prefer user-local JDK 21+ and Maven
if [[ -x "${HOME}/.local/maven/bin/mvn" ]]; then
  export PATH="${HOME}/.local/maven/bin:${PATH}"
fi

bench_init_runner java jackson "$@"
bench_require_jdk21 java

cd "$JAVA_DIR"
CP_FILE="$JAVA_DIR/target/cp.txt"
if [[ "${BENCHMARK_SKIP_BUILD:-0}" != "1" || ! -d "$JAVA_DIR/target/classes" || ! -s "$CP_FILE" ]]; then
  if ! command -v mvn >/dev/null 2>&1; then
    echo "[ERROR] mvn not found. Run: ./scripts/install-host-requirements.sh java" >&2
    exit 1
  fi
  echo "[INFO] Building Java benchmark (mode=$MODE reps=$REPS seed=$BENCHMARK_SEED) $(java -version 2>&1 | head -1)"
  bash "$SCRIPT_DIR/fetch-gld-kiln.sh"
  bench_ensure_kiln_asm jni
  mvn -q compile
  if [[ ! -s "$CP_FILE" || "$JAVA_DIR/pom.xml" -nt "$CP_FILE" ]]; then
    mvn -q dependency:build-classpath -Dmdep.outputFile="$CP_FILE"
  fi
fi

JAVA_ARGS=("--reps" "$REPS" "--log-dir" "$LOG_DIR")
if [[ -n "$FILTER_SER" ]]; then
  JAVA_ARGS+=("--serializer" "$FILTER_SER")
fi
if [[ -n "$FILTER_DATA" ]]; then
  JAVA_ARGS+=("--data" "$FILTER_DATA")
fi

# Kryo / FST need reflective access on JDK 21.
JAVA_OPTS="${JAVA_OPTS:-} --add-opens java.base/java.lang=ALL-UNNAMED --add-opens java.base/java.util=ALL-UNNAMED --add-opens java.base/java.lang.reflect=ALL-UNNAMED --add-opens java.base/java.text=ALL-UNNAMED --add-opens java.base/java.io=ALL-UNNAMED --add-opens java.base/java.nio=ALL-UNNAMED --add-opens java.base/java.nio=org.apache.arrow.memory.core,ALL-UNNAMED --add-opens java.base/jdk.internal.misc=ALL-UNNAMED --add-opens java.base/sun.misc=ALL-UNNAMED"
CP="$JAVA_DIR/target/classes:$(cat "$CP_FILE")"
echo "[INFO] Running: java $JAVA_OPTS -cp <classpath> benchmark.Main ${JAVA_ARGS[*]}"
# shellcheck disable=SC2086
java $JAVA_OPTS -cp "$CP" benchmark.Main "${JAVA_ARGS[@]}"

bench_finish_runner Java
