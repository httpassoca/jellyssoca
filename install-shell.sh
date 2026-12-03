#!/usr/bin/env bash
# Install the shell (dist/shell) into a Jellyfin container: copy the files to the assets folder
# the container mounts at /jellyfin/jellyfin-web/jellyssoca, then patch index.html to load them.
# The index.html patch lives in the container layer — re-run after a recreate or image update
# (apply.sh does it every time).
#   install-shell.sh [host=nas] [container=jellyfin] [assets=/volume1/docker/jellyfin/assets]
set -euo pipefail
cd "$(dirname "$0")"
HOST=${1:-nas}; C=${2:-jellyfin}; ASSETS=${3:-/volume1/docker/jellyfin/assets}
node build.mjs
V=$(cat dist/shell/jellyssoca.js dist/shell/jellyssoca.css | sha1sum | cut -c1-10)
tar cf - -C dist/shell . | ssh "$HOST" "mkdir -p $ASSETS && tar xf - -C $ASSETS"
# patch: drop any earlier tags, then add the current ones (index.html is one minified line)
ssh "$HOST" "docker exec -u 0 -i $C sh -s" <<SH
f=/jellyfin/jellyfin-web/index.html
sed -i -e 's#<link rel="stylesheet" href="jellyssoca/jellyssoca.css[^"]*">##g' -e 's#<script defer src="jellyssoca/jellyssoca.js[^"]*"></script>##g' \$f
sed -i -e 's#</head>#<link rel="stylesheet" href="jellyssoca/jellyssoca.css?v=$V"></head>#' -e 's#</body>#<script defer src="jellyssoca/jellyssoca.js?v=$V"></script></body>#' \$f
grep -o 'jellyssoca/jellyssoca[^"]*' \$f
SH
echo "shell $V installed in $C"
