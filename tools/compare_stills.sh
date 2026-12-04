#!/bin/bash
# 参考動画と再現静止画を同じ時刻で上下に並べたシートを作る
# 使い方: tools/compare_stills.sh <参考動画> <パート開始秒(参考動画上)> <stillsディレクトリ> <出力png>
ref=$1; off=$2; dir=$3; out=$4
tmp=$(mktemp -d)
i=0
for f in $(ls $dir/still_*.jpg | sort -t_ -k2 -n); do
  t=$(basename $f .jpg | sed 's/still_//')
  rt=$(python3 -c "print($off+$t)")
  ffmpeg -loglevel error -y -ss $rt -i "$ref" -frames:v 1 -vf "scale=320:180,drawtext=text='REF $t':x=4:y=4:fontsize=14:fontcolor=yellow:box=1:boxcolor=black" $tmp/r.png
  ffmpeg -loglevel error -y -i $f -vf "scale=320:180,drawtext=text='3D $t':x=4:y=4:fontsize=14:fontcolor=cyan:box=1:boxcolor=black" $tmp/c.png
  ffmpeg -loglevel error -y -i $tmp/r.png -i $tmp/c.png -filter_complex vstack $tmp/p_$(printf %03d $i).png
  i=$((i+1))
done
ffmpeg -loglevel error -y -pattern_type glob -i "$tmp/p_*.png" -vf "tile=6x$(( (i+5)/6 ))" -frames:v 1 $out
rm -rf $tmp
