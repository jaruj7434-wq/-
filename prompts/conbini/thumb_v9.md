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
python3 scripts/thumbs/conbini_v9_layout.py bg_1.png ../thumbs_giant_v16/runner_3.png tmp1.jpg 820 680 flip title_1.png 900
python3 scripts/thumbs/exercise_banner.py tmp1.jpg tmp2.jpg "ダッシュ・ジャンプ・スクワット・パンチ" "自宅でできるエクササイズ！" "エクササイズ"
python3 scripts/thumbs/timer_badge.py timer_8.png 8 520
python3 scripts/thumbs/place_badge.py tmp2.jpg timer_8.png tmp3.jpg 1420 430 430 -8
python3 scripts/thumbs/hazard_border.py tmp3.jpg thumb_k.jpg
```
- 走る人影は巨大生物版と同じ runner_3（黒シルエット＋オレンジのふち）を左右反転し、左寄り（中心 x=820）に置く。
- 集中線：店員の顔と走る人のあいだ（1080, 430）から放射状。中心付近は空ける。
- エクササイズだと分かるように：左下に大きな文字「自宅でできるエクササイズ！」（後ろの黒い板なし）＋種目（ダッシュ・ジャンプ・スクワット・パンチ）。
- 右側にストップウォッチのイラスト「8分間」（手元で描画、費用なし）。黄黒の縁取り。
- 完成：assets/output/conbini_escape_v9_thumb.jpg

## 立体タイトルロゴ（Higgsfield, gpt_image_2_6, 2K, high, 透過, 2クレジット）
- job `ba049c93-0ec5-4a19-aff3-f221f5021103` → assets/output/thumbs_conbini_v9/title_1.png
- 要点：2行「バケモノ店員から」（小）／「逃げろ！」（大）。極太ゴシックの立体文字、血のような赤い金属、
  下の行は黄→赤のグラデーション、ひび割れと3本の爪あと、白と黒の外ふち、蛍光灯の青白い反射、少し垂れる滴、右上がり。
