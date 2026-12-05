# ref01 — 忍者バトルアニメOP風(91秒)の3D再現

参考動画の動き・カメラワーク・カット割りを、Three.js の簡易3Dで再現したもの。
キャラは箱と球を組み合わせたオリジナルの人形で、元作品のキャラデザイン・ロゴ・音楽は使っていない。
音は入れていない(無音)。

## パート分け(1本15秒以内)

| パート | 参考動画の区間 | 長さ | 内容 | シーンファイル |
|---|---|---|---|---|
| 01 | 0.0–6.3秒 | 6.3秒 | 冒頭9人の顔アップ(目を開く・振り向き・前髪の揺れ)、紫の顔で終わる | `scene/part01.js` |
| 02 | 7.0–17.3秒 | 10.3秒 | 屋根の上の主人公 → 青いカット連打 → 炎の文字 → タイトル(オリジナル文字) | `scene/part02.js` |
| 03 | 17.3–30.3秒 | 13.0秒 | 赤い月の雲海 → 光る巨木 → 顔カット → 炎の中を歩くシルエット → モノクロの顔 | `scene/part03.js` |
| 04 | 30.3–45.0秒 | 14.7秒 | 5人の横並び×2 → 手を額に当てる主人公 → セピアの回想 → 炎 | `scene/part04.js` |
| 05 | 45.0–58.4秒 | 13.4秒 | 岩場を走る(横移動の追いかけ)→ 変身 → 光線 → 赤い根 → 赤い丘の斬り合い | `scene/part05.js` |
| 06 | 58.4–71.5秒 | 13.1秒 | 高速の雷バトル → 白い爆発 → 巨人同士の殴り合い → 光球の中の斬り合い | `scene/part06.js` |
| 07 | 71.5–84.5秒 | 13.0秒 | 光球を構える → 8人の顔 → 手のひらの押し合い → 大軍の前の2人 → サムズアップ | `scene/part07.js` |
| 08 | 84.5–91.0秒 | 6.5秒 | 余韻のアップ連打 → 黒 | `scene/part08.js` |

## 書き出し

```bash
tools/render_all.sh          # 全パート(1パート約1〜1.5分)
```

```bash
tools/render_all.sh 05       # 1パートだけ描き直す
```

出力は `projects/ref01/render/`(git 管理外)。

- `partNN.mp4` — 再現動画(1280×720 / 30fps / 無音)
- `partNN_compare.mp4` — 左: 参考動画、右: 3D再現の比較動画
- `ref01_full.mp4` — 全パートをつないだ通し版(91秒)

## 調整のしかた

各シーンファイルの `shots` 配列が1カットずつのデータになっている。

- `start` / `end` — カットの時間(パート内の秒)
- `camera.pos` / `camera.look` — `[[秒, [x, y, z]], ...]` のキーフレーム。カメラ位置と注視点
- `camera.fov` / `camera.roll` / `camera.shake` — 画角・傾き(度)・揺れの強さ
- `grade` — 色(`sepia`, `mono`, `tint`, `bloom`, `flash` など)
- `flashIn` / `flashOut` / `fadeIn` / `fadeOut` / `dissolveIn` — 切り替え演出の秒数

特定の時刻だけ静止画で確認する例:

```bash
node tools/render3d/render.mjs projects/ref01/scene/part05.js projects/ref01/render/stills05 --stills 1.0,4.2
```

参考動画と並べて確認する例:

```bash
tools/compare_stills.sh assets/source/reference/ref01.mp4 45.0 projects/ref01/render/stills05 projects/ref01/render/cmp05.png
```
