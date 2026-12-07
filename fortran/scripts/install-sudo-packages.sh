#!/usr/bin/env bash
# Packages that need your password. Run this yourself:
#   ./fortran/scripts/install-sudo-packages.sh
#
# The pure-Fortran adapters (json-fortran, jonquil, rojff, toml-f,
# fortran-messagepack) build with the system gfortran 11.4 and the fpm
# binary already in ~/.local/bin. You do not need this script for that work.
#
# gfortran-13
#   Installed beside the system gfortran as /usr/bin/gfortran-13. The Fortran
#   runner requires gfortran 13+ (matching scripts/check-host-requirements.sh).
# libnetcdff-dev
#   Fortran bindings for the NetCDF row.
set -euo pipefail

if [[ "$(id -u)" -eq 0 ]]; then
  APT=(apt-get)
else
  APT=(sudo apt-get)
fi

"${APT[@]}" update
"${APT[@]}" install -y gfortran-13 libnetcdff-dev

echo
echo "gfortran-13: $(gfortran-13 --version | head -1)"
dpkg -l libnetcdff-dev | awk '/^ii/{print $2, $3}'
echo "Default gfortran is still: $(gfortran --version | head -1)"
