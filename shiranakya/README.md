# 知らなきゃ危ない ― コードだけで作る注意喚起ショート
three.js の3D映像、Pythonで合成した効果音・BGM、無料の音声合成だけで動画を書き出す。Higgs Field のクレジットは使わない。

- `account.md` アカウント設計・動画の型・題材リスト
- `engine/` 共通部品(`stage.js` テロップ・計器 / `photo.js` 実写風の描画 / `water.js` 水とガラス / `sdf.js` 立体作り / `car.js` 車 / `human.js` 人 / `render.mjs` 書き出し / `voice.py` 音声 / `sound.py` 音)
- `epNN_*/` 1話ごとの `script.json`(台本)・`scene.js`(3D場面)・`cues.py`(音の時間割)

## 準備(初回のみ)
```bash
cd shiranakya/engine && npm i && pip install -r requirements.txt && pip install --no-deps misaki && bash get_voice.sh
```
Playwright の Chromium と ffmpeg も必要。

## 書き出し
```bash
bash engine/make.sh ep01_suibotsu
```
`assets/output/shiranakya/<ep>/final.mp4` にできる(git管理外)。1話の書き出しは4コアCPUで約40分。台本を変えると、声の長さに合わせて映像の時間割も自動でずれる。

1場面だけ確認: `node engine/render.mjs <ep> <出力dir> --at 3,10 --scale .5`

## 次の話の作り方
1. 出典を2つ以上集めて `script.json` を書く
2. `scene.js` で世界・乗り物・カメラの動きを、台本の行ID(`at.hook` など)に合わせて組む
3. `cues.py` で音を置き、静止画を確認してから書き出す

ライセンス: 音声モデル Kokoro-82M は Apache-2.0、Noto Sans JP は OFL、three.js は MIT。
