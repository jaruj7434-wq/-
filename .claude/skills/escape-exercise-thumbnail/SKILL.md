---
name: escape-exercise-thumbnail
description: このチャンネルの「怪物から逃げるエクササイズ動画」の YouTube サムネイルを作る手順。Higgsfield で「後ろから化け物が迫る」背景と立体タイトルロゴを作り、集中線・走る人影・「自宅でできるエクササイズ！」・タイマー「◯分間」・黄黒の縁取りを手元で合成する。サムネ、サムネイル、カバー画像、thumbnail を頼まれたら使う。
---

# 逃走エクササイズ動画のサムネイル

完成見本：`assets/output/conbini_escape_v9_thumb.jpg`（作り方の記録は `prompts/conbini/thumb_v9.md`）。

## 守ること
- **エクササイズ動画だと一目で分かること**が最優先。ホラーは運動を楽しくするための演出。
  左下に大きく「自宅でできるエクササイズ！」と種目名を、右側にタイマーのイラストで動画の長さを入れる。
- **Higgsfield の生成は、必ず先に費用を伝えてチャットで確認を取ってから**。`use_unlim` はこのプランでは使えないので `use_unlim: false`。
  背景（nano_banana_pro 4K）は約4クレジット、ロゴ（gpt_image_2_6 2K 透過）は約2クレジット。
  費用は生成前に `estimate_image_cost` で確かめる。
- 生成前に `get_preset_instructions({ preset: "/thumbnail-generation" })` を読み、house prompt structure で背景のプロンプトを組む。
- 実在のブランド名・ロゴ・読める看板は入れない。怪物はオリジナルのキャラクターだけ。
- 生成した画像は `assets/output/thumbs_<動画名>/` に保存（git 管理外）。手順・プロンプト・ジョブ ID は `prompts/<動画名>/thumb_<版>.md` に残してコミットする。
- 動画のコマに文字を載せるだけの簡易版は、運動動画に見えないので使わない。

## 手順

### 1. 背景（Higgsfield）
- `generate_image`、`model: "nano_banana_pro"`、`aspect_ratio: "16:9"`、`resolution: "4k"`。
- 動画に出てくる怪物のキャラ画像があれば、`medias: [{value: <ジョブID>, role: "image_references"}]` で参照して同じ見た目にする。
- プロンプトの要点：
  - 動画の舞台で、怪物がカメラに向かって飛びかかってくる。後ろから追ってくる構図。
  - 怪物は大きく、右〜中央に置き、頭は上から15〜45%の位置。
  - **左下〜中央下は何もない地面にして空ける**（走る人を置く場所）。**左上は暗く簡素に**（タイトル用）。
  - 色は鮮やかで高コントラスト。`No text, no readable UI labels, no store signs with words, no brand logos, no watermark.`
- 出来上がったら `curl` で `bg_1.png` として保存し、縮小して目で確認する。

### 2. 立体タイトルロゴ（Higgsfield）
- `generate_image`、`model: "gpt_image_2_6"`、`resolution: "2k"`、`quality: "high"`、`background: "transparent"`、`aspect_ratio: "16:9"`。
- 2行のロックアップにする。上の行は小さく（例「バケモノ店員から」）、下の行は大きく（例「逃げろ！」）。
- 文字は一字一句そのまま書かせ、`Render every character exactly as written` と指定する。
- デザインの例：
  - 極太ゴシックの立体文字で、表面は舞台に合った金属や岩の質感。
  - 下の行は黄→赤のグラデーション。
  - ひび割れと爪あと。
  - 白と黒の外ふち、少し右上がり。
  - `Only the logo — no background`。
- 保存したら、灰色の背景に載せて**文字が正しいか必ず目で確認**する。間違っていたら作り直す（その前にもう一度確認を取る）。

### 3. 走る人影（費用なし）
- 透過 PNG のシルエットを使い回す：`assets/output/thumbs_giant_v16/runner_1〜4.png`。
  - 手元にないとき（環境が新しくなると消える）は、ひつじ v3 で作り直した走る人（正面向き、反転不要）を無料で再ダウンロードする：
    ジョブ `6b40f3e5-4f3c-4895-8638-c82319bf31ce`（`show_generations` の URL を curl、`prompts/hitsuji/thumb_v3.md` 参照）。
  - 正面向きの黒いシルエットに、オレンジのリムライト。
  - 見本で使ったのは runner_3 を左右反転したもの。
- 足元は下端から少しはみ出させ、明るい背景の前に置くと、シルエットがくっきり見える。

### 4. 合成（費用なし、`scripts/thumbs/`）
```bash
D=assets/output/thumbs_<動画名>; T=scripts/thumbs
# 背景＋集中線＋ロゴ＋走る人（RX=人の中心x, RH=人の高さ, flip=左右反転, ロゴ幅）
SPEED_CX=1080 SPEED_CY=430 python3 -I $T/escape_layout.py $D/bg_1.png assets/output/thumbs_giant_v16/runner_3.png $D/tmp1.jpg 820 680 flip $D/title_1.png 900
# 左下：種目（赤い帯）＋「自宅でできるエクササイズ！」（「エクササイズ」を黄色で強調、後ろに黒い板は付けない）
python3 -I $T/exercise_banner.py $D/tmp1.jpg $D/tmp2.jpg "ダッシュ・ジャンプ・スクワット・パンチ" "自宅でできるエクササイズ！" "エクササイズ"
# 右側：ストップウォッチ「◯分間」（数字は動画の長さ）
python3 -I $T/timer_badge.py $D/timer.png 8 520
python3 -I $T/place_badge.py $D/tmp2.jpg $D/timer.png $D/tmp3.jpg 1420 430 430 -8
# 黄黒のハザード縁取り
python3 -I $T/hazard_border.py $D/tmp3.jpg $D/thumb_1.jpg
```
- 集中線の中心（`SPEED_CX` / `SPEED_CY`）は、怪物の顔と走る人のあいだに置く。
- 種目名は、その動画で実際にやる種目から3〜4個選ぶ。
- 分数は動画の長さ（`DUR` を分に丸めた数）に合わせる。

### 5. 確認して納品
- 960幅に縮小して目で確認する。次の4点を見る。
  - ロゴと走る人が重ならないか
  - 怪物の顔と爪が隠れていないか
  - タイマーと文字が読めるか
  - 120px 幅ほどに縮めても、怪物・走る人・「エクササイズ」が分かるか
- 位置の調整（RX・RH・ロゴ幅・タイマーの位置）は何度やっても無料なので、2案並べて比べてよい。
- 決まったら `assets/output/<動画名>_thumb.jpg` にコピーする（1920×1080、2MB 未満）。
- `SendUserFile` で送り、作り方の記録を更新してコミット・プッシュする。
- YouTube 用のタイトル・説明文の「サムネイル」欄も更新する。

## 季節ネタ・お題に合わせた差別化（ユーザー指定）
- 毎回同じ配置（集中線・ハザード縁・左下の帯・ストップウォッチ）にしない。お題（年末年始など）に合わせて文言・飾り・配置を変える。
- 例：ひつじ v3（年末年始）は `scripts/thumbs/hitsuji_v3_newyear.py`：くっきりした集中線、札「今年の干支」、朱と金の額縁、赤い短冊「2027 元旦 未年」、
  紅白リボン「初日の出エクササイズ」、絵馬「正月太り解消！ 自宅でできるエクササイズ」、朱印「8分間」。記録は `prompts/hitsuji/thumb_v3.md`。
- 「エクササイズ動画だと一目で分かる」「動画の長さ」は形を変えても必ず入れる。
- 集中線はくっきり（白く細く鋭く）。ぼかした光の筋にしない（ユーザー指定）。
- 文字を詰めこみすぎない（ユーザー指定）。タイトルロゴ・「自宅でできるエクササイズ」・種目・長さの4つ程度に絞り、飾りの文言を足しすぎない。
  採用例：ひつじ v3 すっきり版 `scripts/thumbs/hitsuji_v3_clean.py`。
