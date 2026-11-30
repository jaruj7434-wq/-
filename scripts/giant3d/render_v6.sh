#!/bin/bash
# v6：0:20〜1:40 は v5 の書き出しを再利用し、変更のあった区間だけ20秒単位で描き直す。最後に効果音を合成。
set -e
cd "$(dirname "$0")"
OUT=/home/user/-/assets/output/giant_escape_v6_1080p.mp4
V5=/home/user/-/assets/output/giant_escape_v5_1080p.mp4.chunks
DIR="$OUT.chunks"; mkdir -p "$DIR"
[ -s "$DIR/r0020.mp4" ] || ffmpeg -y -loglevel error -ss 20 -i "$V5/c0000.mp4" -t 20 -c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p "$DIR/r0020.mp4"
for a in 40 60 80; do [ -s "$DIR/r00$a.mp4" ] || cp "$V5/s00$a.mp4" "$DIR/r00$a.mp4"; done
render() { local a=$1 b=$2 f="$DIR/n$(printf %04d $1).mp4"; [ -s "$f" ] && { echo "skip $a-$b"; return; }; rm -rf "$f.tmp.mp4.parts"; echo "render $a-$b $(date +%T)"; node render.mjs video "$f.tmp.mp4" $a $b 30 1920 1080 3; mv "$f.tmp.mp4" "$f"; }
render 0 20
for ((a=100; a<388; a+=20)); do b=$((a+20)); [ $b -gt 388 ] && b=388; render $a $b; done
{ echo "file '$DIR/n0000.mp4'"; for a in 0020 0040 0060 0080; do echo "file '$DIR/r$a.mp4'"; done; for ((a=100; a<388; a+=20)); do echo "file '$DIR/n$(printf %04d $a).mp4'"; done; } > "$DIR/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$DIR/video.mp4"
S=/tmp/giant_sfx; mkdir -p $S
node dump_timeline.mjs $S/tl.json 2>/dev/null
python3 mix_audio.py $S/tl.json /home/user/-/assets/source/sfx $S/sfx.wav
ffmpeg -y -loglevel error -i "$DIR/video.mp4" -i $S/sfx.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=14" -c:a aac -b:a 192k -ar 48000 -shortest "$OUT"
echo "ALL DONE $(date +%T)"
