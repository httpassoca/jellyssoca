#!/usr/bin/env bash
# Install theme.css as Jellyfin's Custom CSS on the NAS.
#   ./apply.sh            write branding.xml (takes effect on the next Jellyfin restart)
#   ./apply.sh --restart  write it and restart the jellyfin container now
# Alternative with no restart: paste theme.css into Dashboard → Branding → Custom CSS.
set -euo pipefail
cd "$(dirname "$0")"
HOST=${HOST:-nas}
CONF=${CONF:-/volume1/docker/jellyfin/config/config/branding.xml}
CONTAINER=${CONTAINER:-jellyfin}

python3 - theme.css > /tmp/jellyssoca-branding.xml <<'PY'
import sys
from xml.sax.saxutils import escape
css = open(sys.argv[1], encoding='utf-8').read()
print('<?xml version="1.0" encoding="utf-8"?>')
print('<BrandingOptions xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">')
print('  <LoginDisclaimer />')
print('  <CustomCss>' + escape(css) + '</CustomCss>')
print('  <SplashscreenEnabled>false</SplashscreenEnabled>')
print('</BrandingOptions>')
PY

ssh "$HOST" "f=$CONF; [ -f \"\$f\" ] && cp \"\$f\" \"\$f.bak-\$(date +%Y%m%d-%H%M%S)\"; cat > \"\$f\"" < /tmp/jellyssoca-branding.xml
echo "wrote $CONF on $HOST ($(wc -c < theme.css) bytes of CSS)"

# the loading animation, served by Jellyfin at /web/jellyssoca/loader.webp
# (needs the container mount -v /volume1/docker/jellyfin/assets:/jellyfin/jellyfin-web/jellyssoca:ro)
ASSETS=${ASSETS:-/volume1/docker/jellyfin/assets}
ssh "$HOST" "mkdir -p $ASSETS && cat > $ASSETS/loader.webp" < loader/loader.webp
echo "copied loader.webp ($(wc -c < loader/loader.webp) bytes) to $ASSETS"

if [[ "${1:-}" == "--restart" ]]; then
  ssh "$HOST" "docker restart $CONTAINER >/dev/null && echo restarted $CONTAINER"
fi

# favicon, home-screen icons, logos and app name (inside the container; survives restarts,
# not a recreate or image update — so this runs on every apply)
echo "icons:"
icons/install.sh "$HOST" "$CONTAINER"

# the dssoca shell (top bar, home, library grids): bundled assets + an index.html patch
echo "shell:"
./install-shell.sh "$HOST" "$CONTAINER" "$ASSETS"
