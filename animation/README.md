# 指リズム 3D アニメーション(コード生成)

視聴者が指を上下に動かすリズムに合わせて、映像(カメラ)が上下に動く縦型ショート動画を
**コードだけで** 作るためのプロジェクトです。キャラクター・背景・BGM・効果音のすべてを
プログラムで生成するので、外部素材やクレジットを使いません。

- 3D 描画: [three.js](https://threejs.org/)(トゥーン調・ローポリのオリジナル動物モデル)
- 書き出し: Playwright のヘッドレス Chromium で1フレームずつ描画 → ffmpeg で mp4 化
- 音: `scripts/audio.py`(numpy)で BGM と効果音を合成。映像と同じイベント時刻を使うので音ズレしない

## 使い方

```bash
cd animation
npm install             # three.js を入れる(Playwright はプリインストール版を使用)
npm run stills  -- --ep ep02_tower   # 確認用の静止画 → out/<ep>/still_*.png
npm run preview -- --ep ep02_tower   # 540x960 のプレビュー → out/<ep>/<ep>_preview.mp4(30秒弱)
npm run render  -- --ep ep02_tower   # 本番 1080x1920 / 30fps → out/<ep>/<ep>.mp4(1分強)
node scripts/render.mjs --ep ep02_tower --bpm 100   # テンポを変えて書き出し
```

`--ep` を省略すると `ep02_tower` になります。`out/` は git 管理対象外です。

## エピソード一覧

| ep | 内容 | 台本 |
|---|---|---|
| `ep01_animal_beat` | りんご・風船・トランポリンの3シーン(上で何か起きて下で着地) | `prompts/finger_rhythm/ep01_animal_beat.md` |
| `ep02_tower` | どうぶつタワー。上下しながら宇宙まで積み上げ、STOP!・FASTER! を経て月へ | `prompts/finger_rhythm/ep02_tower.md` |

## 新しいエピソードの作り方

1. `src/episodes/epXX_name.js` を作る(`ep02_tower.js` をひな形にするのが早い)
2. `src/core.js` の `setup()` で描画の準備、`cameraAt(steps, t)` でカメラの段取り、
   `pawDemo()` で冒頭の手の見本、`publish()` で書き出し用の関数を登録する
3. 音は `events`(効果音の時刻)と `music`(区間ごとの曲の雰囲気: intro / normal / stop / fast)を渡せば
   `scripts/audio.py` が自動で合成する
4. `npm run stills -- --ep epXX_name` で確認 → preview → render

## EP01 の構成(BPM 120 の場合 = 1拍 0.5秒、全48拍 = 24秒)

| 拍 | 秒 | 内容 |
|---|---|---|
| 0〜7 | 0〜4 | **見本**: 「MOVE YOUR FINGER TO THE BEAT!」+ ねこの手が拍ごとに上下。左に ▲▼ の目印。6〜7拍目で「READY?」 |
| 8〜19 | 4〜10 | **シーン1 りんごの木**: 上=木のりんご / 下=ねことかご。上を見るたびにりんごが1個落ち、下に戻るとかごに入る(🍎 0/6 → 6/6) |
| 20〜31 | 10〜16 | **シーン2 風船どうぶつ**: 上=風船にぶら下がるひよこ・ぶた・うさぎ・いぬ / 下=草原。上で風船が割れ、下で着地 |
| 32〜43 | 16〜22 | **シーン3 パンダのトランポリン**: 上=頂点のパンダが星をキャッチ / 下=トランポリンに着地して仲間が跳ねる |
| 44〜47 | 22〜24 | **エンディング**: 「PERFECT!」+ 紙吹雪 |

- 偶数拍 = 上、奇数拍 = 下。冒頭の見本からエンディングまで、同じテンポでずっと交互に動く。
- カメラは拍の 0.06 秒前に動き始め、0.14 秒で移動を終える(キレのある動き)。

## ファイル

- `src/models.js` — 動物(ねこ・うさぎ・パンダ・ひよこ・ぶた・いぬ)、木、風船、トランポリン、月、UFO などのモデル
- `src/core.js` — エピソード共通のしくみ(描画準備、イージング、カメラの段取り、手の見本)
- `src/main.js` — `?ep=` で指定されたエピソードを読み込む
- `src/episodes/*.js` — 各エピソードの中身。`window.renderAt(t)` で任意の時刻を描画
- `src/index.html` — キャンバスと文字(DOM)のレイヤー
- `scripts/render.mjs` — 静止画/動画の書き出し(4並列)
- `scripts/audio.py` — BGM・効果音の合成

## 調整のポイント

- テンポ: `--bpm`(拍の長さが変わるだけで、構成は自動で追従する)
- 構成(拍数): 各エピソードファイル冒頭の定数
- カメラの上と下の位置: 各シーンの `poses.up` / `poses.down`
