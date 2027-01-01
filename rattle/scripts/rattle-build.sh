#!/usr/bin/env bash
# Build one Rattle crate against the sibling gld-kiln-rattle library.
# Usage: scripts/rattle-build.sh CRATE_NAME OUTPUT ROOT_RS
set -euo pipefail
if [[ $# -ne 3 ]]; then
  echo "usage: rattle-build.sh CRATE OUTPUT ROOT.rs" >&2
  exit 2
fi
crate="$1"
output="$2"
root="$3"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
kiln_root="$(cd "$here/../../gld-kiln-rattle" && pwd)"
prefix="${RATTLE_PREFIX:-${HOME}/.local/rattle}"
lib="${prefix}/lib"
bin="${prefix}/bin/rattle"
if [[ ! -x "${bin}" ]]; then
  echo "rattle is not at ${bin}. Install the pinned compiler used by gld-kiln-rattle." >&2
  exit 1
fi
args=(
  build --unproved --threads "${RATTLE_THREADS:-8}"
  --no-debug-assertions "${crate}" --no-debug-assertions kiln
  -O3 --whole-program
  --crate-name "${crate}"
  --output "${output}"
  --library-crates core,os,access,heap,global,alloc,std
  "core=${lib}/core.rti"
  "os=${lib}/os.rti"
  "access=${lib}/access.rti"
  "heap=${lib}/heap.rti"
  "global=${lib}/global.rti"
  "alloc=${lib}/alloc.rti"
  "std=${lib}/std.rti"
  "kiln=${kiln_root}/src/lib.rs,core,std"
  "${crate}=${root},core,std,kiln"
)
"${bin}" "${args[@]}"
echo "note: this executable was built with --unproved. No AnTT theorem covers it."
