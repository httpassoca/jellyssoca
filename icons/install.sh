#!/usr/bin/env bash
# Copy the passoca icons over Jellyfin's own, inside the running container.
# Jellyfin's file names carry content hashes that change between versions, so they are looked up
# at run time. The copies live in the container layer: re-run after the container is recreated
# or updated (apply.sh does this every time).
#   install.sh [host=nas] [container=jellyfin]
set -euo pipefail
cd "$(dirname "$0")/out"
HOST=${1:-nas}; C=${2:-jellyfin}; WEB=/jellyfin/jellyfin-web

# local file -> glob inside $WEB
MAP=(
  "favicon.ico|favicon.*.ico"
  "touch180.png|touchicon.*.png"
  "touch144.png|touchicon144.*.png"
  "icon-transparent.png|icon-transparent.*.png"
  "notificationicon.png|notificationicon.*.png"
  "banner-light.png|banner-light.*.png"
  "banner-dark.png|banner-dark.*.png"
  "touch72.png|favicons/touchicon72.png"
  "touch114.png|favicons/touchicon114.png"
  "touch144.png|favicons/touchicon144.png"
  "touch512.png|favicons/touchicon512.png"
  "touch180.png|favicons/touchicon.png"
)
tar cf - *.png *.ico | ssh "$HOST" "rm -rf /tmp/jellyssoca-icons && mkdir -p /tmp/jellyssoca-icons && tar xf - -C /tmp/jellyssoca-icons"
for pair in "${MAP[@]}"; do
  src=${pair%%|*}; pat=${pair##*|}
  ssh "$HOST" "for t in \$(docker exec $C sh -c 'cd $WEB && ls $pat 2>/dev/null'); do docker cp /tmp/jellyssoca-icons/$src $C:$WEB/\$t && echo \"  $src -> \$t\"; done"
done
# installable app name and colours
ssh "$HOST" "docker exec -u 0 $C sed -i -e 's/\"name\": *\"Jellyfin\"/\"name\": \"Passoca\"/' -e 's/\"short_name\": *\"Jellyfin\"/\"short_name\": \"Passoca\"/' -e 's/#101010/#100f10/g' $WEB/manifest.json && rm -rf /tmp/jellyssoca-icons && echo '  manifest.json -> Passoca'"
