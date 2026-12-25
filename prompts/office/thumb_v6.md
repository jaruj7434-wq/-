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

## 修正（3案目・本番）：ユーザー指定の4点
- 「逃げろ！」を見やすく大きく：ロゴを3行（定時で帰りたい／部長から／逃げろ！）に分け、「逃げろ！」を幅860で大きく。
  白い縁でつながっているため、朱色の本体だけを文字のかたまりごとに取り出し（重心の x で振り分け）、
  かすれの下地を濃い朱色で埋めて、白い縁＋紺の外ふちを作り直した。
- 部長を大きく：背景の切り出しを狭く（ZOOM=1.45、顔を横 64% の位置）。
- 部長の顔の右に吹き出し「残業してけ！！」（白い楕円・黒ふち・赤い文字、2行、しっぽは口へ）。
- 「自宅でできるエクササイズ！」を下いっぱいの紺の帯に、大きく（104px）中央に。種目の札は帯の上段に小さく。
- 走る人は「逃げろ！」と部長のあいだ（中心 x=1010、高さ 460）、タイマーは右下で帯の上。
```
NW=860 RX=1010 RH=460 RY=885 python3 -I scripts/thumbs/office_v6_layout.py $D/bg_1.png $D/title_1.png assets/output/thumbs_giant_v16/runner_3.png $D/timer.png $D/tmp_b.jpg
python3 -I scripts/thumbs/office_border.py $D/tmp_b.jpg $D/thumb_3.jpg
```
- 完成：assets/output/office_escape_v6_thumb.jpg（= thumb_3.jpg）

## 3案目は取り消し（ユーザー：デカすぎ、元に戻して）
- 2案目（thumb_2.jpg）に戻した。3案目のスクリプト（office_v6_layout.py）は記録として残す。
- 完成：assets/output/office_escape_v6_thumb.jpg（= thumb_2.jpg）

## 修正（4案目・本番）：2案目に吹き出しを追加、上の行を「定時は許さない」に
- 書体：Reggae One（Google Fonts、OFL）を github の google/fonts から取得 → assets/source/fonts/（git 管理外）
- ロゴの上の行を描き替え（費用なし）：`office_v6_title2.py` で「定時で帰りたい」を消し（2行目の白い縁は残す）、
  「定時は許さない」を Reggae One・白・紺の太ふちで描いて title_2.png に。
- 吹き出し：`office_v6_bubble.py`。部長の顔の右に白いギザギザの怒りの吹き出し（黒ふち）、しっぽは顔へ。
  文字「残業／してけ!!」は Reggae One、濃い赤→黒っぽい赤のグラデーション、白の内ふち＋黒の外ふち、少し傾ける。
```
SPEED_CX=980 SPEED_CY=470 python3 -I $T/escape_layout.py $D/bg_crop.png assets/output/thumbs_giant_v16/runner_3.png $D/tmp1.jpg 500 735 flip $D/title_2.png 980
python3 -I $T/exercise_banner.py $D/tmp1.jpg $D/tmp2.jpg "ランニング・サイドステップ・スクワット・ジャンプ" "自宅でできるエクササイズ！" "エクササイズ"
python3 -I $T/place_badge.py $D/tmp2.jpg $D/timer.png $D/tmp3.jpg 1500 560 360 -8
python3 -I $T/office_v6_bubble.py $D/tmp3.jpg $D/tmp4.jpg 1610 235 1240 315 265 165 112
python3 -I $T/office_border.py $D/tmp4.jpg $D/thumb_4.jpg
```
- 完成：assets/output/office_escape_v6_thumb.jpg（= thumb_4.jpg）

## 修正（5案目・本番）：種目の文（ランニング・サイドステップ…）を消した
- exercise_banner.py の種目の行に空文字を渡すと、赤い札ごと描かないようにした。ほかは4案目と同じ。
```
python3 -I $T/exercise_banner.py $D/tmp1.jpg $D/tmp2.jpg "" "自宅でできるエクササイズ！" "エクササイズ"
```
- 完成：assets/output/office_escape_v6_thumb.jpg（= thumb_5.jpg）

## 修正（6案目・本番）：吹き出しを小さく、「部長から逃げろ！」を大きく
- ロゴ幅 980→1055（「！」が部長の頭にかからない上限）。走る人は少し小さく（高さ 690、中心 x=480）して文字にかからないように。
- 吹き出しを小さく（半径 265×165→215×135、文字 112→92px）、中心を右上へ（1650,220）。
```
SPEED_CX=980 SPEED_CY=470 python3 -I $T/escape_layout.py $D/bg_crop.png assets/output/thumbs_giant_v16/runner_3.png $D/tmp1.jpg 480 690 flip $D/title_2.png 1055
python3 -I $T/exercise_banner.py $D/tmp1.jpg $D/tmp2.jpg "" "自宅でできるエクササイズ！" "エクササイズ"
python3 -I $T/place_badge.py $D/tmp2.jpg $D/timer.png $D/tmp3.jpg 1500 560 360 -8
python3 -I $T/office_v6_bubble.py $D/tmp3.jpg $D/tmp4.jpg 1650 220 1250 310 215 135 92
python3 -I $T/office_border.py $D/tmp4.jpg $D/thumb_6.jpg
```
- 完成：assets/output/office_escape_v6_thumb.jpg（= thumb_6.jpg）

## 修正（7案目・本番）：「定時は許さない」を元の「定時で帰りたい」と同じ感じの書体に
- 書体を Noto Sans JP Black（Google Fonts、可変フォント、assets/source/fonts/NotoSansJP-VF.ttf、git 管理外）に。
  元の文字に合わせて、白・紺のふち（20px）、字間を少し詰め（0.93）、右へ傾けた斜体（シアー 0.2）＋4°の右上がり。
- `office_v6_title2.py` → title_3.png（L1_FONT=reggae で 4〜6案目の Reggae One 版）。ほかは6案目と同じ。
```
python3 -I $T/office_v6_title2.py $D/title_1.png $D/title_3.png
SPEED_CX=980 SPEED_CY=470 python3 -I $T/escape_layout.py $D/bg_crop.png assets/output/thumbs_giant_v16/runner_3.png $D/tmp1.jpg 480 690 flip $D/title_3.png 1055
（以下 6案目と同じ → thumb_7.jpg）
```
- 完成：assets/output/office_escape_v6_thumb.jpg（= thumb_7.jpg）
