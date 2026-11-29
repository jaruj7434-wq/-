#!/bin/bash
# 0-40秒は c0000 済み。残りを20秒単位で(中断時のロスを減らす)
set -e
OUT=$1; DIR="$OUT.chunks"; cd "$(dirname "$0")"
echo "file '$(realpath -m "$DIR/c0000.mp4")'" > "$DIR/list.txt"
for ((a=40; a<388; a+=20)); do
  b=$((a+20)); [ $b -gt 388 ] && b=388
  f="$DIR/s$(printf %04d $a).mp4"
  echo "file '$(realpath -m "$f")'" >> "$DIR/list.txt"
  [ -s "$f" ] && { echo "skip $a-$b"; continue; }
  rm -rf "$f.tmp.mp4.parts"
  echo "render $a-$b $(date +%T)"
  node render.mjs video "$f.tmp.mp4" $a $b 30 1920 1080 3
  mv "$f.tmp.mp4" "$f"
done
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$OUT"
echo "ALL DONE $(date +%T)"
