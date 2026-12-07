#!/usr/bin/env bash
# Fetch and build vendored C serializer dependencies into c/third_party/
set -euo pipefail
# CMake 4 rejects cmake_minimum_required() older than 3.5. libcbor 0.11.0
# still declares 3.0. CMake 3.x ignores this variable.
export CMAKE_POLICY_VERSION_MINIMUM="${CMAKE_POLICY_VERSION_MINIMUM:-3.5}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
C_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TP="$C_DIR/third_party"
mkdir -p "$TP" "$TP/_build" "$TP/_prefix"

download() {
  local name="$1" url="$2"
  # Drain find after head to avoid SIGPIPE under set -o pipefail when many matches exist.
  if [ -d "$TP/$name" ] && [ -n "$(find "$TP/$name" \( -name '*.c' -o -name '*.h' \) -print | { head -n 1; cat >/dev/null; })" ]; then
    echo "[skip] $name already present"
    return 0
  fi
  echo "[get] $name"
  local tmp="$TP/dl-$name.tgz"
  curl -fsSL -L -o "$tmp" "$url"
  rm -rf "$TP/$name" "$TP/_extract_$name"
  mkdir -p "$TP/_extract_$name"
  tar xzf "$tmp" -C "$TP/_extract_$name"
  local top
  top=$(find "$TP/_extract_$name" -mindepth 1 -maxdepth 1 -type d -print | { head -n 1; cat >/dev/null; })
  mv "$top" "$TP/$name"
  rm -rf "$TP/_extract_$name" "$tmp"
}

JOBS="$(nproc 2>/dev/null || echo 2)"
dl_pids=()
dl_bg() { "$@" & dl_pids+=("$!"); }

dl_bg download cJSON "https://github.com/DaveGamble/cJSON/archive/refs/tags/v1.7.19.tar.gz"
dl_bg download yyjson "https://github.com/ibireme/yyjson/archive/refs/tags/0.10.0.tar.gz"
dl_bg download parson "https://github.com/kgabis/parson/archive/refs/heads/master.tar.gz"
dl_bg download jansson "https://github.com/akheron/jansson/archive/refs/tags/v2.15.1.tar.gz"
dl_bg download mpack "https://github.com/ludocode/mpack/archive/refs/tags/v1.1.1.tar.gz"
dl_bg download msgpack-c "https://github.com/msgpack/msgpack-c/archive/refs/tags/c-6.1.0.tar.gz"
dl_bg download tinycbor "https://github.com/intel/tinycbor/archive/refs/tags/v0.6.1.tar.gz"
(download QCBOR "https://github.com/laurencelundblade/QCBOR/archive/refs/tags/v1.7.0.tar.gz" || \
  download QCBOR "https://github.com/laurencelundblade/QCBOR/archive/refs/heads/master.tar.gz") &
dl_pids+=("$!")
dl_bg download libcbor "https://github.com/PJK/libcbor/archive/refs/tags/v0.11.0.tar.gz"
dl_bg download nanopb "https://github.com/nanopb/nanopb/archive/refs/tags/0.4.93.tar.gz"
dl_bg download zcbor "https://github.com/NordicSemiconductor/zcbor/archive/refs/heads/main.tar.gz"
dl_bg download flatcc "https://github.com/dvidelabs/flatcc/archive/refs/tags/v0.6.4.tar.gz"
dl_bg download libyaml "https://github.com/yaml/libyaml/archive/refs/tags/0.2.7.tar.gz"
dl_bg download protobuf-c "https://github.com/protobuf-c/protobuf-c/archive/refs/tags/v1.5.2.tar.gz"
dl_bg download avro "https://github.com/apache/avro/archive/refs/tags/release-1.12.2.tar.gz"
dl_bg download mongo-c-driver "https://github.com/mongodb/mongo-c-driver/archive/refs/tags/1.30.17.tar.gz"
dl_bg download ion-c "https://github.com/amazon-ion/ion-c/archive/refs/tags/v1.1.6.tar.gz"
dl_bg download gld-kiln-c "https://github.com/leo-gan/gld-kiln-c/archive/refs/tags/0.2.1.tar.gz"

dl_fail=0
for pid in "${dl_pids[@]}"; do
  if ! wait "$pid"; then dl_fail=1; fi
done
if [[ "$dl_fail" -ne 0 ]]; then
  echo "[ERROR] One or more C third_party downloads failed" >&2
  exit 1
fi

if [[ ! -f "$TP/_prefix/lib/libjansson.a" ]]; then
  echo "[build] jansson"
  mkdir -p "$TP/_build/jansson"
  cmake -S "$TP/jansson" -B "$TP/_build/jansson" -DCMAKE_BUILD_TYPE=Release \
    -DJANSSON_BUILD_DOCS=OFF -DJANSSON_WITHOUT_TESTS=ON -DCMAKE_INSTALL_PREFIX="$TP/_prefix"
  cmake --build "$TP/_build/jansson" -j"$JOBS"
  cmake --install "$TP/_build/jansson"
else
  echo "[skip] jansson already built"
fi

if [[ ! -f "$TP/_build/msgpack-c/libmsgpack-c.a" ]]; then
  echo "[build] msgpack-c"
  mkdir -p "$TP/_build/msgpack-c"
  cmake -S "$TP/msgpack-c" -B "$TP/_build/msgpack-c" -DCMAKE_BUILD_TYPE=Release \
    -DMSGPACK_BUILD_EXAMPLES=OFF -DMSGPACK_BUILD_TESTS=OFF
  cmake --build "$TP/_build/msgpack-c" -j"$JOBS"
else
  echo "[skip] msgpack-c already built"
fi

if [[ ! -f "$TP/_build/libcbor/src/libcbor.a" ]]; then
  echo "[build] libcbor"
  rm -f "$TP/libcbor/src/cbor/configuration.h"
  mkdir -p "$TP/_build/libcbor"
  cmake -S "$TP/libcbor" -B "$TP/_build/libcbor" -DCMAKE_BUILD_TYPE=Release \
    -DWITH_TESTS=OFF -DWITH_EXAMPLES=OFF -DBUILD_SHARED_LIBS=OFF
  cmake --build "$TP/_build/libcbor" -j"$JOBS"
else
  echo "[skip] libcbor already built"
fi

if [[ ! -f "$TP/_build/libbson/src/libbson/libbson-static-1.0.a" ]]; then
  echo "[build] libbson"
  rm -f "$TP/mongo-c-driver/src/libbson/src/bson/bson-config.h"
  mkdir -p "$TP/_build/libbson"
  cmake -S "$TP/mongo-c-driver" -B "$TP/_build/libbson" -DCMAKE_BUILD_TYPE=Release \
    -DENABLE_MONGOC=OFF -DENABLE_TESTS=OFF -DENABLE_EXAMPLES=OFF \
    -DENABLE_HTML_DOCS=OFF -DENABLE_MAN_PAGES=OFF -DENABLE_UNINSTALL=OFF \
    -DENABLE_STATIC=ON -DENABLE_SHARED=OFF -DENABLE_SSL=OFF -DENABLE_SASL=OFF \
    -DENABLE_SRV=OFF -DENABLE_SNAPPY=OFF -DENABLE_ZLIB=OFF -DENABLE_ZSTD=OFF \
    -DCMAKE_C_FLAGS="-Wno-error"
  cmake --build "$TP/_build/libbson" -j"$JOBS" --target bson_static
else
  echo "[skip] libbson already built"
fi

if [[ ! -f "$TP/_build/ion-c/ionc/libionc.so" ]]; then
  echo "[build] ion-c"
  mkdir -p "$TP/_build/ion-c"
  cmake -S "$TP/ion-c" -B "$TP/_build/ion-c" -DCMAKE_BUILD_TYPE=Release \
    -DIONC_BUILD_TESTS=OFF
  cmake --build "$TP/_build/ion-c" -j"$JOBS" --target ionc decNumber
else
  echo "[skip] ion-c already built"
fi

if [[ ! -f "$TP/gld-kiln-c/build/libkiln.a" ]]; then
  echo "[build] gld-kiln-c"
  make -C "$TP/gld-kiln-c" build/libkiln.a
else
  echo "[skip] gld-kiln-c already built"
fi

if [[ ! -f "$TP/_build/avro-c/src/libavro.a" ]]; then
  echo "[build] avro-c"
  export PKG_CONFIG_PATH="$TP/_prefix/lib/pkgconfig:${PKG_CONFIG_PATH:-}"
  mkdir -p "$TP/_build/avro-c"
  cmake -S "$TP/avro/lang/c" -B "$TP/_build/avro-c" -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_PREFIX_PATH="$TP/_prefix"
  cmake --build "$TP/_build/avro-c" -j"$JOBS" --target avro-static 2>/dev/null \
    || cmake --build "$TP/_build/avro-c" -j"$JOBS"
else
  echo "[skip] avro-c already built"
fi

if [[ ! -f "$TP/_build/tinycbor_pref/libtinycbor_tc.a" || ! -f "$C_DIR/src/tinycbor_pref.h" ]]; then
  echo "[build] tinycbor prefixed"
  mkdir -p "$TP/_build/tinycbor_pref"
  (
    cd "$TP/_build/tinycbor_pref"
    rm -f *.o *.a redef.map
    ${CC:-cc} -O2 -c -I"$TP/tinycbor/src" \
      "$TP/tinycbor/src/cborencoder.c" \
      "$TP/tinycbor/src/cborencoder_close_container_checked.c" \
      "$TP/tinycbor/src/cborerrorstrings.c" \
      "$TP/tinycbor/src/cborparser.c" \
      "$TP/tinycbor/src/cborparser_dup_string.c" \
      "$TP/tinycbor/src/cborpretty.c"
    > redef.map
    for f in *.o; do nm "$f" | awk '/ [TDB] /{print $3}' | grep -E '^cbor_|^_cbor' || true; done | sort -u \
      | while read -r s; do echo "$s tc_$s" >> redef.map; done
    for f in *.o; do objcopy --redefine-syms=redef.map "$f"; done
    ar rcs libtinycbor_tc.a *.o
  )
  _regen_headers=1
else
  echo "[skip] tinycbor prefixed already built"
fi

if [[ ! -f "$TP/_build/parson_pref/libparson_pref.a" || ! -f "$C_DIR/src/parson_pref.h" ]]; then
  echo "[build] parson prefixed"
  mkdir -p "$TP/_build/parson_pref"
  (
    cd "$TP/_build/parson_pref"
    rm -f *.o *.a redef.map syms.txt
    ${CC:-cc} -O2 -c -I"$TP/parson" "$TP/parson/parson.c" -o parson.o
    nm parson.o | awk '/ [TDB] /{print $3}' | grep -v '^_' > syms.txt
    > redef.map
    while read -r s; do [ -n "$s" ] && echo "$s parson_$s" >> redef.map; done < syms.txt
    objcopy --redefine-syms=redef.map parson.o
    ar rcs libparson_pref.a parson.o
  )
  _regen_headers=1
else
  echo "[skip] parson prefixed already built"
fi

if [[ "${_regen_headers:-0}" -eq 1 ]]; then
  # regenerate prefix headers used by the harness (pass paths via env; quoted heredoc)
  TP="$TP" C_DIR="$C_DIR" python3 - <<'PY'
from pathlib import Path
import os

tp = Path(os.environ["TP"])
c_dir = Path(os.environ["C_DIR"])

# tinycbor
redef = (tp / "_build/tinycbor_pref/redef.map").read_text().splitlines()
lines = ["#ifndef TINYCBOR_PREF_H", "#define TINYCBOR_PREF_H"]
for line in redef:
    parts = line.split()
    if len(parts) == 2:
        lines.append(f"#define {parts[0]} {parts[1]}")
lines += ['#include "cbor.h"', "#endif"]
(c_dir / "src/tinycbor_pref.h").write_text("\n".join(lines) + "\n")

# parson
redef = (tp / "_build/parson_pref/redef.map").read_text().splitlines()
lines = ["#ifndef PARSON_PREF_H", "#define PARSON_PREF_H"]
for line in redef:
    parts = line.split()
    if len(parts) == 2:
        lines.append(f"#define {parts[0]} {parts[1]}")
lines += ['#include "parson.h"', "#endif"]
(c_dir / "src/parson_pref.h").write_text("\n".join(lines) + "\n")
print("prefix headers regenerated")
PY
fi

echo "[SUCCESS] deps ready under $TP"
