#!/bin/bash
# プレビュー版（960×540）を早く作る：1080p でできているチャンクは縮小、まだのチャンクは 960×540 で描く → 連結 → 効果音 → 仕上げ
#   使い方: ./render_preview_v1.sh [ワーカー数=2]
set -e
cd "$(dirname "$0")"
DUR=480
HI=/home/user/-/assets/output/hitsuji_escape_v1_1080p.mp4.chunks
OUT=/home/user/-/assets/output/hitsuji_escape_v1_preview.mp4
DIR="$OUT.chunks"; mkdir -p "$DIR"
CH=(); for ((a=0; a<DUR; a+=20)); do CH+=($a); done
for a in "${CH[@]}"; do n=n$(printf %04d $a).mp4
  [ -s "$HI/$n" ] && [ ! -s "$DIR/$n" ] && ffmpeg -y -loglevel error -i "$HI/$n" -vf scale=960:540 -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p "$DIR/$n"
done
worker() {
  for a in "$@"; do
    local b=$((a+20)); [ $b -gt $DUR ] && b=$DUR
    local f="$DIR/n$(printf %04d $a).mp4"
    [ -s "$f" ] && continue
    mkdir "$f.lock" 2>/dev/null || continue
    echo "[w$W] render $a-$b $(date +%T)"; node render.mjs video "$f.tmp.mp4" $a $b 30 960 540 ${PAR:-2} 2> "$f.err" || true
    if [ -s "$f.tmp.mp4" ] && ! grep -q "STILL BLACK" "$f.err"; then mv "$f.tmp.mp4" "$f"; else echo "[w$W] chunk $a failed, retry later"; rm -f "$f.tmp.mp4"; fi; rmdir "$f.lock"
  done
}
rmdir "$DIR"/*.lock 2>/dev/null || true
NW=${1:-2}
for pass in 1 2 3; do pids=()
for ((W=0; W<NW; W++)); do
  if (( W % 2 )); then ORDER=($(printf '%s\n' "${CH[@]}" | tac)); else ORDER=("${CH[@]}"); fi
  W=$W worker "${ORDER[@]}" & pids+=($!)
done
wait "${pids[@]}"
done
for a in "${CH[@]}"; do [ -s "$DIR/n$(printf %04d $a).mp4" ] || { echo "missing chunk $a"; exit 1; }; done
printf "file '%s'\n" $(for a in "${CH[@]}"; do echo "$DIR/n$(printf %04d $a).mp4"; done) > "$DIR/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$DIR/video.mp4"
echo "VIDEO DONE $(date +%T)"
S=/tmp/claude-0/-home-user--/e416eacb-7d20-5a07-abe4-0df791872272/scratchpad/hitsuji_sfx_v1; mkdir -p $S
node dump_timeline.mjs $S/tl.json 2>/dev/null
python3 mix_audio.py $S/tl.json /home/user/-/assets/source/sfx_hitsuji $S/sfx.wav
ffmpeg -y -loglevel error -i "$DIR/video.mp4" -i $S/sfx.wav -map 0:v -map 1:a -c:v libx264 -preset medium -crf 24 -pix_fmt yuv420p -af "loudnorm=I=-14:TP=-1.5:LRA=14" -c:a aac -b:a 160k -ar 48000 -shortest -movflags +faststart "$OUT"
echo "ALL DONE $(date +%T)"
