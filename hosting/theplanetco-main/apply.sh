#!/bin/bash
# One-off upgrade of theplanetco.com. The shared host can't finish `next build`
# (process limits), so the .next build output is built off-server at the same
# path and swapped in here. The old .next and code are kept for rollback.
APP=/home/vbkug/theplanetco.com/web-nextjs
BK=$HOME/planet-main-backup-20261205
LOG=$HOME/planet-main-deploy.log
RAW=https://raw.githubusercontent.com/qadadamo-code/websites/014756e238ae644601ee5898f23d3606059667db/hosting/theplanetco-main
exec >>"$LOG" 2>&1
[ -f "$HOME/planet-main-deploy4.started" ] && exit 0
touch "$HOME/planet-main-deploy4.started"
echo "== start v4 (v2 rebuild) $(date)"
set -x
mkdir -p "$BK"
[ -f "$BK/code.tgz" ] || tar czf "$BK/code.tgz" -C "$APP" --exclude=node_modules --exclude=.next . || exit 1
curl -fsSL "$RAW/planet-patch.tgz" -o "$BK/patch.tgz" || exit 1
curl -fsSL "$RAW/planet-next.tgz" -o "$BK/next.tgz" || exit 1
rm -rf "$BK/stage" && mkdir -p "$BK/stage" && tar xzf "$BK/next.tgz" -C "$BK/stage" || exit 1
[ -f "$BK/stage/.next/BUILD_ID" ] || { echo "no BUILD_ID"; exit 1; }
tar xzf "$BK/patch.tgz" -C "$APP" || exit 1
cd "$APP" || exit 1
rm -rf .next-old
mv .next .next-old && mv "$BK/stage/.next" .next
mkdir -p tmp && touch tmp/restart.txt
echo "== DEPLOYED $(cat .next/BUILD_ID) $(date)"
touch "$HOME/planet-main-deploy4.finished"
