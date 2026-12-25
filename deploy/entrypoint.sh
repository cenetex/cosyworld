#!/bin/sh
set -eu

if [ -n "${COSYWORLD_IMAGE_COMMIT:-}" ] || [ -d "${COSYWORLD_RELEASE_STORE:-/data/releases}" ]; then
  if assets="$(sh "$(dirname "$0")/release-store.sh" choose)"; then
    export COSYWORLD_ASSETS_DIR="$assets"
    if [ -x "$assets/server" ] && [ "${1:-}" = "${COSYWORLD_SERVER_BINARY:-/app/cosyworld-orchestrator}" ]; then
      shift
      set -- "$assets/server" "$@"
    fi
  fi
fi

# Fly mounts /data after the image is built: own it as root, then drop root.
if [ "$(id -u)" -eq 0 ]; then
  find /data \( ! -user cosyworld -o ! -group cosyworld \) -exec chown -h cosyworld:cosyworld {} +
  exec gosu cosyworld "$@"
fi

exec "$@"
