#!/bin/bash
# The same film on a rented graphics card (Google Colab, through its command line tool "colab").
#   ./cloud.sh new [G4|L4|T4]       rent a machine and set it up. One account gets one graphics card at a time, so look at "colab sessions" first
#   ./cloud.sh film zh.html [8]     film a page there, that many browsers at once, in the background
#   ./cloud.sh look                 how far it is
#   ./cloud.sh get zh.html <folder> bring the film back
#   ./cloud.sh stop                 give the machine back. Do not forget this one
# SESSION=name uses a machine that is already running, BASE=/content/folder is where everything goes on it
set -euo pipefail; cd "$(dirname "$0")"; export no_proxy="localhost,127.0.0.1" NO_COLOR=1; S=${SESSION:-deck-film}; B=${BASE:-/content/deck-film}; D=/tmp/deck-$UID; mkdir -p -m 700 "$D"; C=$D/$S.cfg
[ -f "$C" ] || cat > "$C" <<CFG
Host colab
  HostName colab
  User root
  IdentityFile ~/.ssh/id_ed25519
  IdentitiesOnly yes
  StrictHostKeyChecking no
  UserKnownHostsFile /dev/null
  LogLevel ERROR
  ProxyCommand colab ssh --proxy-mode -s $S -i ~/.ssh/id_ed25519
  ControlMaster auto
  ControlPath $D/cm-$S
  ControlPersist 60m
  ServerAliveInterval 20
  ServerAliveCountMax 6
CFG
up() { for _ in 1 2 3; do colab sessions 2>/dev/null | grep -q "^\[$S\]" && return; sleep 2; done; echo "No machine called $S. Start with: ./cloud.sh new" >&2; exit 1; } # "colab ssh" rents a new machine by itself when the old one is gone
far() { up; ssh -F "$C" colab "$1" </dev/null; }
send() { up; rsync -az --delete --exclude .git --exclude '*.mp4' -e "ssh -F $C" ../../ colab:$B/deck/; }
case "${1:-}" in
  new)  colab new -s "$S" --gpu "${2:-G4}"; touch "$D/$S.mine"; far 'command -v rsync >/dev/null || { apt-get update -qq; apt-get install -qq -y rsync; } >/dev/null 2>&1; '; far "mkdir -p $B/deck $B/film"; send; far "bash $B/deck/tools/video/setup.sh" ;;
  film) send; n=$(basename "$2" .html); far "export PATH=/tools/node/bin:\$PATH; nvidia-smi >/dev/null 2>&1 && export NVENC=1; cd $B/deck && mkdir -p $B/film/$n && { nohup env PLAYWRIGHT=$B/node_modules/playwright-core tools/video/make.sh $2 $B/film/$n ${3:-8} > $B/film/$n/log.txt 2>&1 < /dev/null & } ; echo started" ;;
  look) far "cd $B"'/film; for d in */; do echo "$(basename $d): $(ls $d/parts | grep -cE "^[0-9]{6}.mp4$") pieces"; tail -n 3 $d/log.txt; done; nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader; uptime' ;;
  get)  up; n=$(basename "$2" .html); mkdir -p "$3"; rsync -a --partial -e "ssh -F $C" "colab:$B/film/$n/$n.mp4" "colab:$B/film/$n/plan.json" "colab:$B/film/$n/chapters.txt" "$3/"; ls -la "$3" ;;
  stop) [ -f "$D/$S.mine" ] || { echo "$S was not rented by this script, so it stays on" >&2; exit 1; }; ssh -F "$C" -O exit colab 2>/dev/null || true; colab stop -s "$S"; mv "$D/$S.mine" "$D/$S.gone"; colab sessions ;;
  *)    sed -n 2,8p "$0" ;;
esac
