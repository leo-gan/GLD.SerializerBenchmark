#!/usr/bin/env bash
# Spec-compliance runner — the quality counterpart to run-all-benchmarks.sh.
#
# Performance:  ./scripts/run-all-benchmarks.sh
# Compliance:   ./scripts/run-compliance.sh
#
# Library deviations print RFC/spec URLs and do not fail the process.
# Exit 2 only if the catalog cannot be loaded.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# shellcheck source=lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; NC='\033[0m'

DETAILED=false
JSON_OUT=""
FORMATS=()
ADAPTERS=()
LANGS=()

print_usage() {
    cat << USAGE
Usage: $(basename "$0") [OPTIONS]

Run serialization compliance suites (JSON, YAML, TOML, CBOR, MessagePack,
schema/binary cousins, Ion, UBJSON, Smile).
This is the spec-quality counterpart to run-all-benchmarks.sh: same libraries,
cited RFC/spec sections, no timings.

OPTIONS:
    -f, --format NAME     Limit to a format (repeatable): json yaml toml toon cbor msgpack protobuf avro bson flatbuffers ion ubjson smile amf0 amf3 kiln
    -s, --serializer NAME Limit to a serializer (repeatable): json orjson msgspec yaml …
    -l, --lang NAME       Limit to a language id (repeatable): python javascript go rust java kotlin csharp php swift zig mojo cpp c fortran
    -d, --detailed        Print every case, not only the summary and failures
    -o, --json-out PATH   Write the machine-readable report (default: logs/compliance/<ts>.json)
    -h, --help            Show this help message

Examples:
    ./scripts/run-compliance.sh
    ./scripts/run-compliance.sh --format json --serializer orjson
    ./scripts/run-compliance.sh --lang mojo --lang zig --lang swift
    ./scripts/run-compliance.sh --detailed
USAGE
}

want_lang() {
    local id="$1"
    if [[ ${#LANGS[@]} -eq 0 ]]; then
        return 0
    fi
    local x
    for x in "${LANGS[@]}"; do
        [[ "$x" == "$id" ]] && return 0
    done
    return 1
}

while [[ $# -gt 0 ]]; do
    case $1 in
        -f|--format) FORMATS+=("$2"); shift 2 ;;
        -s|--serializer|-a|--adapter) ADAPTERS+=("$2"); shift 2 ;;
        -l|--lang) LANGS+=("$2"); shift 2 ;;
        -d|--detailed) DETAILED=true; shift ;;
        -o|--json-out) JSON_OUT="$2"; shift 2 ;;
        -h|--help) print_usage; exit 0 ;;
        *) echo "Unknown option: $1" >&2; print_usage; exit 1 ;;
    esac
done

export PATH="${HOME}/.local/go/bin:${HOME}/.cargo/bin:${HOME}/.dotnet:${HOME}/.local/bin:${HOME}/.local/php/bin:${HOME}/.local/maven/bin:${HOME}/.local/jdk-21/bin:${HOME}/.local/zig:${HOME}/.local/share/swiftly/bin:${PATH}"
if [[ -f "${HOME}/.local/share/swiftly/env.sh" ]]; then
    # shellcheck disable=SC1091
    source "${HOME}/.local/share/swiftly/env.sh"
fi
if [[ -x "${HOME}/.pixi/bin/pixi" ]]; then
    export PATH="${HOME}/.pixi/bin:${PATH}"
fi

if ! command -v uv >/dev/null 2>&1; then
    echo -e "${RED}Error: uv not found. Run: ./scripts/install-host-requirements.sh python${NC}" >&2
    exit 1
fi

TS=$(date +%Y-%m-%d-%H%M%S)
LOG_DIR="$PROJECT_ROOT/logs/compliance"
mkdir -p "$LOG_DIR"
if [[ -z "$JSON_OUT" ]]; then
    JSON_OUT="$LOG_DIR/${TS}.json"
fi

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Serializer Compliance Runner${NC}"
echo -e "${BLUE}============================================${NC}"
echo -e "Corpus: ${YELLOW}compliance/data/${NC}"
echo -e "Report: ${YELLOW}$JSON_OUT${NC}"
if [[ ${#FORMATS[@]} -gt 0 ]]; then
    echo -e "Formats: ${YELLOW}${FORMATS[*]}${NC}"
fi
if [[ ${#ADAPTERS[@]} -gt 0 ]]; then
    echo -e "Serializers: ${YELLOW}${ADAPTERS[*]}${NC}"
fi
if [[ ${#LANGS[@]} -gt 0 ]]; then
    echo -e "Languages: ${YELLOW}${LANGS[*]}${NC}"
fi
echo ""

STATUS=0
if want_lang python; then
    PY_DIR="$PROJECT_ROOT/python"
    cd "$PY_DIR"
    uv sync --quiet
    "$PY_DIR/scripts/build-kiln-asm-ext.sh"

    ARGS=(--json-out "$JSON_OUT")
    if [[ "$DETAILED" == true ]]; then
        ARGS+=(--detailed)
    fi
    for f in "${FORMATS[@]+"${FORMATS[@]}"}"; do
        ARGS+=(--format "$f")
    done
    for a in "${ADAPTERS[@]+"${ADAPTERS[@]}"}"; do
        ARGS+=(--serializer "$a")
    done

    export PYTHONPATH="$PY_DIR/src${PYTHONPATH:+:$PYTHONPATH}"
    set +e
    uv run python -m compliance "${ARGS[@]}"
    STATUS=$?
    set -e
    if [[ "$STATUS" -eq 0 ]]; then
        cp -f "$JSON_OUT" "$LOG_DIR/latest-python.json"
    fi
fi

fmt_args=()
for f in "${FORMATS[@]+"${FORMATS[@]}"}"; do
    fmt_args+=(--format "$f")
done

run_lang() {
    local lang="$1"
    shift
    echo ""
    echo -e "${BLUE}${lang} compliance…${NC}"
    local out="$LOG_DIR/${TS}-${lang}.json"
    set +e
    "$@" --json-out "$out" "${fmt_args[@]+"${fmt_args[@]}"}"
    local st=$?
    set -e
    if [[ "$st" -eq 0 && -s "$out" ]]; then
        cp -f "$out" "$LOG_DIR/latest-${lang}.json"
    else
        echo -e "${YELLOW}⚠ ${lang} compliance exited ${st}${NC}"
    fi
}

if want_lang javascript && command -v node >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/javascript/src/compliance.mjs" ]]; then
    "$PROJECT_ROOT/javascript/scripts/build-kiln-asm-napi.sh" || true
    run_lang javascript env -C "$PROJECT_ROOT/javascript" node src/compliance.mjs
fi
if want_lang go && command -v go >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/go/compliance/main.go" ]]; then
    if [[ ! -f "$PROJECT_ROOT/build/kiln-asm/libkiln_asm_bench.a" && -x "$PROJECT_ROOT/scripts/build-kiln-asm-bench.sh" ]]; then
        "$PROJECT_ROOT/scripts/build-kiln-asm-bench.sh" || true
    fi
    run_lang go env -C "$PROJECT_ROOT/go" go run ./compliance
fi
if want_lang rust && command -v cargo >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/rust/src/bin/compliance.rs" ]]; then
    run_lang rust env -C "$PROJECT_ROOT/rust" cargo run --quiet --bin compliance --
fi
if want_lang java && command -v mvn >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/java/src/main/java/benchmark/Compliance.java" ]]; then
    echo ""
    echo -e "${BLUE}java compliance…${NC}"
    JAVA_OUT="$LOG_DIR/${TS}-java.json"
    # exec.args is a plugin-wide property. Passing it during compile replaces the
    # sbe-tool command line, so generate sources first, then run Compliance.
    set +e
    (
        cd "$PROJECT_ROOT/java" || exit 1
        mvn -q -DskipTests compile || exit $?
        # exec:java runs inside the Maven JVM. Arrow and Agrona need these opens.
        JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:-} --add-opens=java.base/java.lang=ALL-UNNAMED --add-opens=java.base/java.util=ALL-UNNAMED --add-opens=java.base/java.lang.reflect=ALL-UNNAMED --add-opens=java.base/java.io=ALL-UNNAMED --add-opens=java.base/java.nio=org.apache.arrow.memory.core,ALL-UNNAMED --add-opens=java.base/jdk.internal.misc=ALL-UNNAMED" \
            mvn -q -DskipTests exec:java -Dexec.mainClass=benchmark.Compliance -Dexec.args="--json-out ${JAVA_OUT} ${fmt_args[*]}"
    )
    JAVA_ST=$?
    set -e
    if [[ "$JAVA_ST" -eq 0 && -s "$JAVA_OUT" ]]; then
        cp -f "$JAVA_OUT" "$LOG_DIR/latest-java.json"
    else
        echo -e "${YELLOW}⚠ java compliance exited ${JAVA_ST}${NC}"
    fi
fi
if want_lang kotlin && [[ -x "$PROJECT_ROOT/kotlin/gradlew" && -f "$PROJECT_ROOT/kotlin/src/main/kotlin/benchmark/Compliance.kt" ]]; then
    echo ""
    echo -e "${BLUE}kotlin compliance…${NC}"
    KT_OUT="$LOG_DIR/${TS}-kotlin.json"
    set +e
    (cd "$PROJECT_ROOT/kotlin" && ./gradlew -q run --args="compliance --json-out ${KT_OUT} ${fmt_args[*]}")
    KT_ST=$?
    set -e
    if [[ "$KT_ST" -eq 0 && -s "$KT_OUT" ]]; then
        cp -f "$KT_OUT" "$LOG_DIR/latest-kotlin.json"
    else
        echo -e "${YELLOW}⚠ kotlin compliance exited ${KT_ST}${NC}"
    fi
fi
if want_lang csharp && command -v dotnet >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/c-sharp/src/Compliance.cs" ]]; then
    echo ""
    echo -e "${BLUE}csharp compliance…${NC}"
    CS_DLL="$PROJECT_ROOT/c-sharp/src/bin/Release/net10.0/GLD.SerializerBenchmark.dll"
    # A DLL left from an earlier run hides a new adapter. Rebuild when sources are newer.
    if [[ ! -f "$CS_DLL" ]] || find "$PROJECT_ROOT/c-sharp/src" -name '*.cs' -newer "$CS_DLL" | grep -q .; then
        (cd "$PROJECT_ROOT/c-sharp/src" && dotnet build -c Release --nologo -v q) || true
    fi
    CS_PART="$LOG_DIR/csharp-parts"
    mkdir -p "$CS_PART"
    CS_SERS=(
        "System.Text.Json" "Json.Net" "Json.Net (Helper)" "SpanJson" "Utf8Json" "NetJSON"
        "ShapeShift.Json" "ShapeShift.Cbor" "ShapeShift.MsgPack" "ShapeShift.Toml" "ShapeShift.Yaml"
        "fastJson" "ServiceStack Json" "FsPicklerJson" "MS DataContract Json" "MS Bond Json"
        "YamlDotNet" "Toon.Format" "ToonNet" "Corvus.Toon" "SharpYaml" "MessagePack-CSharp" "Amazon.IonDotnet" "Nerdbank.MessagePack" "Google.Protobuf" "ProtoBuf"
        "LightProto" "Apache.Avro" "MS Bond Compact" "MS Bond Fast" "FlatSharp"
        "arrow-ipc" "parquet" "parquet-uncompressed" "PureHDF" "gld-kiln-asm"
    )
    # NetJSON and ShapeShift use a per-case timeout inside Compliance.cs.
    export DOTNET_GCHeapHardLimit="${DOTNET_GCHeapHardLimit:-0x80000000}"
    for s in "${CS_SERS[@]}"; do
        safe=$(echo "$s" | tr ' /()' '____')
        part="$CS_PART/${safe}.json"
        set +e
        # NetJSON spends about seven minutes on the JSON catalogs. 180s drops the row.
        timeout 900 dotnet "$CS_DLL" compliance --serializer "$s" --json-out "$part" "${fmt_args[@]+"${fmt_args[@]}"}"
        st=$?
        set -e
        if [[ $st -ne 0 || ! -s "$part" ]]; then
            echo -e "${YELLOW}⚠ csharp ${s} exited ${st}${NC}"
            rm -f "$part" "$part.part"
        fi
    done
    CS_OUT="$LOG_DIR/${TS}-csharp.json"
    python3 "$PROJECT_ROOT/compliance/scripts/merge_parts.py" merge "$CS_PART" "$CS_OUT" --lang csharp
    if [[ -s "$CS_OUT" ]]; then
        cp -f "$CS_OUT" "$LOG_DIR/latest-csharp.json"
    fi
fi
if want_lang php && command -v php >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/php/src/compliance.php" ]]; then
    run_lang php php "$PROJECT_ROOT/php/src/compliance.php"
fi
SWIFT_COMPLIANCE=""
if want_lang swift && command -v swift >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/swift/Package.swift" ]]; then
    SWIFT_BIN_DIR="$(cd "$PROJECT_ROOT/swift" && swift build -c release --show-bin-path 2>/dev/null || true)"
    if [[ -n "$SWIFT_BIN_DIR" && -x "$SWIFT_BIN_DIR/Compliance" ]]; then
        SWIFT_COMPLIANCE="$SWIFT_BIN_DIR/Compliance"
    fi
fi
if want_lang swift && [[ -z "$SWIFT_COMPLIANCE" ]]; then
    for p in "$PROJECT_ROOT"/swift/.build/*/release/Compliance; do
        if [[ -x "$p" ]]; then SWIFT_COMPLIANCE="$p"; break; fi
    done
fi
if want_lang swift && [[ -n "$SWIFT_COMPLIANCE" ]]; then
    run_lang swift "$SWIFT_COMPLIANCE"
elif want_lang swift && command -v swift >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/swift/compliance.swift" ]]; then
    run_lang swift swift "$PROJECT_ROOT/swift/compliance.swift"
fi
NLOHMANN="$PROJECT_ROOT/cpp/third_party/nlohmann_json/include"
if want_lang cpp && command -v g++ >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/cpp/src/compliance.cpp" && -d "$NLOHMANN" ]]; then
    CPP_BIN="$LOG_DIR/compliance-cpp"
    CPP_INC=(-I"$NLOHMANN" -I"$PROJECT_ROOT/cpp/gen/sbe")
    if [[ -f "$PROJECT_ROOT/cpp/third_party/safetensors-cpp/safetensors.hh" ]]; then
        CPP_INC+=(-I"$PROJECT_ROOT/cpp/third_party/safetensors-cpp")
    fi
    CPP_DEFS=()
    CPP_LINK=()
    CPP_LIBS=()
    ARROW_ROOT="${ARROW_ROOT:-/tmp/arrow-prefix/usr}"
    ARROW_LIBDIR=""
    if [[ -f "$ARROW_ROOT/include/arrow/api.h" ]]; then
        if [[ -f "$ARROW_ROOT/lib/x86_64-linux-gnu/libarrow.so" ]]; then
            ARROW_LIBDIR="$ARROW_ROOT/lib/x86_64-linux-gnu"
        elif [[ -f "$ARROW_ROOT/lib/libarrow.so" ]]; then
            ARROW_LIBDIR="$ARROW_ROOT/lib"
        fi
    fi
    if [[ -n "$ARROW_LIBDIR" && -f "$ARROW_LIBDIR/libparquet.so" && -f "$ARROW_LIBDIR/libthrift.so" ]]; then
        CPP_INC+=(-I"$ARROW_ROOT/include")
        CPP_LIBS+=("$ARROW_LIBDIR/libparquet.so" "$ARROW_LIBDIR/libarrow.so" "$ARROW_LIBDIR/libthrift.so")
        CPP_DEFS+=(-DCOMPLIANCE_WITH_ARROW=1)
        CPP_LINK+=(-pthread -Wl,--disable-new-dtags "-Wl,-rpath,$ARROW_LIBDIR")
    fi
    if pkg-config --exists hdf5; then
        # highfive's compliance row calls H5Fis_hdf5. HighFive has no signature API.
        CPP_DEFS+=(-DCOMPLIANCE_WITH_HDF5=1)
        CPP_INC+=($(pkg-config --cflags hdf5))
        CPP_LIBS+=($(pkg-config --libs hdf5))
    fi
    for d in rapidjson/include glaze/include ArduinoJson/src jsoncons/include msgpack-c/include flatbuffers/include yaml-cpp/include; do
        if [[ -d "$PROJECT_ROOT/cpp/third_party/$d" ]]; then
            CPP_INC+=(-I"$PROJECT_ROOT/cpp/third_party/$d")
        fi
    done
    SIMDJSON_LIB="$PROJECT_ROOT/cpp/third_party/_fetch/simdjson-build/libsimdjson.a"
    if [[ -f "$SIMDJSON_LIB" && -d "$PROJECT_ROOT/cpp/third_party/simdjson/singleheader" ]]; then
        CPP_DEFS+=(-DCOMPLIANCE_WITH_SIMDJSON=1)
        CPP_INC+=(-I"$PROJECT_ROOT/cpp/third_party/simdjson/singleheader")
        CPP_LIBS+=("$SIMDJSON_LIB")
    fi
    YYJSON_LIB="$PROJECT_ROOT/cpp/third_party/_fetch/yyjson-build/libyyjson.a"
    if [[ -f "$YYJSON_LIB" && -d "$PROJECT_ROOT/cpp/third_party/yyjson/src" ]]; then
        CPP_DEFS+=(-DCOMPLIANCE_WITH_YYJSON=1)
        CPP_INC+=(-I"$PROJECT_ROOT/cpp/third_party/yyjson/src")
        CPP_LIBS+=("$YYJSON_LIB")
    fi
    YAML_LIB="$PROJECT_ROOT/cpp/third_party/_fetch/yaml_cpp-build/libyaml-cpp.a"
    if [[ -f "$YAML_LIB" ]]; then
        CPP_LIBS+=("$YAML_LIB")
    fi
    KILN_ASM_LIB="$PROJECT_ROOT/build/kiln-asm/libkiln_asm_bench.a"
    if [[ -f "$KILN_ASM_LIB" && -d "$PROJECT_ROOT/build/kiln-asm/include" ]]; then
        CPP_DEFS+=(-DCOMPLIANCE_WITH_KILN_ASM=1)
        CPP_INC+=(-I"$PROJECT_ROOT/build/kiln-asm/include")
        CPP_LIBS+=("$KILN_ASM_LIB")
    fi
    if [[ ! -x "$CPP_BIN" || "$PROJECT_ROOT/cpp/src/compliance.cpp" -nt "$CPP_BIN" ]]; then
        g++ -O2 -std=c++20 "${CPP_DEFS[@]}" "${CPP_INC[@]}" "$PROJECT_ROOT/cpp/src/compliance.cpp" "${CPP_LIBS[@]}" "${CPP_LINK[@]}" -o "$CPP_BIN" || true
    fi
    if [[ -x "$CPP_BIN" ]]; then
        run_lang cpp "$CPP_BIN"
    fi
fi
ZIG_BIN=""
if command -v zig >/dev/null 2>&1; then
    ZIG_BIN="$(command -v zig)"
elif [[ -x "${HOME}/.local/zig/zig" ]]; then
    ZIG_BIN="${HOME}/.local/zig/zig"
fi
if want_lang zig && [[ -n "$ZIG_BIN" && -f "$PROJECT_ROOT/zig/build.zig" ]]; then
    echo ""
    echo -e "${BLUE}zig compliance…${NC}"
    (cd "$PROJECT_ROOT/zig" && "$ZIG_BIN" build -Doptimize=ReleaseSafe) || true
    ZIG_EXE="$PROJECT_ROOT/zig/zig-out/bin/compliance"
    if [[ -x "$ZIG_EXE" ]]; then
        ZIG_PART="$LOG_DIR/zig-parts"
        mkdir -p "$ZIG_PART"
        ZIG_FMTS=(json yaml toml protobuf msgpack capnp cbor flatbuffers zon arrow avro)
        if [[ ${#FORMATS[@]} -gt 0 ]]; then
            ZIG_FMTS=("${FORMATS[@]}")
        fi
        for zf in "${ZIG_FMTS[@]}"; do
            zpart="$ZIG_PART/${zf}.json"
            set +e
            timeout 120 "$ZIG_EXE" --format "$zf" --json-out "$zpart"
            zst=$?
            set -e
            if [[ $zst -ne 0 || ! -s "$zpart" ]]; then
                echo -e "${YELLOW}⚠ zig ${zf} exited ${zst}${NC}"
                rm -f "$zpart"
            fi
        done
        ZIG_OUT="$LOG_DIR/${TS}-zig.json"
        python3 "$PROJECT_ROOT/compliance/scripts/merge_parts.py" merge "$ZIG_PART" "$ZIG_OUT" --lang zig
        if [[ -s "$ZIG_OUT" ]]; then
            cp -f "$ZIG_OUT" "$LOG_DIR/latest-zig.json"
        fi
    fi
fi
if want_lang fortran && [[ -f "$PROJECT_ROOT/fortran/app/compliance.f90" ]]; then
    echo ""
    echo -e "${BLUE}fortran compliance…${NC}"
    FORTRAN_OUT="$LOG_DIR/${TS}-fortran.json"
    set +e
    (
        cd "$PROJECT_ROOT/fortran"
        # shellcheck disable=SC1091
        source scripts/fpm-env.sh
        export PATH="${HOME}/.local/bin:${PATH}"
        fpm build --profile release
    )
    build_st=$?
    set -e
    if [[ "$build_st" -ne 0 ]]; then
        echo -e "${YELLOW}⚠ fortran compliance failed to build${NC}"
    else
        FMT_ARGS=()
        for f in "${FORMATS[@]+"${FORMATS[@]}"}"; do
            FMT_ARGS+=(--format "$f")
        done
        for s in "${ADAPTERS[@]+"${ADAPTERS[@]}"}"; do
            FMT_ARGS+=(--serializer "$s")
        done
        python3 "$PROJECT_ROOT/fortran/scripts/compliance_report.py" --out "$FORTRAN_OUT" "${FMT_ARGS[@]+"${FMT_ARGS[@]}"}" || true
        if [[ -s "$FORTRAN_OUT" ]]; then
            cp -f "$FORTRAN_OUT" "$LOG_DIR/latest-fortran.json"
        fi
    fi
fi
CJSON_H="$PROJECT_ROOT/c/third_party/cJSON/cJSON.h"
if want_lang mojo && command -v pixi >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/mojo/src/compliance.mojo" ]]; then
    echo ""
    echo -e "${BLUE}mojo compliance…${NC}"
    MOJO_OUT="$LOG_DIR/${TS}-mojo.json"
    MOJO_BIN="$LOG_DIR/mojo-compliance"
    MOJO_PART="$LOG_DIR/mojo-parts"
    rm -rf "$MOJO_PART"
    mkdir -p "$MOJO_PART"
    (
        cd "$PROJECT_ROOT/mojo"
        if [[ ! -d .pixi/envs/default ]]; then
            pixi install
        fi
        if [[ ! -d vendor/gldjson_src ]]; then
            ./scripts/fetch-vendors.sh
        fi
        pixi run mojo build \
            -I src -I vendor/cbor_src -I vendor/pb_src -I vendor/toml_src \
            -I vendor/ehsanmok_src -I vendor/gldjson_src -I vendor/yaml_src \
            -I vendor/msgpack_src -I vendor/fb_src -I vendor/avro_src \
            -I vendor/emberjson_src -I vendor/bson_src \
            -I vendor/ion_src -I vendor/smile_src -I vendor/gldtoml_src \
            -I vendor/arrow_src -I vendor/parquet_src -I vendor/hdf5_src \
            -I vendor/kiln_src \
            src/compliance.mojo -o "$MOJO_BIN"
    ) || true
    if [[ -x "$MOJO_BIN" ]]; then
        python3 "$PROJECT_ROOT/compliance/scripts/merge_parts.py" split-mojo "$PROJECT_ROOT/compliance/data" "$MOJO_PART"
        for chunk in "$MOJO_PART"/*.json; do
            [[ "$chunk" == *-out.json ]] && continue
            list="$chunk.list"
            printf '%s\n' "$chunk" > "$list"
            out="${chunk%.json}-out.json"
            set +e
            timeout 25 "$MOJO_BIN" --json-out "$out" --list "$list" "${fmt_args[@]+"${fmt_args[@]}"}"
            st=$?
            set -e
            if [[ $st -eq 124 ]]; then
                echo -e "${YELLOW}⚠ mojo chunk $(basename "$chunk") timed out${NC}"
                python3 "$PROJECT_ROOT/compliance/scripts/merge_parts.py" timeout-mojo \
                    "$chunk" "$out" "$PROJECT_ROOT/compliance/serializer-standards.json"
            elif [[ $st -ne 0 || ! -s "$out" ]]; then
                echo -e "${YELLOW}⚠ mojo chunk $(basename "$chunk") exited ${st}${NC}"
                rm -f "$out"
            fi
        done
        KILN_V2_BIN="$LOG_DIR/mojo-compliance-kiln-v2"
        (
            cd "$PROJECT_ROOT/mojo"
            pixi run mojo build \
                -I src -I vendor/emberjson_src -I vendor/kiln_v2_src \
                src/compliance_kiln_v2.mojo -o "$KILN_V2_BIN"
        ) || true
        if [[ -x "$KILN_V2_BIN" ]]; then
            "$KILN_V2_BIN" \
                --catalog "$PROJECT_ROOT/compliance/data/kiln/v2.json" \
                --json-out "$MOJO_PART/kiln-v2-out.json" \
                || echo -e "${YELLOW}⚠ kiln v2 compliance exited $?${NC}"
        else
            echo -e "${YELLOW}⚠ kiln v2 compliance failed to build${NC}"
        fi
        python3 "$PROJECT_ROOT/compliance/scripts/merge_parts.py" merge "$MOJO_PART" "$MOJO_OUT" --lang mojo --pattern "*-out.json"
        if [[ -s "$MOJO_OUT" ]]; then
            cp -f "$MOJO_OUT" "$LOG_DIR/latest-mojo.json"
        fi
    else
        echo -e "${YELLOW}⚠ mojo compliance failed to build${NC}"
    fi
fi
if want_lang c && command -v cmake >/dev/null 2>&1 && [[ -f "$PROJECT_ROOT/c/CMakeLists.txt" ]]; then
    echo ""
    echo -e "${BLUE}c compliance (mapping-driven)…${NC}"
    cmake -S "$PROJECT_ROOT/c" -B "$PROJECT_ROOT/c/build" -DCMAKE_BUILD_TYPE=Release >/dev/null
    if cmake --build "$PROJECT_ROOT/c/build" --target c_compliance -j"$(nproc 2>/dev/null || echo 2)"; then
        run_lang c "$PROJECT_ROOT/c/build/c_compliance"
    else
        echo -e "${YELLOW}⚠ c_compliance failed to build${NC}"
    fi
fi

echo ""
if [[ "$STATUS" -eq 0 ]]; then
    echo -e "${GREEN}✓ Compliance catalog finished${NC} (library misses are listed above; they are not a runner failure)"
    if [[ ${#FORMATS[@]} -eq 0 && ${#ADAPTERS[@]} -eq 0 && ${#LANGS[@]} -eq 0 ]]; then
        cp -f "$JSON_OUT" "$LOG_DIR/latest.json"
    fi
    if [[ ${#FORMATS[@]} -eq 0 && ${#ADAPTERS[@]} -eq 0 ]]; then
        # Kiln 0.2.0 ports and Fortran gld-arrow are scored outside the
        # language runners. Re-apply those rows after a runner rewrites
        # latest-<lang>.json, then build the dashboard gzip once.
        echo -e "${BLUE}Splicing Kiln ports and Fortran Arrow…${NC}"
        python3 "$PROJECT_ROOT/compliance/scripts/publish_extra_compliance.py" \
            "$PROJECT_ROOT/compliance/results" \
            || echo -e "${YELLOW}⚠ Kiln/Arrow splice failed; syncing the reports as they stand${NC}"
        echo -e "${BLUE}Syncing Dashboard payload…${NC}"
        if python3 "$PROJECT_ROOT/dashboard/scripts/sync-compliance.py"; then
            echo -e "${GREEN}✓ Dashboard data/compliance.json updated${NC}"
        else
            echo -e "${YELLOW}⚠ Dashboard sync skipped or failed${NC}"
        fi
    else
        echo -e "${YELLOW}Filtered format/serializer run — Dashboard payload left unchanged${NC}"
    fi
elif [[ "$STATUS" -eq 2 ]]; then
    echo -e "${RED}✗ Catalog could not be loaded${NC}"
else
    echo -e "${RED}✗ Compliance runner exited $STATUS${NC}"
fi
exit "$STATUS"
