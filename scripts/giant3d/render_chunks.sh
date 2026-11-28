#!/bin/bash
# 使い方: bash render_chunks.sh <出力mp4> <全体秒> <分割秒> [幅 高さ 並列]
# 途中で止まっても、できあがった区間は飛ばして続きから再開する
set -e
OUT=$1; DUR=$2; STEP=$3; W=${4:-960}; H=${5:-540}; PAR=${6:-3}
DIR="$OUT.chunks"; mkdir -p "$DIR"; cd "$(dirname "$0")"
: > "$DIR/list.txt"
for ((a=0; a<DUR; a+=STEP)); do
  b=$((a+STEP)); [ $b -gt $DUR ] && b=$DUR
  f="$DIR/c$(printf %04d $a).mp4"
  echo "file '$(realpath -m "$f")'" >> "$DIR/list.txt"
  [ -s "$f" ] && { echo "skip $a-$b"; continue; }
  echo "render $a-$b $(date +%T)"
  node render.mjs video "$f.tmp.mp4" $a $b 30 $W $H $PAR
  mv "$f.tmp.mp4" "$f"
done
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$OUT"
echo "ALL DONE $(date +%T)"
