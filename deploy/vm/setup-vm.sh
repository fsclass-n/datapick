#!/usr/bin/env bash
# GCP e2-micro / EC2 t3.micro (1GB RAM) 공통 1회 부트스트랩.
# 사용법: VM 에 SSH 접속 후  bash setup-vm.sh
# 이후 ~/datapick/.env 를 작성하고 bash ~/datapick/deploy.sh 로 첫 기동.
set -euo pipefail

echo '== zram(압축 스왑) 설정 — 1GB RAM 에서 Chromium 을 돌리기 위한 필수 조건'
if ! swapon --show | grep -q zram; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq zram-config
fi

echo '== Docker 설치'
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER" || true

echo '== 배포 디렉터리 ~/datapick'
mkdir -p ~/datapick

echo '== duckdns IP 자동 갱신 (cron) — VM 재시작으로 IP 가 바뀌어도 도메인이 따라가게'
echo '   토큰은 setup 이후 별도 안내에 따라 /etc/cron.d/duckdns 작성'

echo
echo '완료. 다음 순서:'
echo '  1) ~/datapick/compose.yml · Caddyfile · .env 배치 (deploy 스크립트가 자동 복사)'
echo '  2) bash ~/datapick/deploy.sh'
