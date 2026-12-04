#!/bin/bash
# 後半のチャンクを後ろから並行で書き出す（render_v1.sh と同じ出力先・同じ名前）
set -e
cd "$(dirname "$0")"
DIR=/home/user/-/assets/output/conbini_escape_v2_1080p.mp4.chunks
for a in ${CHUNKS:-480 460 440 420 400 380 360 340 320 300 280 260}; do
  b=$((a+20)); [ $b -gt 495 ] && b=495
  f="$DIR/n$(printf %04d $a).mp4"; [ -s "$f" ] && continue
  echo "rev render $a-$b $(date +%T)"; node render.mjs video "$f.tmp.mp4" $a $b 30 1920 1080 3; mv "$f.tmp.mp4" "$f"
done
echo "REV DONE $(date +%T)"
