#!/usr/bin/env bash
# Drive and screenshot the TCL TV over adb.  tv.sh shot <name> | tv.sh keys <KEY ...> | tv.sh restart
# TV_ADDR=<tv-ip>:5555 (adb over network), ADB=path to adb if it is not on PATH
A=${ADB:-adb}
D=${TV_ADDR:?set TV_ADDR=<tv-ip>:5555}
$A devices | grep -q "^$D.*device$" || $A connect $D >/dev/null
case "$1" in
  shot) $A -s $D exec-out screencap -p > "$(dirname "$0")/tvshots/$2.png" && echo "tvshots/$2.png";;
  keys) shift; for k in "$@"; do $A -s $D shell input keyevent "$k"; sleep 0.7; done;;
  restart) $A -s $D shell am force-stop org.jellyfin.mobile; $A -s $D shell monkey -p org.jellyfin.mobile -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep ${2:-9};;
  sh) shift; $A -s $D shell "$@";;
esac
