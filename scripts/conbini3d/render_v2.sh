#!/bin/bash
# コンビニ逃走 v2（リビングでできる動きに変更）：8:15 横型。20秒ごとに書き出し（途中から再開できる）→ 効果音ミックス → 仕上げ
set -e
cd "$(dirname "$0")"
DUR=495
OUT=/home/user/-/assets/output/conbini_escape_v2_1080p.mp4
DIR="$OUT.chunks"; mkdir -p "$DIR"
render() { local a=$1 b=$2 f="$DIR/n$(printf %04d $1).mp4"; [ -s "$f" ] && { echo "skip $a-$b"; return; }; rm -rf "$f.tmp.mp4.parts"; echo "render $a-$b $(date +%T)"; node render.mjs video "$f.tmp.mp4" $a $b 30 1920 1080 3; mv "$f.tmp.mp4" "$f"; }
LIST=()
for ((a=0; a<DUR; a+=20)); do b=$((a+20)); [ $b -gt $DUR ] && b=$DUR; render $a $b; LIST+=("$DIR/n$(printf %04d $a).mp4"); done
printf "file '%s'\n" "${LIST[@]}" > "$DIR/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$DIR/video.mp4"
echo "VIDEO DONE $(date +%T)"
[ "$1" = "video" ] && exit 0
S=/tmp/claude-0/-home-user--/e416eacb-7d20-5a07-abe4-0df791872272/scratchpad/conbini_sfx; mkdir -p $S
node dump_timeline.mjs $S/tl.json 2>/dev/null
python3 mix_audio.py $S/tl.json /home/user/-/assets/source/sfx_conbini_v2 $S/sfx.wav
ffmpeg -y -loglevel error -i "$DIR/video.mp4" -i $S/sfx.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=14" -c:a aac -b:a 192k -ar 48000 -shortest "$OUT"
echo "ALL DONE $(date +%T)"
