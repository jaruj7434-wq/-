# 人体シリーズ ビジュアルスタイルガイド

参考動画(`docs/research/2026-12-human-body-reference-analysis.md`)の映像感を再現するためのルールとプロンプトの型。
すべてのカットで、ここにある「共通スタイル文」をプロンプトに必ず入れる。

## 目指す映像感(ひとことで)

> **実写と見分けがつかない人体のマクロ撮影**から、そのまま**高級な医療 3D アニメーション**の体内へ入っていく。
> 背景は**完成動画ではラベンダー(#C6B8FB)の単色**(ユーザー指定の決まりごと。2026-12-13 に白から変更)。生成は純白で行い、編集で白い背景だけをこの色に置き換える(recolor_bg.py)。グロくなく、清潔で、触れそうなほどリアル。

## 2 種類のカットと、それぞれの「リアル」

### A. 外側カット(実写パート) — 冒頭と最後

| 要素 | ルール |
|---|---|
| 被写体 | 体の一部だけを映す(あご・鼻・指先・口の中・膝など)。顔全体・目元は基本映さない |
| 質感 | 毛穴・産毛・細かいシワ・皮脂のツヤ・唾液の反射まで見える**マクロレンズ撮影**。肌補正・美肌加工はしない |
| カメラ | 100mm マクロ、浅い被写界深度、横顔またはパーツの真横・斜め |
| 背景 | **真っ白(#FFFFFF)の単色**スタジオ背景。グラデーション・色かぶりなし(2026-12-10 ユーザー指定で参考動画のターコイズから変更) |
| 光 | やわらかい大きな光源(ソフトボックス)、強い影なし、肌に自然なハイライト |
| 小道具 | 毛抜き・歯科用鉗子などはステンレスのクロームでリアルに |

### B. 内側カット(体内パート) — 中盤の解説

| 要素 | ルール |
|---|---|
| 質感 | 医療用 3D アニメーション(Pixar ではなく、メディカルイラストレーター品質)。湿り気・半透明感・サブサーフェススキャタリングのあるリアルな組織 |
| 色 | 皮膚層=ピンク〜ベージュ、動脈=赤、静脈=青、脂肪=黄色の粒、骨=アイボリー、軟骨=半透明の白青、白血球=白いトゲトゲの球 |
| 見せ方 | 皮膚・組織の**断面図**(ケーキを切ったような断面)、またはカメラが毛穴・傷口の中へ入る**トンネル視点** |
| 背景 | 断面図のカットも上部に**真っ白な背景**が見える(外側カットとつながる) |
| カメラ | ゆっくりしたドリー/プッシュイン、浅い被写界深度、マクロ感 |
| 禁止 | 血だまり・切開・傷口の生々しさ・グロテスクな表現 |

## つなぎ方(ワンカット風)

- 外側カット → 内側カット: 「肌のアップ → 毛穴(傷口)の中へカメラが突っ込む」で連続させる
- 前のカットの**最後のフレーム**を、次のカットの**最初のフレーム(start_image)**に指定して生成する
- 最後は冒頭と同じ構図の外側カットに戻る(ループ再生できる)

## 共通スタイル文(プロンプトに必ず含める)

### 外側カット用(英語のほうが精度が高いので英語で書く)

```
Ultra-photorealistic macro photograph, extreme close-up of [体のパーツ], real human skin with visible pores,
fine vellus hair, subtle skin texture and natural oil sheen, no retouching, 100mm macro lens,
shallow depth of field, soft diffused studio lighting, seamless pure white studio background (#FFFFFF), no color cast,
clean medical-education aesthetic, 8K detail, vertical 9:16 composition
```

### 内側カット用

```
High-end photorealistic 3D medical animation, cross-section of human [部位] showing [構造],
layered skin tissue in soft pink and beige, red arteries and blue veins, yellow fat cells,
wet glossy organic textures with subsurface scattering, soft studio lighting, shallow depth of field,
clean educational style, not gory, seamless pure white background (#FFFFFF) visible above the skin surface,
vertical 9:16 composition
```

### ネガティブ(避けたいもの、プロンプト末尾に「Avoid: ...」として入れる)

```
Avoid: cartoon, flat illustration, anime, plastic skin, beauty retouching, blood splatter, gore,
open wounds, surgical incisions, text, watermark, full face, eyes
```

## 使用モデルの方針(2026-12 時点)

| 用途 | モデル | 理由 |
|---|---|---|
| 外側カットのキー画像 | `gpt_image_2_6`(quality high / 2k) | フォトリアルな肌のマクロに強い |
| 内側カットのキー画像 | `gpt_image_2_6`(quality high / 2k) | 2026-12-10 の同一プロンプト比較で、解剖の正確さ・リアルさとも Nano Banana Pro より上 |
| 動画化 | `seedance_2_5`(デフォルト) | start_image / end_image 指定でカットをつなげられる |
| 高画質の代替 | `cinematic_studio_3_0` / `minimax_h3` | start/end フレーム指定可 |

- 他人の参考動画のフレームをそのまま参照画像としてアップロードはしない(権利の問題)。スタイルはプロンプトで再現する。
- 無制限枠(`use_unlim`)は現在利用不可。生成は通常クレジットを消費するため、必ず事前に許可とコスト確認を行う。

## テスト結果ログ

| 日付 | 内容 | モデル | 結果 |
|---|---|---|---|
| 2026-12-10 | 外側: あご横顔+毛抜き(job 38aaad84) | gpt_image_2_6 / high / 2k | ◎ 毛穴・産毛・唇のシワまで実写レベル。ターコイズ背景も一致。毛抜きが毛をしっかり掴めていない点のみ要調整 |
| 2026-12-10 | 内側: 毛包の皮膚断面(job 6154d7ab) | nano_banana_pro / 2k | ◎ 参考動画とほぼ同じ質感(赤青の血管・黄色い脂肪・皮脂腺)。毛の根元と毛球のつながりがやや不自然 |

→ 上記の共通スタイル文で参考動画の映像感は再現できる。
| 2026-12-10 | 同一プロンプト比較: 毛包断面(解剖リサーチ反映) GPT(job 9dfb2546) | gpt_image_2_6 / high / 2k | ◎ 斜めの毛包・毛球〜毛幹の連続・毛乳頭と下からの毛細血管・皮脂腺と立毛筋が鈍角側に正しく配置。質感もリアル。毛球がやや縦長なのが軽微な点 |
| 2026-12-10 | 同一プロンプト比較: 毛包断面 Nano Banana Pro(job c590639c) | nano_banana_pro / 2k | △ 毛と毛球はつながった。ただし皮脂腺・立毛筋が毛の傾きに対して逆側(鋭角側)、立毛筋の付着が低すぎる。質感もイラスト寄り |

→ 内側カットも `gpt_image_2_6` を第一候補にする。
