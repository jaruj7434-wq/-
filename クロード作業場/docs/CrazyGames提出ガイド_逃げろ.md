# 「逃げろ」CrazyGames 提出ガイド

## できているもの
| ファイル | 用途 |
|---|---|
| `dist/crazygames/nigero.zip` | ゲーム本体(提出用 zip。22ファイル・約5.4MB) |
| `dist/crazygames/covers/cover_landscape_1920x1080.jpg` | カバー画像(横長 16:9) |
| `dist/crazygames/covers/cover_portrait_800x1200.jpg` | カバー画像(縦長 2:3) |
| `dist/crazygames/covers/cover_square_800x800.jpg` | カバー画像(正方形) |
| `dist/crazygames/covers/preview_1920x1080.mp4` | プレビュー動画(17秒・1080p) |

作り直すとき:`python3 tools/build_crazygames.py <three.js の build フォルダ>`

## CrazyGames 版で変えていること(src/tousou/index.html の PLATFORM = 'crazygames')
- CrazyGames SDK v3 を読み込み、遊び始め/止まった合図(gameplayStart / gameplayStop)と読み込み完了を送る
- CrazyGames の「音を消す」設定に従う
- 英語対応(ブラウザ/CrazyGames の言語が日本語なら日本語、それ以外は英語)
- 外部リンク(X シェア・コピー)を隠す(他サイトへの誘導は禁止のため)
- 血の跡を少し薄くする(対象年齢 PEGI 12 に合わせるため)
- three.js を同じフォルダに同梱(相対パスだけで動く)
- 小さい文字を少し大きく(横長の小さな枠で表示されても読めるように)

## 広告について
- 最初は「ベーシック公開」で、**広告は出ません(収益なし)**。遊ばれ方の数字が良いと「フル公開」に選ばれ、広告収益の分配が始まる
- 「フル公開」に選ばれたら、`src/tousou/index.html` の `const ADS_ENABLED = false;` を `true` にして作り直す
  - ゲームオーバー画面に「▶ 広告を見て、ここから再開」(1プレイ1回まで)が出る
  - つかまった/クリアした区切りで途中広告を頼む(間隔は CrazyGames が自動で調整)
- テスト:`?ads` を URL に付けると、ローカルで再開ボタンの動きを確認できる

## 提出の手順
1. https://developer.crazygames.com で開発者登録(無料)
2. 「Account → Billing」で受け取り情報(住所・税の情報)を入力。支払いは Tipalti 経由、€100 以上たまると翌月に支払い。銀行振込や PayPal(国による)
3. 「新しいゲーム」を作り、`nigero.zip` をアップロード
4. 向き(Orientation):**縦向き(Portrait)**、モバイル対応:あり
5. カバー画像3枚とプレビュー動画をアップロード
6. 説明文と操作方法を入力(下の文をそのまま使えます)
7. プレビュー(QA ツール)で動作確認 → 提出

## 説明文(英語)
**Title:** NIGERO: Midnight Ward

**Description:**
Something is coming down the hospital corridor. A pale nurse is chasing you through a dark, abandoned ward, and one mistake is all it takes. Tap as fast as you can to keep your distance, swipe at the exact moment to jump, duck, dodge and turn corners, hold your breath inside a locker while she walks past, and choose your way at the junction. Only one path leads out. A short first-person horror escape inspired by the "Escape POV" video series.

**Controls:**
- Tap / Space: run (tap faster to run faster)
- Swipe up / ↑: jump
- Swipe down / ↓: duck
- Swipe left, right / ← →: dodge and turn
- Press and hold / hold Space: hold your breath, let go on gold
- Draw circles / hold C: turn the wheel

## 説明文(日本語メモ)
深夜の病院の廊下を、白い看護師が追ってくる。一度でもミスしたら終わり。連打で距離をとり、合図の瞬間に指を動かして跳ぶ・しゃがむ・よける・曲がる。ロッカーで息を止め、分かれ道で道を選べ。出口へ続く道は、ひとつだけ。

## 提出前に確認すること
- **素材の商用利用**:Higgsfield で作った画像・音・映像を、広告収益のあるゲームに使ってよいか、ご利用プランの規約で確認する
- 対象年齢:CrazyGames は 13歳以上・PEGI 12 相当。ホラーの驚かしは可、リアルな流血は控えめに
