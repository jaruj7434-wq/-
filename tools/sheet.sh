#!/bin/bash
# 参考動画の指定区間をタイムコード付きコンタクトシートにする
# 使い方: tools/sheet.sh <動画> <開始秒> <終了秒> <fps> <出力png>
in=$1; ss=$2; to=$3; fps=$4; out=$5
dur=$(python3 -c "print($to-$ss)")
n=$(python3 -c "import math;print(math.ceil(($to-$ss)*$fps))")
rows=$(python3 -c "import math;print(math.ceil($n/6))")
ffmpeg -hide_banner -loglevel error -y -ss $ss -t $dur -i "$in" \
  -vf "fps=$fps,scale=320:-1,drawtext=text='%{pts\:flt}':x=4:y=4:fontsize=16:fontcolor=yellow:box=1:boxcolor=black,tile=6x$rows" \
  -frames:v 1 "$out"
