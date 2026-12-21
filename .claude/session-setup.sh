#!/bin/sh
# THE FIRST LINE A SESSION READS: how far behind main the live server is. The
# server deploys only after a green tests run, a red one skips it in silence,
# and from Dec 8 to Dec 21 nobody noticed (LESSONS 707). Printed, never a gate.
here="$(cd "$(dirname "$0")/.." 2>/dev/null && pwd)"
if command -v node >/dev/null 2>&1 && [ -f "$here/scripts/live-behind.mjs" ]; then
  timeout 40 node "$here/scripts/live-behind.mjs" 2>/dev/null || true
fi
# What the gate needs that a fresh container does not have.
#
# bubblewrap: `a-command-cannot-read-your-keys` measures the bridge's file fence,
# and without bwrap there is nothing to measure - the suite fails and says so
# rather than passing on the fallback. Installed only where that is safe to do
# without asking anybody: Linux, apt, already root. Everywhere else this does
# nothing, and the suite's message says what to install.
[ "$(uname -s)" = Linux ] || exit 0
command -v apt-get >/dev/null 2>&1 || exit 0
[ "$(id -u)" = 0 ] || exit 0
# Xvfb, xdotool, ImageMagick: `amv-uses-the-screen-only-when-you-started-it-so`
# drives the bridge's screen control on a real virtual display.
need=""
command -v bwrap   >/dev/null 2>&1 || need="$need bubblewrap"
command -v Xvfb    >/dev/null 2>&1 || need="$need xvfb"
command -v xdotool >/dev/null 2>&1 || need="$need xdotool"
command -v import  >/dev/null 2>&1 || need="$need imagemagick"
[ -n "$need" ] || exit 0
apt-get install -y -qq $need >/dev/null 2>&1 \
  || { apt-get update -qq >/dev/null 2>&1 && apt-get install -y -qq $need >/dev/null 2>&1; }
exit 0
