#!/bin/bash
# ひつじ v2 の素材（すべて CC0：Poly Haven）を Hugging Face のミラーから取ってくる。git 管理外の assets/ に保存。
#   使い方: ./fetch_assets.sh
#   ほかに必要なもの: assets/fonts（../giant3d/assets/fonts からコピー）、assets/models/ram.glb（prompts/hitsuji/ram.md の骨入れジョブ）、assets/models/fist.glb（Higgsfield 3D ジョブ a3310207-daa2-415f-9692-d17a70d7bd5b、コンビニ v4 の拳）
set -u
cd "$(dirname "$0")"
HF=https://huggingface.co/datasets
mkdir -p assets/pbr assets/sky assets/fonts
cp --update=none ../giant3d/assets/fonts/{ShipporiMincho-Medium,ShipporiMincho-ExtraBold,ReggaeOne-Regular}.ttf assets/fonts/
for t in leafy_grass sparse_grass gravel_floor stone_pathway dark_wood oak_wood_planks white_plaster_02 grey_roof_tiles_02 wood_floor snow_02 snow_03 rock_08 rock_06 pine_bark; do
  for f in diff nor_gl arm; do
    o=assets/pbr/${t}_${f}_1k.jpg; [ -s "$o" ] && continue
    for try in 1 2 3; do
      code=$(curl -sL -o "$o" -w '%{http_code}' "$HF/hanshuo123i/polyhaven-textures-1k/resolve/main/$t/${t}_${f}_1k.jpg")
      [ "$code" = 200 ] && break; rm -f "$o"; echo "retry $t $f ($code)"; sleep 60
    done
  done
done
for s in qwantani_dusk_2_puresky qwantani_sunrise_puresky qwantani_night_puresky; do
  o=assets/sky/${s}_4k.jpg; [ -s "$o" ] && continue
  curl -sL -o assets/sky/$s.png "$HF/Azily/polyhaven_outdoor/resolve/main/${s}_8k.png" && ffmpeg -y -loglevel error -i assets/sky/$s.png -vf scale=4096:2048 -q:v 2 "$o" && rm -f assets/sky/$s.png
done
echo done
