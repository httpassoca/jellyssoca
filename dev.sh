#!/usr/bin/env bash
# Install the shell into the throwaway jellyfin-dev (port 8097) — never the real server.
cd "$(dirname "$0")" && ./install-shell.sh nas jellyfin-dev /volume1/docker/jellyfin-dev/assets 2>&1 | grep -E "^(built|shell)"
