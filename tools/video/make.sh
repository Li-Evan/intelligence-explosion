#!/bin/bash
# Films a page of the deck playing by itself, with its own sound and one chapter per slide.
#   tools/video/make.sh zh.html <folder for the results> [how many browsers at once]
# Pieces that are already there are kept, so a run that was cut off goes on where it stopped. After changing the deck, use a new folder.
# Needs node, playwright-core, Google Chrome and ffmpeg. An hour or more on a laptop; see cloud.sh for a rented graphics card (NVENC=1 lets an NVIDIA card do the packing).
set -euo pipefail
page=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); mkdir -p "$2/parts"; out=$(cd "$2" && pwd); jobs=${3:-3}; name=$(basename "$1" .html); cd "$(dirname "$0")"
[ -s "$out/plan.json" ] || node record.cjs plan "$page" > "$out/plan.json"
N=$(node -p "require('$out/plan.json').frames"); L=${PIECE:-480}; echo "$N frames"
[ -s "$out/sound.wav" ] || node sound.cjs "$page" "$N" "$out/sound.wav" & s=$!
for ((a = 0; a < N; a += L)); do b=$((a + L < N ? a + L : N)); f=$(printf '%s/parts/%06d.mp4' "$out" $a); [ -s "$f" ] || echo "$a $b $f"; done | xargs -r -P "$jobs" -L 1 node record.cjs film "$page"
wait $s || { echo "The sound was not made, see above. Run this again: the pieces are kept." >&2; exit 1; }
for f in "$out"/parts/??????.mp4; do echo "file '$f'"; done > "$out/list.txt"
node -e "const p=require('$out/plan.json'),s=p.slides.filter((x,i,a)=>!i||a[i-1].id!==x.id),ms=f=>Math.round(f*1000/60);console.log(';FFMETADATA1\ntitle='+s[0].title);s.forEach((x,i)=>console.log('[CHAPTER]\nTIMEBASE=1/1000\nSTART='+ms(x.from)+'\nEND='+ms(i+1<s.length?s[i+1].from:p.frames)+'\ntitle='+x.title.replace(/[=;#\\\\\\\\]/g,' ')))" > "$out/chapters.txt"
if [ -n "${NVENC:-}" ]; then pack=(-c:v h264_nvenc -preset p7 -tune hq -profile:v high -rc vbr -cq "${CQ:-31}" -b:v 0 -maxrate 40M -bufsize 80M -multipass fullres -spatial-aq 1 -temporal-aq 1 -rc-lookahead 32 -bf 4 -b_ref_mode middle)
else pack=(-c:v libx264 -preset "${PRESET2:-slow}" -crf "${CRF2:-24}" -x264-params aq-mode=3); fi # both come to about the same picture; 262,144 moving grains are hard to pack, so the file is large either way
D=$(node -p "($N/60).toFixed(3)"); F=$(node -p "($N/60-2.4).toFixed(3)")
ffmpeg -y -loglevel error -f concat -safe 0 -i "$out/list.txt" -i "$out/sound.wav" -i "$out/chapters.txt" -map 0:v -map 1:a -map_metadata 2 -map_chapters 2 -t "$D" -af "volume=${GAIN:-9}dB,afade=t=out:st=$F:d=2.4" \
  "${pack[@]}" -g 240 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 192k -movflags +faststart "$out/$name.mp4"
ffprobe -v error -count_packets -select_streams v -show_entries stream=width,height,r_frame_rate,nb_read_packets,bit_rate -of csv=p=0 "$out/$name.mp4"; ls -la "$out/$name.mp4"
