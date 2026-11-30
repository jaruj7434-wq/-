# src/ — 棒人間アニメ描画エンジン

すべて無料ツール(Python 3 + Pillow + numpy + ffmpeg)で動く。

| ファイル | 役割 |
|---|---|
| `stickman/character.py` | 棒人間のデザイン・ポーズ・描画(口パク・表情・向き) |
| `stickman/props.py` | 小物・伏線オブジェクト(足跡・スマホ・テーブル・雪など) |
| `stickman/backgrounds.py` | 背景の読み込み(`assets/source/backgrounds/<ID>.png`、無ければコードの仮背景)と色調補正 |
| `stickman/text.py` | テロップ(白文字+黒縁+影、話者の名前タグ)、タイトル、時刻表示 |
| `stickman/sound.py` | 環境音・効果音のコード合成(風・室内・衝撃音・かすかな声・皿の割れる音など) |
| `stickman/render.py` | カット単位のレンダリング(カメラ・手ぶれ・フェード・並列書き出し・結合) |
| `episodes/shiroi_koe/` | 第1話「白い声」のキャスト・カット定義 |

## 使い方(リポジトリのルートで)

```bash
python3 -m src.episodes.shiroi_koe.pilot --preview  # 各カットの静止画だけ(数秒)
python3 -m src.episodes.shiroi_koe.pilot            # 動画を書き出し(4コアで約2分/77秒分)
```

出力は `assets/output/shiroi_koe/pilot/`(git 管理外)。

## 背景の差し替え

Higgs Field で生成した背景を `assets/source/backgrounds/<背景ID>.png` に置くと、自動的に仮背景と置き換わる。
背景ID は `prompts/shiroi_koe/backgrounds.md` を参照。

## 読み上げ音声

`stickman/voice.py`(pyopenjtalk-plus、`pip install pyopenjtalk-plus`)。キャラごとの声色は `VOICES`、感情は `Line(..., emotion="shout")` で指定。
合成結果は `assets/output/voice_cache/` にキャッシュされる。
