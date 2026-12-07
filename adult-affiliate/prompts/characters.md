# 看板キャラクター設定

> すべて架空の成人キャラクター。実在人物に似せない。未成年に見える表現は禁止。

## キャラ01: ギャル(仮名未定)

- 年齢設定: 20代半ば(成人であることが明確な顔立ち)
- 見た目: 日本人ギャル、ミルクティー系ブロンドのロングウェーブ、軽く日焼けした肌、
  まつ毛しっかりのギャルメイク、艶リップ、ゴールドのネックレス、デコネイル、グラマー体型
- 雰囲気: 自信のある笑顔・ウインク、グラビア誌風

### 生成記録

| 日付 | 用途 | モデル | 比率 | Job ID | 消費 | メモ |
|---|---|---|---|---|---|---|
| 2026-12-07 | Xアイコン | gpt_image_2_6 (auto) | 1:1 | 787df7d6-2258-42eb-adfe-30ab7927978a | 0.75クレジット | 白ビキニ+デニムジャケット、夕方のビーチ。無制限枠は使えず(未トライアル) |

### プロンプト(v1)

```
Photorealistic close-up portrait for a social media profile icon. A stunningly beautiful fictional Japanese gyaru woman, clearly an adult in her mid-20s, glamorous mature face, long wavy milk-tea blonde hair, bold gyaru makeup with long lashes and glossy lips, light tan skin, confident playful smile and wink toward the camera. Curvy voluptuous figure, wearing a white string bikini top with a cropped denim jacket off the shoulders, cleavage visible, gold necklaces and decorated nails, gravure magazine style. Bright summer beach background softly blurred, warm golden-hour lighting, sharp focus on face, high-end fashion photography, tasteful and non-explicit.
```
| 2026-12-07 | Week01 Day2 部屋着ニット | gpt_image_2_6 | 3:4 | fdcdc2ed-4578-463b-a8e6-4db973bb7942 | 0.75 | 参照: アイコン画像。顔の一貫性OK |
| 2026-12-07 | Week01 Day3 ミニワンピ+ファー | gpt_image_2_6 | 3:4 | 2f5f073d-32d4-4e51-8ca0-8796edeb3d63 | — | **NSFW判定で失敗** |
| 2026-12-07 | Week01 Day4 ジム | gpt_image_2_6 | 3:4 | da8928db-94d1-4a9c-95da-a1321ab63e49 | 0.75 | 実在ブランドのロゴ入り → 使用前にロゴ消し or 再生成 |
| 2026-12-07 | Week01 Day5 キャミワンピ ホテル | gpt_image_2_6 | 3:4 | 40c1b43f-8446-440c-bb73-cae039e546a2 | 0.75 | 東京タワーの夜景 |
| 2026-12-07 | Week01 Day6 カフェ ブラウス | gpt_image_2_6 | 3:4 | 4efa849e-596c-4f87-bf09-9628e46e0ae9 | — | **NSFW判定で失敗** |
| 2026-12-07 | Week01 Day7 サンタドレス | gpt_image_2_6 | 3:4 | a480e8a7-ecf5-45c7-96de-e3bc2963f438 | 0.75 | |

| 2026-12-07 | Week01 v2 Day2 眠そう | gpt_image_2_6 | 3:4 | 0a12fc42-2b3b-4d9a-815c-db7a3fb2ffbb | 0.75 | 表情差分版 |
| 2026-12-07 | Week01 v2 Day3 照れ笑い(膝丈ニット) | gpt_image_2_6 | 3:4 | 7c7bb214-f42c-4ddc-befa-f4714d9a09e8 | 0.75 | 控えめ衣装でNSFW回避成功 |
| 2026-12-07 | Week01 v2 Day4 ドヤ顔(ロゴなし) | gpt_image_2_6 | 3:4 | acf0c4b8-2931-437d-85a4-71ce402c509a | 0.75 | ロゴ消えた |
| 2026-12-07 | Week01 v2 Day5 流し目 | gpt_image_2_6 | 3:4 | 952d5c05-c1b2-43e1-9339-c8cc36fde97d | 0.75 | |
| 2026-12-07 | Week01 v2 Day6 満面の笑み(オフショル) | gpt_image_2_6 | 3:4 | 7e608c80-a3c2-4a76-8bef-bb24331d3304 | 0.75 | NSFW回避成功 |
| 2026-12-07 | Week01 v2 Day7 驚き喜び | gpt_image_2_6 | 3:4 | ad423593-2353-4935-8b2f-b35666210114 | 0.75 | |

### 学び
- 参照画像(job_id を `image_references` に渡す)で顔の一貫性は十分取れた。
- 「mini dress」「low-neck」「mini skirt」など露出を足す語が重なると NSFW 判定されやすい。
  参照画像自体の露出が多いことも影響している可能性 → 顔アップの参照画像を別に作ると安定しそう。
- 実在ブランドのロゴが入ることがある → プロンプトに `no logos, no brand names` を入れる。
- 参照画像の表情(ウインク)まで真似される → `same face identity ... but a different facial expression` + 具体的な表情 + `NOT winking` で解決。
- 表情は日ごとに変える(眠そう/照れ/ドヤ/流し目/満面の笑み/驚き)。
