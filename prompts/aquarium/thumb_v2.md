# 水族館から逃げろ v2 サムネイル（本番）

手順はスキル escape-exercise-thumbnail のとおり：Higgsfield で背景 → 立体ロゴ → 走る人影と文字を手元で合成。

## 1. 背景（Higgsfield, nano_banana_pro, 16:9, 4K, 4クレジット）
- job `994ca86b-37c8-4d3c-ba04-334fcdb58976` → assets/output/thumbs_aquarium_v2/bg_1.png（git 管理外）
- 参照画像は使わず（アップロード先がこの環境のネットワーク設定で使えなかった）、動画の人魚の怪物の特徴を言葉で指定：
  青白い死人のような肌、濡れた長い黒髪、白く光る目、針のような歯、長い腕と鉤爪、破れた黒い上着、黒っぽい鱗の尾。
- 要点：夜の水族館の海中トンネルのガラスが割れ、水とガラス片と一緒に巨大な人魚の怪物がカメラへ飛びかかる。
  怪物は右側に大きく、頭は上から15〜40%。左下〜中央下は空いた床（走る人用）、左上は暗く簡素（タイトル用）。
  青い水の光と赤い非常灯。文字・看板・ロゴなし。thumbnail-generation の house prompt structure で組み立て。

## 2. 立体タイトルロゴ（Higgsfield, gpt_image_2_6, 2K, high, 透過, 2クレジット）
- job `e28d8cd7-fd13-4dcb-96d2-b8c539e6614c` → assets/output/thumbs_aquarium_v2/title_1.png
- 2行「人魚のバケモノから」（小・濡れた深海ブルーの金属）／「逃げろ！」（大・黄→赤のグラデーション）。
  極太ゴシックの立体文字、ひび割れと3本の爪あと、水滴が垂れる、白と黒の外ふち、シアンの光、右上がり。
- 文字は灰色の背景に載せて目で確認済み（間違いなし）。

## 3〜4. 合成（費用なし）
```
D=assets/output/thumbs_aquarium_v2; T=scripts/thumbs
SPEED_CX=1080 SPEED_CY=430 python3 -I $T/escape_layout.py $D/bg_1.png assets/output/thumbs_giant_v16/runner_3.png $D/tmp1.jpg 620 640 flip $D/title_1.png 900
python3 -I $T/exercise_banner.py $D/tmp1.jpg $D/tmp2.jpg "ダッシュ・ジャンプ・サイドキック・空気椅子" "自宅でできるエクササイズ！" "エクササイズ"
python3 -I $T/timer_badge.py $D/timer.png 8 520
python3 -I $T/place_badge.py $D/tmp2.jpg $D/timer.png $D/tmp3.jpg 1480 610 330 -8
python3 -I $T/hazard_border.py $D/tmp3.jpg $D/thumb_1.jpg
```
- 怪物が右側の中央を大きく占めるので、タイマーはいつもの右中央ではなく右下（左上の角が 1480,610、幅 330）に置いた。
  place_badge.py の X Y はバッジの左上の座標。
- 走る人は runner_3 を左右反転し、左寄り（中心 x=620、高さ 640）。
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（1920×1080）

## 作り直し（2案目・本番）：前回（コンビニ版）と見た目が同じすぎたため
- ユーザー指摘：タイトルのサイズ・色・フォントの感じ・配置が前回と同じすぎる。
- タイトルロゴを作り直し（Higgsfield, gpt_image_2_6, 2K, high, 透過, 2クレジット）
  - job `c1c8bab8-9629-4541-88c6-df3a08a54f67` → assets/output/thumbs_aquarium_v2/title_2.png
  - 「真夜中の水族館」（細い白の明朝体・シアンの光）／「脱出せよ」（荒々しい毛筆、氷のような白〜シアン、水しぶき、端に赤いにじみ）
  - 黄色・金属・白い太ふちは使わない。文字は目で確認済み。
- 構成も変更（費用なし）：`scripts/thumbs/aquarium_v2_layout.py`
  - 背景を左右反転：怪物は左、走る人は右（シアンの光）、タイトルは右上
  - 集中線の代わりに、上から差す水中の光の筋と泡
  - 下いっぱいに水色の帯「自宅でできるエクササイズ！」、その上に白い札で種目
  - タイマーは左下に小さく、黄黒の縁取りの代わりに青い枠
```
D=assets/output/thumbs_aquarium_v2
python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_1.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_2.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（1案目 thumb_1.jpg は不採用）

## 修正（3案目・本番）：ユーザー指定の4点
- 「自宅でできるエクササイズ！」を大きく（132px）、水色の帯の真ん中に（左右・上下とも中央）。
- 帯の文字と種目の文字を、見やすい Noto Sans CJK JP Bold に変更（種目は白い札に紺の文字で中央）。
- 「脱出せよ」を大きく：ロゴを2行に分け、「脱出せよ」を幅930で少し縦に伸ばし、人魚の髪と腕にかからない右上いっぱいに。
  「真夜中の水族館」はその上に小さく。走る人は右下へ小さめに移動。
- 全体に集中線（中心は怪物の顔と走る人のあいだ 1000,470）。水中の光の筋はやめた。
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_3.jpg）

## 修正（4案目・本番）：ユーザー指定の4点
- 「自宅でできるエクササイズ！」を前のフォント（Dela Gothic One、118px）に戻した。種目の札は見やすい Noto Sans CJK JP Bold のまま、左寄せ。
- 「脱出せよ」をさらに大きく（幅950、縦に1.32倍）。「真夜中の水族館」の下にすき間をあけて置き、文字どうしが重ならないように。
- 走る人は「脱出せよ」の文字の下端から帯の上端まで、文字にかからない範囲でいっぱいの大きさ（右下）。
- 集中線を濃く（本数 220→340、白く・不透明に）。
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_4.jpg）

## 修正（5案目・本番）
- 種目の文（ダッシュ・ジャンプ…）を消した。
- 走る人は「脱出せよ」の下に、文字（タイトルと帯の文字）にかからない最大の大きさで自動配置
  （文字のまわり約10pxの余白を見て、大きい順に試して最初に入った大きさ。今回は高さ420px、中心 x≈1520）。
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_5.jpg）

## 修正（6案目・本番）
- 走る人をさらに大きく（高さ420→490px）。文字にかからない判定を「文字の本体（白〜水色）」だけにし、
  赤いしずくや水しぶきの粒には少しかかってもよいことにした（余白は約5px）。人魚の尾びれ側から順に置き場所を試す。
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_6.jpg）

## 修正（7案目・本番）：走る人をもっと左へ
- 人魚の尾びれのすぐ右（中心 x=1150）に固定し、その位置で文字にかからない最大の大きさ（高さ420px）。
```
RUN_CX=1150 python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_1.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_7_1150.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_7_1150.jpg）

## 修正（8案目・本番）
- 「脱出せよ」をできるだけ上へ。「真夜中の水族館」（幅470）は右上の端に置き、その下の「せよ」の本体に重ならない一番上まで「脱出せよ」を上げる。
- 空いた分、走る人を左（中心 x=880、人魚の尾びれと腕の前）へ動かし、文字にかからない最大の大きさ（高さ570px）に。
```
RUN_CX=880 python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_1.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_8_880.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_8_880.jpg）

## 修正（9案目・本番）
- 背景を1.10倍に拡大し、右端を切り出して人魚を左へ寄せた（BG_ZOOM）。集中線の中心は人魚の顔の近く（640,380）。
- 「脱出せよ」は右側の上下の真ん中（帯より上の範囲で）。「真夜中の水族館」は「せよ」の上。
- 走る人は左寄り（中心 x=820）で、文字にかからない最大（高さ540px）。人魚の顔は隠さない。
```
RUN_CX=820 python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_1.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_9_820.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_9_820.jpg）

## 修正（10案目・本番）
- 右側の背景が見えなくなっていた原因：タイトルの下地として重ねた紺色の影が濃すぎた → 薄く（TITLE_DARK=70）して背景を残す。
- 背景を1.25倍に拡大し、右端を切り出して人魚をさらに左へ。集中線の中心は（560,360）。
- 走る人を大きく（高さ700px）、中心 x=780。
```
RUN_CX=780 SPEED_CX=560 SPEED_CY=360 python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_1.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_10_780.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_10_780.jpg）

## 10案目は取り消し（ユーザー：やりすぎ、元に戻して）
- 9案目（thumb_9_820.jpg）に戻した。合成スクリプトも9案目の版に戻した。

## 背景の作り直し（11案目・本番）：走る人が入る構図の背景
- Higgsfield, nano_banana_pro, 16:9, 4K, 4クレジット：job `9947de9f-cdac-4d96-b612-9b25aecf9599` → assets/output/thumbs_aquarium_v2/bg_2.png
- 要点：人魚は最初から左側（画面の左40%）、中央〜右下は何もない濡れたトンネルの床（走る人用）、
  右側は奥へ続く青いトンネル（暗くしすぎない、タイトル用）。割れたガラス・水しぶき・赤い非常灯。文字なし。
- 合成：反転・拡大なし、タイトルは右上（TITLE_POS=top）、右側の影は薄く（TITLE_DARK=60）、
  走る人はトンネルの床の上（中心 x=1400、高さ560px）、集中線の中心は人魚と走る人のあいだ（900,430）。
```
BG_FLIP=0 BG_ZOOM=1.0 TITLE_DARK=60 TITLE_POS=top SPEED_CX=900 SPEED_CY=430 RUN_CX=1400 RUN_MAX=720 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_11.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_11.jpg）

## 修正（12案目・本番）：走る人を画面の真ん中に
- 中心 x=960。上に「脱」の文字があるため、文字にかからない最大は高さ460px。
```
BG_FLIP=0 BG_ZOOM=1.0 TITLE_DARK=60 TITLE_POS=top SPEED_CX=900 SPEED_CY=430 RUN_CX=960 RUN_MAX=720 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_12_960.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_12_960.jpg）

## 試し（13案目・未採用）：「脱出せよ」を上下中央でかなり大きく、その後ろに走る人を大きく
- TITLE_W=1150 / 1300、TITLE_POS=mid、RUN_BEHIND=1 RUN_H=820 RUN_CX=1250
- 結果：走る人は黒いシルエットなので、文字の影に溶けて頭と足先しか見えない。幅1300は人魚の顔にかかる。
- 比較画像：assets/output/thumbs_aquarium_v2/try_behind_compare.jpg（本番のサムネは 12案目のまま）

## 修正（14案目・本番）：走る人をタイトルの手前に大きく
- 後ろに入れると見えないため手前へ。「脱出せよ」は幅1150で上側（TITLE_POS=top）、走る人は高さ700pxで手前に置き、
  文字の下端に少しだけ重ねる（下の方は帯の後ろへ沈める RUN_SINK=150）。中心 x=1000（人魚の爪が走る人へ伸びる形）。
```
BG_FLIP=0 BG_ZOOM=1.0 TITLE_DARK=60 TITLE_POS=top TITLE_W=1150 SPEED_CX=900 SPEED_CY=430 RUN_FRONT=1 RUN_H=700 RUN_SINK=150 RUN_CX=1000 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_2.png $D/timer.png $D/thumb_14_1000.jpg
```
- もう1案（RUN_CX=1300、「出」の下）：thumb_14_1300.jpg。比較：front_compare.jpg
- （14案目の完成版は thumb_14_1000.jpg）

## 修正（15案目・本番）：「脱出せよ」→「逃げろ！」
- ロゴを作り直し（gpt_image_2_6、2K、高品質、透過、2クレジット）。job `bc2fa5e5-4197-4bf3-8f21-6bc8da87c212` → `title_3.png`
  - 上の行「真夜中の水族館から」（細い明朝・白＋水色の光）、下の行「逃げろ！」（荒い毛筆・氷の白〜水色・水しぶき・赤い墨）
- 2行の切れ目が y≈444 なので、分割位置を `TITLE_SPLIT` で指定できるようにした（既定は 482）。「から」が増えたぶん TOP_W=560。
```
BG_FLIP=0 BG_ZOOM=1.0 TITLE_DARK=60 TITLE_POS=top TITLE_SPLIT=444 TOP_W=560 TITLE_W=1000 SPEED_CX=900 SPEED_CY=430 RUN_FRONT=1 RUN_H=700 RUN_SINK=150 RUN_CX=1000 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_3.png $D/timer.png $D/thumb_15_1000.jpg
```
- 幅1150の案（thumb_15_1150.jpg）は「逃」が人魚の手と走る人にかかるため、幅1000を採用。
- （15案目の完成版は thumb_15_1000.jpg）

## 修正（16案目・不採用）：人魚をもう少し左へ、走る人と文字の重なりを減らす
- 背景を 1.12 倍に拡大して右端基準で切り出し（人魚が左へ寄る。右側の背景は残る）。
- 走る人は高さ 600px・中心 x=880 にして、「逃」の下端に頭が少しかかる程度に。
```
BG_FLIP=0 BG_ZOOM=1.12 TITLE_DARK=60 TITLE_POS=top TITLE_SPLIT=444 TOP_W=560 TITLE_W=1000 SPEED_CX=900 SPEED_CY=430 RUN_FRONT=1 RUN_H=600 RUN_SINK=150 RUN_CX=880 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_3.png $D/timer.png $D/thumb_16_a.jpg
```
- もう1案（BG_ZOOM=1.20、RUN_H=560、RUN_CX=860）：thumb_16_b.jpg。人魚の手が走る人に近く、走る人が小さく見えるため不採用。
- ユーザー判断で不採用（「やっぱ戻して」）→ 本番は 15案目に戻した。
- （15案目の完成版は thumb_15_1000.jpg）

## 修正（17案目）：「逃げろ！」を右へ行くほど下がる斜めに、走る人に重ならないように
- 15案目（人魚の位置・走る人はそのまま）から。ロゴの下の行を1文字ずつのレイヤーに分ける：
```
python3 -I scripts/thumbs/split_glyphs.py $D/title_3.png 444 976,1800/600:1480,2256 $D/g3
```
  （光で全部つながっているので、文字の本体を少し削った塊を重心で振り分け。「ろ」の左下の払いは y で区切りを変えて「ろ」側へ）
- `TITLE_DIAG=$D/g3` で1文字ごとに DIAG_STEP px ずつ下げて並べ、走る人（＋余白 RUN_PAD）と「真夜中の水族館から」に
  文字の本体が重ならない範囲で一番大きく・一番上に自動配置（結果：幅860、1文字140pxずつ下げる）。
```
BG_FLIP=0 BG_ZOOM=1.0 TITLE_DARK=60 TITLE_POS=top TITLE_SPLIT=444 TOP_W=560 TITLE_DIAG=$D/g3 DIAG_STEP=140 SPEED_CX=900 SPEED_CY=430 RUN_FRONT=1 RUN_H=700 RUN_SINK=150 RUN_CX=1000 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_3.png $D/timer.png $D/thumb_17_s140.jpg
```
- もう1案（DIAG_STEP=90、傾きゆるめ）：thumb_17_s90.jpg。190 は帯にかかるため不可。
- （17案目の完成版は thumb_17_s140.jpg）

## 修正（18案目・本番）：もっと見やすく
- 文字の本体（しずくは除く）のまわりに濃い紺の縁取り `TITLE_STROKE=9`（しずくまで縁取ると汚く見えたため本体だけ）。
- 傾きを少しゆるめ（DIAG_STEP=90）、走る人を高さ 600px・中心 x=940 に少し小さくして、そのぶん「逃げろ！」を幅 860→1060 に拡大。
  「真夜中の水族館から」も TOP_W=600 に。
```
BG_FLIP=0 BG_ZOOM=1.0 TITLE_DARK=60 TITLE_POS=top TITLE_SPLIT=444 TOP_W=600 TITLE_DIAG=$D/g3 DIAG_STEP=90 TITLE_STROKE=9 RUN_PAD=11 SPEED_CX=900 SPEED_CY=430 RUN_FRONT=1 RUN_H=600 RUN_SINK=150 RUN_CX=940 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_3.png $D/timer.png $D/thumb_18_d.jpg
```
- もう1案（走る人 640px・中心 960、文字幅 960）：thumb_18_c.jpg
- （18案目の完成版は thumb_18_d.jpg）

## 修正（19案目・本番）：走る人を「自宅でできるエクササイズ！」の帯より手前に
- `OVER_BAND=1` で、走る人を帯と文字のあとに描く（足が帯の上に出る）。ほかは18案目と同じ。
```
OVER_BAND=1 BG_FLIP=0 BG_ZOOM=1.0 TITLE_DARK=60 TITLE_POS=top TITLE_SPLIT=444 TOP_W=600 TITLE_DIAG=$D/g3 DIAG_STEP=90 TITLE_STROKE=9 RUN_PAD=11 SPEED_CX=900 SPEED_CY=430 RUN_FRONT=1 RUN_H=600 RUN_SINK=150 RUN_CX=940 \
  python3 -I scripts/thumbs/aquarium_v2_layout.py $D/bg_2.png assets/output/thumbs_giant_v16/runner_3.png $D/title_3.png $D/timer.png $D/thumb_19_d.jpg
```
- もう1案（走る人を少し上げて「る」にかかる量を減らす、RUN_SINK=110。タイトル幅は960になる）：thumb_19_c.jpg
- 人魚も rembg（isnet-general-use）で切り抜いて手前に出す `MON_CUT=` も試したが、尾は帯まで届かず、ガラス片だけが文字にかかって見にくいので不採用。
- （19案目の完成版は thumb_19_d.jpg）

## 修正（20案目・本番）：「る」にぎりぎりかからない高さへ
- `ABOVE_TEXT=1`：帯の文字（縁取り込み）に走る人がかからない一番下を自動で探して置く（足元 y=944）。タイトルは18・19案目と同じ大きさのまま。
```
ABOVE_TEXT=1 OVER_BAND=1 （ほかは19案目と同じ） ... $D/thumb_20.jpg
```
- 完成：assets/output/aquarium_escape_v2_thumb.jpg（= thumb_20.jpg）
