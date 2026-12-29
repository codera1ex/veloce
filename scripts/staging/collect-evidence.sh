#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
require_env
receipt "COLLECTION $SHA $(date -u +%FT%TZ)"
for service in postgres api admin-api worker marketing-web admin-web gym-web caddy; do
  id=$(container_id "$service")
  receipt "$service $(docker --context default inspect --format 'status={{.State.Status}} OOM={{.State.OOMKilled}} restart={{.RestartCount}} image_id={{.Image}}' "$id")"
  docker --context default stats --no-stream --format '{{.Name}} CPU={{.CPUPerc}} MEMORY={{.MemUsage}}' "$id" >> "$STATE/evidence.txt"
done
free -m >> "$STATE/evidence.txt"
df -h "$STATE" >> "$STATE/evidence.txt"
receipt 'No raw application/container logs, secrets, environment or expanded Compose configuration collected.'
