#!/usr/bin/env bash
set -euo pipefail

# The workflow passes an explicit selection, never a directory or an empty glob.
if [ "$#" -eq 0 ]; then
  printf '%s\n' 'Sin tests seleccionados; no se ejecuta la suite completa.'
  exit 0
fi

exec node --test "$@"
