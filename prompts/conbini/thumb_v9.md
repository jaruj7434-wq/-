# コンビニ逃走 v9 サムネイル（本番）

手順（CLAUDE.md のサムネ手順どおり）：Higgsfield で背景 → 走る人影 → 文字

## 1. 背景（Higgsfield, nano_banana_pro, 16:9, 4K, 4クレジット）
- job `1a5a2e69-5c52-4209-a3c3-eba0bbe08129`
- 参照画像：バケモノ店員のキャラ画像 job `6d822577-b974-491b-bda5-95f9a8275886`
- 要点：深夜2時・大雨、明るいコンビニの前の濡れた道。バケモノ店員が店から飛び出し、裂けた口で爪を伸ばして
  カメラへ迫る（後ろから追ってくる構図）。左下〜中央下は走る人を置くために空ける、左上は暗く簡素に（タイトル用）。
  看板・ロゴ・文字なし。thumbnail-generation ワークフローの house prompt structure で組み立て。
- 保存先：assets/output/thumbs_conbini_v9/bg_1.png（git 管理外）

## 2〜3. 走る人影と文字（費用なし）
```
python3 scripts/thumbs/conbini_v9_layout.py bg_1.png ../thumbs_giant_v16/runner_3.png tmp1.jpg 1040 740
python3 scripts/thumbs/corner_caption.py tmp1.jpg tmp2.jpg scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf "自宅でできる8分間エクササイズ！" 58 "8分間"
python3 scripts/thumbs/hazard_border.py tmp2.jpg thumb_e.jpg
```
- 走る人影は巨大生物版と同じ runner_3（黒シルエット＋オレンジのふち）。店の明るいガラスの前に置き、店員の爪のすぐ前にくる位置。
- タイトル「バケモノ店員から／逃げろ！」（Dela Gothic One、黄→赤のグラデーション＋白・黒ふち）、左下に運動の表示、黄黒の縁取り。
- 完成：assets/output/conbini_escape_v9_thumb.jpg
