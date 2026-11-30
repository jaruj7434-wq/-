#!/bin/bash
# v9：v8 を再利用し、3:20〜3:40（噛みつきを目の前まで）と 4:20〜最後（タコステージのビルをリアルに）を描き直す。最後に効果音を合成。
set -e
cd "$(dirname "$0")"
OUT=/home/user/-/assets/output/giant_escape_v9_1080p.mp4
V8=/home/user/-/assets/output/giant_escape_v8_1080p.mp4.chunks
V7=/home/user/-/assets/output/giant_escape_v7_1080p.mp4.chunks
V6=/home/user/-/assets/output/giant_escape_v6_1080p.mp4.chunks
DIR="$OUT.chunks"; mkdir -p "$DIR"
render() { local a=$1 b=$2 f="$DIR/n$(printf %04d $1).mp4"; [ -s "$f" ] && { echo "skip $a-$b"; return; }; rm -rf "$f.tmp.mp4.parts"; echo "render $a-$b $(date +%T)"; node render.mjs video "$f.tmp.mp4" $a $b 30 1920 1080 3; mv "$f.tmp.mp4" "$f"; }
LIST=()
for ((a=0; a<388; a+=20)); do b=$((a+20)); [ $b -gt 388 ] && b=388; n=$(printf %04d $a)
  if [ $a -eq 200 ] || [ $a -ge 260 ]; then render $a $b; LIST+=("$DIR/n$n.mp4")
  elif [ -s "$V8/n$n.mp4" ]; then LIST+=("$V8/n$n.mp4")
  elif [ -s "$V7/n$n.mp4" ]; then LIST+=("$V7/n$n.mp4")
  elif [ -s "$V6/n$n.mp4" ]; then LIST+=("$V6/n$n.mp4"); else LIST+=("$V6/r$n.mp4"); fi
done
printf "file '%s'\n" "${LIST[@]}" > "$DIR/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$DIR/video.mp4"
echo "VIDEO DONE $(date +%T)"
[ "$1" = "video" ] && exit 0
S=/tmp/giant_sfx; mkdir -p $S
node dump_timeline.mjs $S/tl.json 2>/dev/null
python3 mix_audio.py $S/tl.json /home/user/-/assets/source/sfx_v9 $S/sfx.wav
ffmpeg -y -loglevel error -i "$DIR/video.mp4" -i $S/sfx.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=14" -c:a aac -b:a 192k -ar 48000 -shortest "$OUT"
echo "ALL DONE $(date +%T)"
