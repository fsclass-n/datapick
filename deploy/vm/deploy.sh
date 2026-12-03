#!/usr/bin/env bash
# VM 에서 실행: GHCR 이미지를 pull 하고 스택을 재기동한다. GitHub Actions 배포 단계가 SSH 로 이 스크립트를 호출.
set -euo pipefail
cd ~/datapick
docker compose pull
docker compose up -d --remove-orphans
docker image prune -f
echo '== 배포 후 상태'
docker compose ps
