#!/bin/zsh
# Checks the deck without opening a window: behaviour, then every slide at laptop and phone size. About two minutes.
# usage: tools/test/check.sh [index.html or zh.html] [folder for the pictures]
out=${2:-$(mktemp -d)}; out=${out:A}; mkdir -p $out; export DECK=${DECK:-file://${0:A:h:h:h}/${1:-index.html}}; cd ${0:A:h}
export PLAYWRIGHT=${PLAYWRIGHT:-$(ls -d ~/.npm/_npx/*/node_modules/playwright-core(N) | head -1)}
for set in "keys touch faults" "modes links" "swipes graphics"; do for g in ${=set}; do node behaviour.cjs $g > $out/$g.txt 2>&1 & done; wait; done
grep -h -E "FAIL|CRASH|passed|failed" $out/{keys,touch,modes,faults,links,swipes,graphics}.txt
A='[["start",4],["cosmos",7],["life",12],["nerves",7],["brains",7],["earth",12,1],["tape",7],["models",10],["horizon",8],["horizon",8,1]]'
B='[["racks",7],["code",12],["spiral",7],["zeta",8],["curve",11],["gates",7],["ignition",6,1,{"after":4}],["white",5],["river",7],["century",7]]'
C='[["century",7,1],["pore",7],["robots",16],["sun",9],["reach",9],["hourglass",8],["flock",7,1],["ledger",8],["replay",3],["eye",9]]'
for s in "laptop 1280 720" "phone 390 844"; do w=(${=s})
  node pictures.cjs $out/$w[1]-1 $w[2] $w[3] "$A" 5 > $out/$w[1]-1.txt 2>&1 & node pictures.cjs $out/$w[1]-2 $w[2] $w[3] "$B" 5 > $out/$w[1]-2.txt 2>&1 & node pictures.cjs $out/$w[1]-3 $w[2] $w[3] "$C" 5 > $out/$w[1]-3.txt 2>&1 & wait
  echo "$w[1]: $(cat $out/$w[1]-?.txt | grep -c -E ' ok$') of 30 views without overlap"; grep -h -E "HIT|OUT|error" $out/$w[1]-?.txt
done
echo "pictures in $out"
