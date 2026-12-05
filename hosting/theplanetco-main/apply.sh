#!/bin/bash
# One-off upgrade of theplanetco.com (Next.js on Passenger). Run once by a
# temporary cron; it removes nothing it can't restore.
APP=/home/vbkug/theplanetco.com/web-nextjs
BK=$HOME/planet-main-backup-20261205
LOG=$HOME/planet-main-deploy.log
exec >>"$LOG" 2>&1
[ -f "$HOME/planet-main-deploy.started" ] && exit 0
touch "$HOME/planet-main-deploy.started"
echo "== start $(date)"
set -x
mkdir -p "$BK"
tar czf "$BK/code.tgz" -C "$APP" --exclude=node_modules --exclude=.next --exclude=.next-new . || exit 1
curl -fsSL "https://raw.githubusercontent.com/qadadamo-code/websites/claude/project-thread-jmzft4/hosting/theplanetco-main/planet-patch.tgz" -o "$BK/patch.tgz" || exit 1
tar xzf "$BK/patch.tgz" -C "$APP" || exit 1
cd "$APP" || exit 1
source /home/vbkug/nodevenv/theplanetco.com/web-nextjs/22/bin/activate
CONTENT_FILE=database/content-subset.json npx tsx scripts/restore-content.ts || echo "RESTORE FAILED"
rm -rf .next-new; mkdir -p .next-new; cp -a .next/cache .next-new/ 2>/dev/null
if NEXT_DIST_DIR=.next-new NODE_OPTIONS=--max-old-space-size=2048 npm run build; then
  rm -rf .next-old; mv .next .next-old && mv .next-new .next
  mkdir -p tmp; touch tmp/restart.txt
  echo "== DEPLOYED $(date)"
else
  echo "== BUILD FAILED, restoring code $(date)"
  rm -rf .next-new
  tar xzf "$BK/code.tgz" -C "$APP"
fi
touch "$HOME/planet-main-deploy.finished"
