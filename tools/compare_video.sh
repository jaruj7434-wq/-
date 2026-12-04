#!/bin/bash
# 参考動画の区間と再現動画を左右に並べた比較動画を作る
# 使い方: tools/compare_video.sh <参考動画> <開始秒> <再現mp4> <出力mp4>
ref=$1; ss=$2; ren=$3; out=$4
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$ren")
ffmpeg -hide_banner -loglevel error -y -ss $ss -t $dur -i "$ref" -i "$ren" -filter_complex \
 "[0:v]scale=640:360,setsar=1,fps=30,drawtext=fontfile=/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc:text='参考':x=8:y=8:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.6[a];\
  [1:v]scale=640:360,setsar=1,fps=30,drawtext=fontfile=/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc:text='3D再現':x=8:y=8:fontsize=20:fontcolor=cyan:box=1:boxcolor=black@0.6[b];\
  [a][b]hstack,format=yuv420p[v]" -map "[v]" -an -c:v libx264 -crf 20 "$out"
