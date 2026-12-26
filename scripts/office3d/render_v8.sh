#!/bin/bash
# ブチギレ部長から逃げろ v8（怒鳴り声の吹き出しをなくして声だけに・冒頭のブチギレを顔のアップで・タクシーのすぐ後ろまで部長が追ってきて少しずつ離される・12階で丸めた書類をサイドステップでよける・1階で差し入れを背伸びキャッチ・冒頭で部長の机に書類を置いてブチギレ・扉や階段を通って場所が変わる・空気椅子あり：執務室→廊下→止まったエスカレーター→ロビーのゲート→シャッター→地下駐車場→夜の街→タクシー）：8:15 横型。
# 20秒ごとのチャンクを複数のワーカーで並行して書き出す（mkdir でロック、途中から再開できる）→ 連結 → 効果音ミックス → 仕上げ
#   使い方: ./render_v4.sh [ワーカー数=3]      /  ./render_v4.sh mux （映像ができたあと音だけ付け直す）
set -e
cd "$(dirname "$0")"
DUR=495
OUT=/home/user/-/assets/output/office_escape_v8_1080p.mp4
DIR="$OUT.chunks"; mkdir -p "$DIR"
CH=(); for ((a=0; a<DUR; a+=20)); do CH+=($a); done
worker() {
  for a in "$@"; do
    local b=$((a+20)); [ $b -gt $DUR ] && b=$DUR
    local f="$DIR/n$(printf %04d $a).mp4"
    [ -s "$f" ] && continue
    mkdir "$f.lock" 2>/dev/null || continue
    echo "[w$W] render $a-$b $(date +%T)"; node render.mjs video "$f.tmp.mp4" $a $b 30 1920 1080 ${PAR:-2} 2> "$f.err" || true
    # 並行しすぎるとメモリ不足で GPU プロセスが落ちて真っ黒になる。render.mjs が黒いコマを描き直すので、直しきれなかったチャンクだけ捨てて書き直す
    if [ -s "$f.tmp.mp4" ] && ! grep -q "STILL BLACK" "$f.err"; then mv "$f.tmp.mp4" "$f"; else echo "[w$W] chunk $a failed, retry later"; rm -f "$f.tmp.mp4"; fi; rmdir "$f.lock"
  done
}
if [ "$1" != "mux" ]; then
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
fi
printf "file '%s'\n" $(for a in "${CH[@]}"; do echo "$DIR/n$(printf %04d $a).mp4"; done) > "$DIR/list.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$DIR/list.txt" -c copy "$DIR/video.mp4"
echo "VIDEO DONE $(date +%T)"
S=/tmp/claude-0/-home-user--/e416eacb-7d20-5a07-abe4-0df791872272/scratchpad/office_sfx; mkdir -p $S
node dump_timeline.mjs $S/tl.json 2>/dev/null
python3 mix_audio.py $S/tl.json /home/user/-/assets/source/sfx_office_v8 $S/sfx.wav
ffmpeg -y -loglevel error -i "$DIR/video.mp4" -i $S/sfx.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=14" -c:a aac -b:a 192k -ar 48000 -shortest "$OUT"
echo "ALL DONE $(date +%T)"
