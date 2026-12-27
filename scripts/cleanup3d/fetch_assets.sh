#!/bin/bash
# v2 のリアル化素材（すべて CC0：Poly Haven）を Hugging Face のミラーから取ってくる
# 使い方: ./fetch_assets.sh   （assets/pbr, assets/hdr, assets/sky に保存。git 管理外）
set -u
cd "$(dirname "$0")"
HF=https://huggingface.co/datasets
TEX="wood_floor laminate_floor_02 plank_flooring_02 oak_wood_planks white_plaster_02 painted_plaster_wall beige_wall_001 white_rough_plaster tatami_mat exterior_wall_cladding grey_roof_tiles_02 concrete_block_wall asphalt_02 clean_asphalt leafy_grass sparse_grass gravel_floor stone_pathway concrete_floor_painted fabric_pattern_05 fabric_pattern_07 fabric_leather_02 wood_table_001 kitchen_wood fine_grained_wood dark_wood interior_tiles denim_fabric quatrefoil_jacquard_fabric worn_plaster_wall"
mkdir -p assets/pbr assets/hdr assets/sky
for t in $TEX; do
  for f in diff nor_gl arm; do
    o=assets/pbr/${t}_${f}_1k.jpg; [ -s "$o" ] && continue
    for try in 1 2 3; do
      code=$(curl -sL -o "$o" -w '%{http_code}' "$HF/hanshuo123i/polyhaven-textures-1k/resolve/main/$t/${t}_${f}_1k.jpg")
      [ "$code" = 200 ] && break; rm -f "$o"; echo "retry $t $f ($code)"; sleep 60
    done
    sleep 0.5
  done
done
for h in studio_kominka_01 studio_kominka_02 studio_kominka_03 small_empty_house lythwood_room old_room; do
  o=assets/hdr/${h}_1k.hdr; [ -s "$o" ] || curl -sL -o "$o" "$HF/felsager/polyhaven_1k/resolve/main/hdris/indoor_1k/${h}_1k.hdr"; sleep 1
done
[ -s assets/hdr/venice_sunset_1k.hdr ] || curl -sL -o assets/hdr/venice_sunset_1k.hdr https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/equirectangular/venice_sunset_1k.hdr
for s in qwantani_dusk_2_puresky qwantani_sunset_puresky qwantani_night_puresky; do
  o=assets/sky/${s}_8k.png; [ -s "$o" ] || curl -sL -o "$o" "$HF/Azily/polyhaven_outdoor/resolve/main/${s}_8k.png"; sleep 1
done
echo done
