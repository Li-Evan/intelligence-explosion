#!/bin/bash
# Run on the rented machine by cloud.sh: Chrome, playwright-core, and the graphics driver made known to Chrome
set -euo pipefail; export DEBIAN_FRONTEND=noninteractive; cd "$(dirname "$0")/../../.."; export PATH=/tools/node/bin:$PATH
if nvidia-smi >/dev/null 2>&1 && [ ! -f /usr/share/vulkan/icd.d/nvidia_icd.json ]; then # the driver is there but nobody told Vulkan and EGL
  L=$(dirname "$(find /usr/lib64-nvidia /usr/lib/x86_64-linux-gnu -name 'libEGL_nvidia.so.0' 2>/dev/null | head -1)"); echo "$L" > /etc/ld.so.conf.d/00-nvidia.conf; ldconfig 2>/dev/null || true; mkdir -p /usr/share/glvnd/egl_vendor.d /usr/share/vulkan/icd.d
  echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libEGL_nvidia.so.0"}}' > /usr/share/glvnd/egl_vendor.d/10_nvidia.json
  echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libGLX_nvidia.so.0","api_version":"1.3.277"}}' > /usr/share/vulkan/icd.d/nvidia_icd.json
fi
command -v google-chrome >/dev/null || { curl -fsSL --retry 3 https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb -o chrome.deb; apt-get update -qq; apt-get install -qq -y ./chrome.deb libvulkan1 vulkan-tools ffmpeg >/dev/null; }
command -v node >/dev/null || { apt-get install -qq -y nodejs npm >/dev/null; }
[ -d node_modules/playwright-core ] || npm install --silent --no-fund --no-audit playwright-core@1.57.0 >/dev/null
google-chrome --version; node --version; ffmpeg -version | head -1; nproc; free -g | sed -n 2p; nvidia-smi --query-gpu=name,memory.total --format=csv,noheader || true; vulkaninfo --summary 2>/dev/null | grep deviceName || true
cat > gpu.cjs <<'JS'
const { chromium } = require('./node_modules/playwright-core'); (async () => { const b = await chromium.launch({ channel: 'chrome', headless: true, args: '--no-sandbox --use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist'.split(' ') }), p = await b.newPage(); console.log('Chrome draws with:', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g && g.getExtension('WEBGL_debug_renderer_info'); return g ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'nothing'; })); await b.close(); })();
JS
node gpu.cjs
