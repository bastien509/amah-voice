#!/usr/bin/env bash
# On the VPS: recreate the container so changes in /opt/amah-live/.env take effect
# (docker restart does not re-read --env-file).
set -euo pipefail
docker rm -f amah-live >/dev/null 2>&1 || true
docker run -d --name amah-live --restart unless-stopped --env-file /opt/amah-live/.env \
  --add-host=host.docker.internal:host-gateway -p 127.0.0.1:4110:3100 amah-live:latest >/dev/null
echo "restarted"
