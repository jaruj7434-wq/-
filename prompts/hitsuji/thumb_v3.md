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
