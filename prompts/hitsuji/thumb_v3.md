# 巨大ひつじから逃げろ v3：サムネイル

完成：`assets/output/hitsuji_escape_v3_thumb.jpg`（1920×1080、git 管理外）。素材は `assets/output/thumbs_hitsuji_v3/`。
手順はスキル `escape-exercise-thumbnail` のとおり。費用は合計 約8クレジット。

## Higgsfield のジョブ
| 素材 | モデル | ジョブ | 保存名 |
|---|---|---|---|
| 背景（4K・16:9） | nano_banana_pro、参照＝親分ひつじの参照画像 05ece9c9-1d70-41ae-bb13-5880b2edc07d | 855d8ea9-d13d-472b-96d6-b2a832e50634 | bg_1.png |
| 立体ロゴ（2K・透過） | gpt_image_2_6 | c9b73653-7b21-46a6-8954-da108bedd846 | title_1.png |
| 走る人（2K・透過） | gpt_image_2_6 | 6b40f3e5-4f3c-4895-8638-c82319bf31ce | runner_v3.png |

- 前の `thumbs_giant_v16/runner_3.png` は環境ごと消えていて履歴でも見つからなかったので、走る人を作り直した。
  正面向き・強い前傾・もも上げのダッシュ、黒シルエット＋白〜オレンジのリムライト。今後はこのジョブから再ダウンロードして使い回せる（無料）。

### 背景プロンプトの要点
雪の山道（赤白ポール＋ロープ）を、ビルほど大きい親分ひつじ（参照画像どおり：クリーム色の毛・金茶の巻き角・灰色の顔・光る目・しめ縄）が
2本足でこちらへ突進、片手を前へ、雪が爆発。後ろに雲海から昇る初日の出とゴッドレイ。ひつじは右寄り・頭は上から15〜40%。
左下〜中央下は何もない雪道、左上は暗い青空。No text, no watermark.

### ロゴ
上の行「巨大ひつじから」（氷と雪の白〜水色）、下の行「逃げろ！」（金→オレンジ赤、つらら・ひび・爪あと）、白と黒のふち。文字は目で確認済み。

## 合成
```bash
D=assets/output/thumbs_hitsuji_v3; T=scripts/thumbs
SPEED_CX=1000 SPEED_CY=470 python3 -I $T/escape_layout.py $D/bg_1.png $D/runner_v3.png $D/tmp1.jpg 600 640 noflip $D/title_1.png 820
python3 -I $T/exercise_banner.py $D/tmp1.jpg $D/tmp2.jpg "サイドステップ・ジャンプ・もも上げ・スクワット" "自宅でできるエクササイズ！" "エクササイズ"
python3 -I $T/timer_badge.py $D/timer.png 8 520
python3 -I $T/place_badge.py $D/tmp2.jpg $D/timer.png $D/tmp3.jpg 1500 610 340 -8
python3 -I $T/hazard_border.py $D/tmp3.jpg $D/thumb_2.jpg
cp $D/thumb_2.jpg assets/output/hitsuji_escape_v3_thumb.jpg
```
- 走る人は反転しない（もともと正面向き）。タイマーは X=1700 だと右端で切れたので 1500 に。

## 年末年始版：これまでのサムネとの差別化
ユーザーの指摘「今まで作ってきたサムネと配置などが同じすぎる。年末年始ネタなんだからそれ系の文言を入れたり差別化して」を受けて、
同じ背景・ロゴ・走る人のまま、合成を `scripts/thumbs/hitsuji_v3_newyear.py` で作り直した（追加の費用なし）。

| これまで | 年末年始版 |
|---|---|
| 集中線 | 初日の出から放射状に広がる金色の光の筋 |
| 黄黒のハザード縁 | 朱と金の額縁、四隅に金の飾り |
| 左下の赤い帯＋「自宅でできるエクササイズ！」 | 左下の絵馬：「正月太り解消！」「自宅でできる」「エクササイズ」＋紅白の帯に種目 |
| 右のストップウォッチ「8分間」 | 右下の朱印「8分間」 |
| （なし） | 左の赤い短冊「2027 元旦 未年」、ロゴ下の紅白リボン「初日の出エクササイズ」 |
| 走る人はオレンジの光彩・左寄り | 金色の光彩・中央寄り（太陽の光を受ける） |

```bash
D=assets/output/thumbs_hitsuji_v3
python3 -I scripts/thumbs/hitsuji_v3_newyear.py $D/bg_1.png $D/runner_v3.png $D/title_1.png $D/thumb_ny2.jpg
cp $D/thumb_ny2.jpg assets/output/hitsuji_escape_v3_thumb.jpg
```

## 年末年始版・改
ユーザー指定：タイトルを「今年の干支　巨大ひつじから逃げろ！」に、集中線をもっとくっきり。
- ロゴは作り直さず（費用なし）、ロゴの上に朱の札「今年の干支」（白い明朝・金ふち）を手元で描いて足した。ロゴは幅 700 で少し下げた。
- 光の筋をやめて、くっきりした白い集中線（細く鋭い、うすい影つき）。中心はひつじの顔と走る人のあいだ（1150, 430）。
- 走る人は中心 x=1080 に。
```bash
D=assets/output/thumbs_hitsuji_v3
python3 -I scripts/thumbs/hitsuji_v3_newyear.py $D/bg_1.png $D/runner_v3.png $D/title_1.png $D/thumb_ny3.jpg
cp $D/thumb_ny3.jpg assets/output/hitsuji_escape_v3_thumb.jpg
```

## すっきり版（採用）
ユーザーの指摘「文字がごちゃごちゃしすぎている。逃げろの文字に今年の干支・ひつじからを付け足して一から作り直して」を受けて。
- ロゴを作り直し（gpt_image_2_6・2K・透過、約2クレジット）：ジョブ `94fce7aa-caf0-4bf4-b854-e4b4ac2f6dcc` → `title_2.png`。
  上の行「今年の干支」（赤と金・青海波と梅の模様）、下の行「ひつじから」（氷と雪）＋「逃げろ！」（金→オレンジ赤・つらら・爪あと）。文字は目で確認済み。
- 短冊・札・紅白リボンを外した。残したのは集中線・走る人・絵馬（正月太り解消！／自宅でできる／エクササイズ＋種目）・朱印「8分間」・額縁。
- 合成は `scripts/thumbs/hitsuji_v3_clean.py`（ロゴ幅 980、左上）。
```bash
D=assets/output/thumbs_hitsuji_v3
python3 -I scripts/thumbs/hitsuji_v3_clean.py $D/bg_1.png $D/runner_v3.png $D/title_2.png $D/thumb_c3.jpg
cp $D/thumb_c3.jpg assets/output/hitsuji_escape_v3_thumb.jpg
```
- ユーザー指定で「正月太り解消！」を絵馬の中（いちばん上の行）に戻した。
