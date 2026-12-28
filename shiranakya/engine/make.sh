#!/bin/bash
# 1話を最初から最後まで書き出す: bash engine/make.sh ep01_suibotsu
set -e; cd "$(dirname "$0")/.."; EP=$1; O=../assets/output/shiranakya/$EP; mkdir -p "$O"
export MODEL_DIR=${MODEL_DIR:-engine/voice_model}
python3 engine/voice.py "$EP" "$O"
python3 engine/sound.py "$EP" "$O"
node engine/render.mjs "$EP" "$O" --scale "${SCALE:-0.7}"
ffmpeg -v error -y -i "$O/video.mp4" -i "$O/audio.wav" -c:v libx264 -preset fast -crf 21 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -af volume=2.2dB,alimiter=limit=0.84:level=0:attack=3:release=60 -ar 48000 -c:a aac -b:a 192k -movflags +faststart -shortest "$O/final.mp4"
echo "$O/final.mp4"
