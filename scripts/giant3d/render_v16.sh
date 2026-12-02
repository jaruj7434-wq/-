#!/bin/bash
# v16：深呼吸の残り秒数を見出しの下に大きく／滝つぼから火山の浜への上陸を自然に／タコステージの腕立て伏せ→兎跳び。
set -e
cd "$(dirname "$0")"
OUT=/home/user/-/assets/output/giant_escape_v16_1080p.mp4
DIR="$OUT.chunks"; mkdir -p "$DIR"
render() { local a=$1 b=$2 f="$DIR/n$(printf %04d $1).mp4"; [ -s "$f" ] && { echo "skip $a-$b"; return; }; rm -rf "$f.tmp.mp4.parts"; echo "render $a-$b $(date +%T)"; node render.mjs video "$f.tmp.mp4" $a $b 30 1920 1080 3; mv "$f.tmp.mp4" "$f"; }
LIST=()
for ((a=0; a<388; a+=20)); do b=$((a+20)); [ $b -gt 388 ] && b=388; render $a $b; LIST+=("$DIR/n$(printf %04d $a).mp4"); done
printf "file '%s'\n" "${LIST[@]}" > "$DIR/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$DIR/video.mp4"
echo "VIDEO DONE $(date +%T)"
[ "$1" = "video" ] && exit 0
S=/tmp/giant_sfx; mkdir -p $S
node dump_timeline.mjs $S/tl.json 2>/dev/null
python3 mix_audio.py $S/tl.json /home/user/-/assets/source/sfx_v16 $S/sfx.wav
ffmpeg -y -loglevel error -i "$DIR/video.mp4" -i $S/sfx.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=14" -c:a aac -b:a 192k -ar 48000 -shortest "$OUT"
echo "ALL DONE $(date +%T)"
