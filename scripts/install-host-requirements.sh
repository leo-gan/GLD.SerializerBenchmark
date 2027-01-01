#!/usr/bin/env bash
# Install *user-local* host toolchains for language benchmark runners (no sudo).
# Project deps (uv sync, npm install, cargo fetch, C third_party) stay in
# each language's run-benchmarks.sh — this script only prepares compilers/runtimes.
#
# Usage:
#   ./scripts/install-host-requirements.sh              # enabled langs + analysis tools
#   ./scripts/install-host-requirements.sh csharp go
#   ./scripts/install-host-requirements.sh --all
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# shellcheck source=lib/config.sh
source "$PROJECT_ROOT/scripts/lib/config.sh"

echo "[INFO] Install target: user-local under \$HOME (no system packages / no Docker)"
echo

install_uv() {
  if command -v uv >/dev/null 2>&1; then
    echo "[OK] uv already present: $(command -v uv)"
    return
  fi
  echo "[INFO] Installing uv..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  bench_extend_host_path
}

install_dotnet() {
  # SDK 10+ is required for the net10.0 target and also satisfies LightProto's generator requirement.
  bench_extend_host_path
  local need_sdk10=1
  if command -v dotnet >/dev/null 2>&1; then
    if dotnet --list-sdks 2>/dev/null | grep -qE '^10\.'; then need_sdk10=0; fi
  fi
  if [[ "$need_sdk10" -eq 0 ]]; then
    echo "[OK] .NET SDK 10+ present ($(dotnet --list-sdks 2>/dev/null | tr '\n' ' '))"
    return
  fi
  curl -sSL https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh
  if [[ "$need_sdk10" -eq 1 ]]; then
    echo "[INFO] Installing .NET SDK 10.0 to ~/.dotnet (net10.0 TFM)..."
    bash /tmp/dotnet-install.sh --channel 10.0 --install-dir "${HOME}/.dotnet"
  fi
  export DOTNET_ROOT="${HOME}/.dotnet"
  export PATH="${HOME}/.dotnet:${PATH}"
  echo "[OK] dotnet SDKs: $(dotnet --list-sdks 2>/dev/null | tr '\n' ' ')"
}

install_go() {
  bench_extend_host_path
  # Bootstrap go is enough if GOTOOLCHAIN=auto can fetch the module toolchain.
  if command -v go >/dev/null 2>&1; then
    echo "[OK] go bootstrap present: $(go version)"
    echo "     (module may download a newer toolchain via GOTOOLCHAIN=auto)"
    return
  fi
  local go_ver=1.27.1
  local arch go_arch
  arch="$(uname -m)"
  case "$arch" in
    x86_64) go_arch=amd64 ;;
    aarch64|arm64) go_arch=arm64 ;;
    *) echo "[ERROR] Unsupported arch: $arch" >&2; exit 1 ;;
  esac
  echo "[INFO] Installing Go ${go_ver} to ~/.local/go ..."
  curl -sSL "https://go.dev/dl/go${go_ver}.linux-${go_arch}.tar.gz" -o /tmp/go-sdk.tgz
  rm -rf "${HOME}/.local/go"
  mkdir -p "${HOME}/.local"
  tar -C "${HOME}/.local" -xzf /tmp/go-sdk.tgz
  export PATH="${HOME}/.local/go/bin:${PATH}"
  echo "[OK] $(go version)"
}

install_rust() {
  bench_extend_host_path
  if command -v cargo >/dev/null 2>&1; then
    echo "[OK] cargo already present: $(cargo --version)"
    return
  fi
  echo "[INFO] Installing rustup (default toolchain)..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  # shellcheck disable=SC1091
  source "${HOME}/.cargo/env"
  echo "[OK] $(cargo --version)"
}

install_node_hint() {
  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    echo "[OK] node $(node --version), npm $(npm --version)"
    return
  fi
  echo "[WARN] Node.js/npm not found. Install via nvm, fnm, or your package manager:"
  echo "       https://nodejs.org/ (this script does not install system Node without sudo)"
}



install_cpp() {
  echo "cpp"
  if command -v g++ >/dev/null 2>&1 || command -v clang++ >/dev/null 2>&1; then
    echo "[OK] C++ compiler present"
  else
    echo "[NOTE] Install g++ (build-essential) or clang++ via your package manager (may need sudo)."
  fi
  if command -v cmake >/dev/null 2>&1; then
    echo "[OK] cmake $(cmake --version | head -1)"
  else
    echo "[NOTE] Install cmake >= 3.16 (or use ~/.local/bin/cmake)."
  fi
  echo "[NOTE] C++ third-party libs are fetched by CMake FetchContent on first build (cpp/third_party/)."
}

install_java() {
  bench_extend_host_path
  local jdk="${HOME}/.local/jdk-21"
  local mvn_home="${HOME}/.local/maven"
  if [[ -x "$jdk/bin/java" ]]; then
    echo "[OK] JDK present: $($jdk/bin/java -version 2>&1 | head -1)"
  else
    echo "[INFO] Installing Temurin 21 to $jdk ..."
    local arch jarch
    arch="$(uname -m)"
    case "$arch" in
      x86_64) jarch=x64 ;;
      aarch64|arm64) jarch=aarch64 ;;
      *) echo "[ERROR] Unsupported arch: $arch" >&2; exit 1 ;;
    esac
    local url="https://api.adoptium.net/v3/binary/latest/21/ga/linux/${jarch}/jdk/hotspot/normal/eclipse?project=jdk"
    curl -fsSL -o /tmp/jdk21.tar.gz "$url"
    rm -rf "$jdk" /tmp/jdk21-extract
    mkdir -p /tmp/jdk21-extract
    tar -C /tmp/jdk21-extract -xzf /tmp/jdk21.tar.gz
    local top
    top="$(ls /tmp/jdk21-extract)"
    mv "/tmp/jdk21-extract/$top" "$jdk"
    echo "[OK] $($jdk/bin/java -version 2>&1 | head -1)"
  fi
  export JAVA_HOME="$jdk"
  export PATH="$jdk/bin:$PATH"
  if [[ -x "$mvn_home/bin/mvn" ]]; then
    echo "[OK] Maven present: $($mvn_home/bin/mvn -version | head -1)"
  else
    echo "[INFO] Installing Maven 3.9.9 to $mvn_home ..."
    curl -fsSL -o /tmp/maven.tgz       "https://archive.apache.org/dist/maven/maven-3/3.9.9/binaries/apache-maven-3.9.9-bin.tar.gz"
    rm -rf "$mvn_home" /tmp/maven-extract
    mkdir -p /tmp/maven-extract
    tar -C /tmp/maven-extract -xzf /tmp/maven.tgz
    local top
    top="$(ls /tmp/maven-extract)"
    mv "/tmp/maven-extract/$top" "$mvn_home"
    echo "[OK] $($mvn_home/bin/mvn -version | head -1)"
  fi
  export PATH="$mvn_home/bin:$PATH"
}


# Cap'n Proto C++ runtime for Swift CapnpBridge (headers require CAPNP_VERSION 1000002).
install_capnp() {
  local prefix="${HOME}/.local"
  if [[ -f "${prefix}/include/capnp/generated-header-support.h" ]] \
    && { [[ -f "${prefix}/lib/libcapnp.so" ]] || [[ -f "${prefix}/lib/libcapnp.a" ]] \
      || [[ -f "${prefix}/lib64/libcapnp.so" ]] || [[ -f "${prefix}/lib64/libcapnp.a" ]]; }; then
    echo "[OK] capnproto present under ${prefix}"
    export PATH="${prefix}/bin:${PATH}"
    export LD_LIBRARY_PATH="${prefix}/lib:${prefix}/lib64${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    return
  fi
  if ! command -v cmake >/dev/null 2>&1; then
    echo "[ERROR] cmake required to build capnproto for Swift CapnpBridge" >&2
    exit 1
  fi
  local ver=1.0.2
  local url="https://github.com/capnproto/capnproto/archive/refs/tags/v${ver}.tar.gz"
  echo "[INFO] Building Cap'n Proto ${ver} into ${prefix} (needed by Swift CapnpBridge) ..."
  local work="/tmp/capnp-install-$$"
  rm -rf "$work"
  mkdir -p "$work" "$prefix"
  curl -fsSL "$url" -o "$work/capnp.tgz"
  tar -xzf "$work/capnp.tgz" -C "$work"
  local src
  src="$(find "$work" -mindepth 1 -maxdepth 1 -type d | head -1)"
  cmake -S "$src/c++" -B "$work/build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX="$prefix" \
    -DBUILD_TESTING=OFF \
    -DBUILD_SHARED_LIBS=ON
  cmake --build "$work/build" -j"$(nproc 2>/dev/null || echo 2)"
  cmake --install "$work/build"
  rm -rf "$work"
  export PATH="${prefix}/bin:${PATH}"
  export LD_LIBRARY_PATH="${prefix}/lib:${prefix}/lib64${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  echo "[OK] capnproto installed: $(capnp --version 2>/dev/null || echo v${ver})"
}

install_swift() {
  bench_extend_host_path
  if [[ -x "${HOME}/.local/swift/usr/bin/swift" ]]; then
    export PATH="${HOME}/.local/swift/usr/bin:${PATH}"
  fi
  local need_swift=0
  if ! command -v swift >/dev/null 2>&1; then
    need_swift=1
  else
    local swift_ver swift_major
    swift_ver="$(swift --version 2>/dev/null | sed -n 's/.*Swift version \([0-9][0-9.]*\).*/\1/p' | head -1)"
    swift_major="${swift_ver%%.*}"
    if [[ -z "$swift_major" || "$swift_major" -lt 6 ]]; then
      echo "[INFO] Swift ${swift_ver:-unknown} is older than Package.swift tools version 6.0."
      need_swift=1
    else
      echo "[OK] swift already present: $(swift --version 2>/dev/null | head -1)"
    fi
  fi
  if [[ "$need_swift" -eq 1 ]]; then
    local ver=6.3.3
    local arch
    arch="$(uname -m)"
    case "$arch" in
      x86_64) ;;
      aarch64|arm64) ;;
      *) echo "[ERROR] Unsupported arch for Swift tarball: $arch" >&2; exit 1 ;;
    esac
    # Map host OS to official Swift Linux tarball id (fallback ubuntu22.04).
    local os_tag=ubuntu2204
    local dir_suffix=ubuntu22.04
    if [[ -f /etc/os-release ]]; then
      # shellcheck disable=SC1091
      . /etc/os-release
      local id="${ID:-}"
      local ver_id="${VERSION_ID:-}"
      if [[ "$id" == "ubuntu" ]]; then
        case "$ver_id" in
          24.04) os_tag=ubuntu2404; dir_suffix=ubuntu24.04 ;;
          22.04) os_tag=ubuntu2204; dir_suffix=ubuntu22.04 ;;
          20.04) os_tag=ubuntu2004; dir_suffix=ubuntu20.04 ;;
          *)
            echo "[WARN] Ubuntu ${ver_id} not in Swift matrix; trying ubuntu22.04 tarball"
            ;;
        esac
      elif [[ "$id" == "debian" ]]; then
        # Closest supported Swift Linux build.
        os_tag=ubuntu2204
        dir_suffix=ubuntu22.04
      else
        echo "[WARN] Non-Ubuntu Linux (${id:-unknown}); trying ubuntu22.04 Swift tarball"
      fi
    fi
    local dir="swift-${ver}-RELEASE-${dir_suffix}"
    local url="https://download.swift.org/swift-${ver}-release/${os_tag}/swift-${ver}-RELEASE/${dir}.tar.gz"
    echo "[INFO] Installing Swift ${ver} (${dir_suffix}) to ~/.local/swift ..."
    mkdir -p /tmp/swift-install "${HOME}/.local"
    if ! curl -fL "$url" -o /tmp/swift-install/swift.tar.gz; then
      echo "[WARN] Download failed for ${os_tag}; retrying ubuntu2204"
      dir="swift-${ver}-RELEASE-ubuntu22.04"
      url="https://download.swift.org/swift-${ver}-release/ubuntu2204/swift-${ver}-RELEASE/${dir}.tar.gz"
      curl -fL "$url" -o /tmp/swift-install/swift.tar.gz
    fi
    rm -rf "${HOME}/.local/swift" /tmp/swift-install/extracted
    mkdir -p /tmp/swift-install/extracted
    tar -xzf /tmp/swift-install/swift.tar.gz -C /tmp/swift-install/extracted
    local top
    top="$(find /tmp/swift-install/extracted -mindepth 1 -maxdepth 1 -type d | head -1)"
    mv "$top" "${HOME}/.local/swift"
    rm -f /tmp/swift-install/swift.tar.gz
    export PATH="${HOME}/.local/swift/usr/bin:${PATH}"
    echo "[OK] $(swift --version | head -1)"
  fi
  # CapnpBridge links against system/user libcapnp (same version as generated headers: 1.0.2).
  install_capnp
}

install_c_hint() {
  if command -v cmake >/dev/null 2>&1; then
    echo "[OK] cmake $(cmake --version | head -1)"
  else
    echo "[WARN] cmake not found — install via package manager or https://cmake.org/"
  fi
  if command -v curl >/dev/null 2>&1; then
    echo "[OK] curl"
  else
    echo "[WARN] curl not found"
  fi
  echo "[NOTE] C third-party libs are built by c/scripts/fetch-and-build-deps.sh on first run."
}

install_php() {
  bench_extend_host_path
  export PATH="${HOME}/.local/php/bin:${HOME}/.local/bin:${PATH}"
  if command -v php >/dev/null 2>&1; then
    echo "[OK] php already present: $(php -v | head -1)"
  else
    local arch php_arch
    arch="$(uname -m)"
    case "$arch" in
      x86_64) php_arch=x86_64 ;;
      aarch64|arm64) php_arch=aarch64 ;;
      *) echo "[ERROR] Unsupported arch for static PHP: $arch" >&2; exit 1 ;;
    esac
    local url="https://dl.static-php.dev/static-php-cli/common/php-8.3.19-cli-linux-${php_arch}.tar.gz"
    echo "[INFO] Installing static PHP 8.3 CLI to ~/.local/php from ${url} ..."
    mkdir -p "${HOME}/.local/php/bin" /tmp/php-cli-install
    curl -fL "$url" -o /tmp/php-cli-install/php.tar.gz
    tar -xzf /tmp/php-cli-install/php.tar.gz -C /tmp/php-cli-install
    local bin
    bin="$(find /tmp/php-cli-install -type f -name php -perm -u+x | head -1)"
    if [[ -z "$bin" ]]; then
      echo "[ERROR] php binary missing from archive" >&2
      exit 1
    fi
    install -m 0755 "$bin" "${HOME}/.local/php/bin/php"
    echo "[OK] $(php -v | head -1)"
  fi
  if command -v composer >/dev/null 2>&1; then
    echo "[OK] composer already present: $(composer -V | head -1)"
    return
  fi
  echo "[INFO] Installing composer to ~/.local/bin ..."
  mkdir -p "${HOME}/.local/bin"
  curl -sS https://getcomposer.org/installer -o /tmp/composer-setup.php
  php /tmp/composer-setup.php --install-dir="${HOME}/.local/bin" --filename=composer --quiet
  echo "[OK] $(composer -V | head -1)"
}

install_zig() {
  bench_extend_host_path
  export PATH="${HOME}/.local/zig:${PATH}"
  if command -v zig >/dev/null 2>&1; then
    ver="$(zig version 2>/dev/null || true)"
    case "$ver" in
      0.16.*)
        echo "[OK] zig already present: $ver"
        return
        ;;
    esac
  fi
  local arch zig_arch
  arch="$(uname -m)"
  case "$arch" in
    x86_64) zig_arch=x86_64 ;;
    aarch64|arm64) zig_arch=aarch64 ;;
    *) echo "[ERROR] Unsupported arch for Zig: $arch" >&2; exit 1 ;;
  esac
  local ver=0.16.0
  local url="https://ziglang.org/download/${ver}/zig-${zig_arch}-linux-${ver}.tar.xz"
  echo "[INFO] Installing Zig ${ver} to ~/.local/zig from ${url} ..."
  mkdir -p "${HOME}/.local" /tmp/zig-install
  curl -fL "$url" -o /tmp/zig-install/zig.tar.xz
  rm -rf "${HOME}/.local/zig-${zig_arch}-linux-${ver}"
  tar -C "${HOME}/.local" -xf /tmp/zig-install/zig.tar.xz
  ln -sfn "${HOME}/.local/zig-${zig_arch}-linux-${ver}" "${HOME}/.local/zig"
  export PATH="${HOME}/.local/zig:${PATH}"
  echo "[OK] $(zig version)"
}

install_fortran() {
  bench_extend_host_path
  local fc="" major
  if [[ -x "${HOME}/.local/gfortran13/bin/gfortran" ]]; then
    fc="${HOME}/.local/gfortran13/bin/gfortran"
  elif command -v gfortran-13 >/dev/null 2>&1; then
    fc="gfortran-13"
  elif command -v gfortran >/dev/null 2>&1; then
    fc="gfortran"
  fi
  major="0"
  if [[ -n "$fc" ]]; then
    major="$("$fc" -dumpversion 2>/dev/null | cut -d. -f1)"
  fi
  if [[ "${major:-0}" -lt 13 ]]; then
    echo "[ERROR] Fortran needs gfortran 13 or newer. Found: ${fc:-none} (major ${major})." >&2
    echo "[ERROR] This script does not use sudo. On Ubuntu 24.04:" >&2
    echo "  sudo apt-get install gfortran-13 zlib1g-dev libzstd-dev" >&2
    echo "[ERROR] Ubuntu 22.04 has no gfortran-13 package. Install a user-local GCC 13" >&2
    echo "[ERROR] (conda-forge gfortran=13 into ~/.local/gfortran13, or the toolchain PPA)." >&2
    exit 1
  fi
  echo "[OK] $($fc --version | head -1)"
  if command -v fpm >/dev/null 2>&1; then
    echo "[OK] fpm already present: $(command -v fpm)"
    return
  fi
  local arch asset dest
  arch="$(uname -m)"
  case "$arch" in
    x86_64) asset="fpm-0.13.0-linux-x86_64-gcc-12" ;;
    *)
      echo "[ERROR] No published fpm 0.13.0 binary for ${arch}." >&2
      echo "[ERROR] Install fpm and put it on PATH, then re-run this check." >&2
      exit 1
      ;;
  esac
  dest="${HOME}/.local/bin/fpm"
  mkdir -p "${HOME}/.local/bin"
  echo "[INFO] Installing fpm 0.13.0 to ${dest}"
  curl -fsSL "https://github.com/fortran-lang/fpm/releases/download/v0.13.0/${asset}" -o "$dest"
  chmod +x "$dest"
  echo "[OK] $("$dest" --version | head -1)"
}

install_mojo() {
  bench_extend_host_path
  if [[ -x "${HOME}/.pixi/bin/pixi" ]]; then
    export PATH="${HOME}/.pixi/bin:${PATH}"
  fi
  if ! command -v pixi >/dev/null 2>&1; then
    echo "[INFO] Installing pixi to ~/.pixi ..."
    curl -fsSL https://pixi.sh/install.sh | bash
    export PATH="${HOME}/.pixi/bin:${PATH}"
  else
    echo "[OK] pixi already present: $(pixi --version 2>/dev/null | head -1)"
  fi
  echo "[INFO] pixi install in mojo/ (Mojo 1.1)..."
  (cd "$PROJECT_ROOT/mojo" && pixi install)
  if [[ ! -d "$PROJECT_ROOT/mojo/vendor/gldjson_src" ]]; then
    echo "[INFO] Fetching Mojo vendor sources..."
    "$PROJECT_ROOT/mojo/scripts/fetch-vendors.sh"
  fi
  echo "[OK] $(cd "$PROJECT_ROOT/mojo" && pixi run mojo --version)"
}

SKIP_RECHECK=0
POS_ARGS=()
for arg in "$@"; do
  if [[ "$arg" == "--no-check" ]]; then
    SKIP_RECHECK=1
  else
    POS_ARGS+=("$arg")
  fi
done

bench_resolve_targets "${POS_ARGS[@]+"${POS_ARGS[@]}"}"
echo "Installing host requirements for: ${TARGETS[*]}"
echo

for t in "${TARGETS[@]}"; do
  case "$t" in
    analysis|analyze)
      install_uv
      ;;
    csharp|cs|c-sharp|dotnet)
      install_dotnet
      ;;
    python|py)
      install_uv
      ;;
    go|golang)
      install_go
      ;;
    rust|rs)
      install_rust
      ;;
    javascript|js|node)
      install_node_hint
      ;;
    c|native)
      install_c_hint
      ;;
    java|jdk|jvm)
      install_java
      ;;
    kotlin|kt)
      install_java
      ;;
    php)
      install_php
      ;;
    cpp|c++|cxx|cplusplus)
      install_cpp
      ;;
    swift)
      install_swift
      ;;
    zig)
      install_zig
      install_capnp
      ;;
    mojo)
      install_mojo
      ;;
    fortran)
      install_fortran
      ;;
    blood)
      if [[ -x "${HOME}/.blood/blood" ]]; then
        echo "[OK] blood is already at ${HOME}/.blood/blood"
      else
        echo "[ERROR] Install Blood 0.0.28 and put ${HOME}/.blood on PATH." >&2
        exit 1
      fi
      ;;
    rattle)
      if [[ -x "${HOME}/.local/rattle/bin/rattle" ]]; then
        echo "[OK] rattle is already at ${HOME}/.local/rattle/bin/rattle"
      else
        echo "[ERROR] Install the Rattle pin used by gld-kiln-rattle (scripts/ci-setup.sh)." >&2
        exit 1
      fi
      ;;
    *)
      echo "[ERROR] Unknown target: $t" >&2
      exit 1
      ;;
  esac
  echo
done

if [[ "$SKIP_RECHECK" -eq 0 ]]; then
  echo "[INFO] Re-checking..."
  "$PROJECT_ROOT/scripts/check-host-requirements.sh" "${POS_ARGS[@]}" || true
fi

echo
echo "Done. Ensure your shell PATH includes user-local bins, e.g.:"
echo "  export PATH=\"\$HOME/.dotnet:\$HOME/.local/go/bin:\$HOME/.local/bin:\$HOME/.cargo/bin:\$PATH\""
echo "  export DOTNET_ROOT=\"\$HOME/.dotnet\""
echo "Runners source scripts/lib/config.sh which extends PATH automatically."
