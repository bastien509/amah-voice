#!/usr/bin/env bash
# Builds and (re)starts Amah Live on a Docker host. Run from the project root:
#   bash deploy/deploy.sh <ssh-host>
# The server keeps its secrets in /opt/amah-live/.env (never uploaded from here).
set -euo pipefail
HOST="${1:?usage: bash deploy/deploy.sh <ssh-host>}"
DIR=/opt/amah-live

# Every deploy gets its own id, so browsers still holding the previous build reload instead of breaking.
DEPLOYMENT_ID="$(git rev-parse --short HEAD 2>/dev/null || echo build)-$(date +%s)"

tar --exclude=node_modules --exclude=.next --exclude=.env --exclude=tests/fixtures -czf /tmp/amah-live.tgz .
scp -q /tmp/amah-live.tgz "$HOST:/tmp/amah-live.tgz"
ssh "$HOST" bash -s <<EOF
set -euo pipefail
mkdir -p $DIR/src-new && tar -xzf /tmp/amah-live.tgz -C $DIR/src-new
rm -rf $DIR/src && mv $DIR/src-new $DIR/src
cd $DIR/src
docker build -q --build-arg DEPLOYMENT_ID=$DEPLOYMENT_ID -t amah-live:latest . >/dev/null
docker run --rm --env-file $DIR/.env --add-host=host.docker.internal:host-gateway amah-live:latest npx prisma db push --skip-generate
docker rm -f amah-live >/dev/null 2>&1 || true
docker run -d --name amah-live --restart unless-stopped --env-file $DIR/.env \
  --add-host=host.docker.internal:host-gateway -p 127.0.0.1:4110:3100 amah-live:latest >/dev/null
echo "deployed"
EOF
