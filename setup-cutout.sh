#!/bin/bash
# One-time setup for the AI background remover. Run as root: bash setup-cutout.sh
# Output goes to logs/setup-cutout.log
set -e
cd "$(dirname "$0")"
mkdir -p logs
exec >> logs/setup-cutout.log 2>&1
echo "=== setup started $(date) ==="
# 2 GB swap so the AI model never runs the small server out of memory
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "swap added"
fi
DEBIAN_FRONTEND=noninteractive apt-get install -y python3-venv python3-pip
[ -d /opt/rembg ] || python3 -m venv /opt/rembg
/opt/rembg/bin/pip install --upgrade pip
/opt/rembg/bin/pip install "rembg[cpu]"
mkdir -p /opt/rembg/models
export U2NET_HOME=/opt/rembg/models
/opt/rembg/bin/python - <<'PY'
from PIL import Image, ImageDraw
im = Image.new("RGB", (256, 256), (240, 120, 180)); d = ImageDraw.Draw(im); d.ellipse((70, 40, 190, 230), fill=(30, 30, 30)); im.save("/tmp/cut-test.png")
PY
/opt/rembg/bin/python cutout.py /tmp/cut-test.png /tmp/cut-test-out.png isnet-general-use
ls -la /tmp/cut-test-out.png /opt/rembg/models
echo "=== setup DONE $(date) ==="
