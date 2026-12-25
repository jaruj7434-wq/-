# 部長から逃げろ v6 サムネイル

手順はスキル escape-exercise-thumbnail のとおり：Higgsfield で背景 → 立体ロゴ → 走る人影と文字を手元で合成。
前の動画（コンビニ＝黄色い金属文字・黄黒ハザード、水族館＝氷色の毛筆・青枠）と見た目がかぶらないよう、
タイトルは朱色の判子風、縁取りは朱色＋白線＋紺にした。

## 1. 背景（Higgsfield, nano_banana_pro, 16:9, 4K, 4クレジット）
- job `510d7383-47c6-4bba-94e9-2ef8c10b05ca` → assets/output/thumbs_office_v6/bg_1.png（git 管理外）
- 参照：部長の参照画像（job `2d7a16f9-c071-4dd1-9eec-4068fccdcdd1`）を image_references に指定して同じ見た目に。
- 要点：夜のオフィスで、部長がガラス扉を突き破ってカメラへ飛びかかる。書類が大量に舞い、割れた蛍光灯から火花、
  青白い蛍光灯と赤い非常灯。左下は空いた床、左上は暗め。文字・看板・ロゴなし。house prompt structure で組み立て。

## 2. タイトルロゴ（Higgsfield, gpt_image_2_6, 2K, high, 透過, 2クレジット）
- job `5365b18d-9113-42e4-b233-5f3b477385a2` → assets/output/thumbs_office_v6/title_1.png
- 「定時で帰りたい」（小・白いゴシック・紺の縁）／「部長から逃げろ！」（大・朱色の判子風のかすれた極太文字・白い縁）、紙が数枚舞う。
- 文字は灰色の背景に載せて目で確認済み（間違いなし）。

## 3〜4. 合成（費用なし）
```
D=assets/output/thumbs_office_v6; T=scripts/thumbs
# 背景の左84%を切り出して部長を右へ寄せる（上を4%落とす）→ bg_crop.png
SPEED_CX=980 SPEED_CY=470 python3 -I $T/escape_layout.py $D/bg_crop.png assets/output/thumbs_giant_v16/runner_3.png $D/tmp1.jpg 500 735 flip $D/title_1.png 980
python3 -I $T/exercise_banner.py $D/tmp1.jpg $D/tmp2.jpg "ランニング・サイドステップ・スクワット・ジャンプ" "自宅でできるエクササイズ！" "エクササイズ"
python3 -I $T/timer_badge.py $D/timer.png 8 520
python3 -I $T/place_badge.py $D/tmp2.jpg $D/timer.png $D/tmp3.jpg 1500 560 360 -8
python3 -I $T/office_border.py $D/tmp3.jpg $D/thumb_2.jpg
```
- 完成：assets/output/office_escape_v6_thumb.jpg（= thumb_2.jpg、1920×1080）
