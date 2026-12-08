#!/bin/zsh
set -euo pipefail

repo=${0:A:h:h}
host=kutluhan@macmini-server
dir=/srv/data/apps/meetmind
site=https://meetmind.kutluhangil.dev

[[ -f $repo/deploy/tunnel.env ]] || { echo "deploy/tunnel.env missing" >&2; exit 1; }
[[ -f $repo/deploy/.env ]] || { echo "deploy/.env missing" >&2; exit 1; }

ssh $host "mkdir -p $dir/src $dir/web $dir/cache $dir/worker $dir/worker-tmp $dir/redis"

rsync -az --delete \
  --exclude node_modules --exclude .next --exclude .turbo --exclude .git \
  --exclude '.env*' --exclude 'apps/web/.env*' \
  --exclude deploy/tunnel.env --exclude deploy/.env \
  "$repo/" "$host:$dir/src/"

scp -q "$repo/deploy/.env" "$host:$dir/src/apps/web/.env.production.local"
ssh $host "chmod 600 $dir/src/apps/web/.env.production.local"

trap 'ssh $host "rm -f $dir/src/apps/web/.env.production.local" >/dev/null 2>&1 || true' EXIT

ssh $host "docker run --rm -e HOME=/tmp -e NEXT_STANDALONE=1 -e NEXT_TELEMETRY_DISABLED=1 -v $dir:/work -w /work/src node:22-alpine sh -c '
  set -e
  npm ci --no-audit --no-fund &&
  npm run build --workspace=apps/web &&
  npm run build --workspace=apps/worker &&
  rm -rf /work/web/* &&
  cp -a apps/web/.next/standalone/. /work/web/ &&
  if [ -f /work/web/apps/web/server.js ]; then
    mkdir -p /work/web/apps/web/.next/cache &&
    cp -a apps/web/.next/static /work/web/apps/web/.next/static &&
    if [ -d apps/web/public ]; then cp -a apps/web/public /work/web/apps/web/public; fi &&
    echo STANDALONE_LAYOUT=apps/web
  else
    mkdir -p /work/web/.next/cache &&
    cp -a apps/web/.next/static /work/web/.next/static &&
    if [ -d apps/web/public ]; then cp -a apps/web/public /work/web/public; fi &&
    echo STANDALONE_LAYOUT=root
  fi &&
  npm prune --omit=dev &&
  rm -rf /work/worker/dist /work/worker/node_modules /work/worker/package.json &&
  cp -a apps/worker/dist /work/worker/dist &&
  cp -a apps/worker/package.json /work/worker/package.json &&
  cp -a node_modules /work/worker/node_modules &&
  if [ ! -x /work/worker/bin/ffmpeg ] || [ ! -x /work/worker/bin/ffprobe ]; then
    apk add --no-cache curl xz &&
    mkdir -p /work/worker/bin /tmp/ffmpeg &&
    curl -fsSL https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz | tar -xJ -C /tmp/ffmpeg --strip-components=1 &&
    cp /tmp/ffmpeg/ffmpeg /tmp/ffmpeg/ffprobe /work/worker/bin/ &&
    chmod 755 /work/worker/bin/ffmpeg /work/worker/bin/ffprobe &&
    rm -rf /tmp/ffmpeg
  fi &&
  chown -R 1000:1000 /work/web /work/cache /work/worker /work/worker-tmp &&
  chown -R 999:999 /work/redis
'"

ssh $host "rm -f $dir/src/apps/web/.env.production.local"

docker --context macmini compose -f "$repo/deploy/compose.yaml" up -d --force-recreate

for i in {1..20}; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$site/" || true)
  if [[ $code == 200 || $code == 307 || $code == 308 ]]; then
    echo "live: $site (HTTP $code)"
    exit 0
  fi
  sleep 3
done
echo "health check failed" >&2
exit 1
