#!/bin/bash
# ref01 の全パートを描画し、比較動画と通し版を作る
# 使い方: tools/render_all.sh [パート番号...](省略時は全パート)
cd "$(dirname "$0")/.."
REF=assets/source/reference/ref01.mp4
OUT=projects/ref01/render
parts=${@:-01 02 03 04 05 06 07 08}
for p in $parts; do
  src=$(grep -o "source: \[[0-9.]*" projects/ref01/scene/part$p.js | grep -o "[0-9.]*$")
  echo "=== part$p (参考 ${src}秒〜) ==="
  node tools/render3d/render.mjs projects/ref01/scene/part$p.js $OUT/part$p.mp4 2>&1 | grep -v "GL Driver" | tail -1
  tools/compare_video.sh $REF $src $OUT/part$p.mp4 $OUT/part${p}_compare.mp4
done
# 通し版(全パートを連結)
ls $OUT/part0?.mp4 | sed "s#^#file '$PWD/#; s#\$#'#" > $OUT/concat.txt
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i $OUT/concat.txt -c copy $OUT/ref01_full.mp4
echo "all done"
