# B01(0:00–7.37) 目元アップ・モンタージュ ショット表

ローカル ffmpeg で 0.2 秒刻みに確認。1カットが 0.2〜2.3 秒と短いため、
各カットは「実写風の静止画(開始フレーム)→ 4秒の動画 → 必要な長さにトリミング」で作る。

| カット | 時間 | 長さ | 元の内容 | カメラ | 差し替え案 |
|---|---|---|---|---|---|
| 0 | 0.00–0.47 | 0.47s | 黒画面 | ― | 黒のまま |
| C1 | 0.47–1.20 | 0.73s | 金髪・ヒゲ痕・オレンジの目。背景は炎 | ゆっくりドリーイン | c1 |
| C2 | 1.20–1.70 | 0.50s | 白髪・赤い目・口元を覆う緑のマスク。白い光の筋が横切る | 固定、光の筋が走る | c9 |
| C3 | 1.70–2.20 | 0.50s | ヒゲ痕・赤い目。背景は炎 | わずかに寄る | c6(狐の目) |
| FL | 2.20–2.40 | 0.20s | 白フラッシュ | ― | ffmpeg で作る |
| C4 | 2.40–2.60 | 0.20s | オレンジの顔・黒い目。光の筋 | 固定 | c3 |
| C5 | 2.60–3.40 | 0.80s | 黄色の背景に紋章風の図形(ズームアウト) | ズームアウト | 紋章を実写風に作る/元の映像を使う(要相談) |
| SH | 3.40–3.60 | 0.20s | ガラスが割れるトランジション | ― | ffmpeg か元の映像 |
| C6 | 3.60–5.00 | 1.40s | 白髪・赤い目。暗い背景 | ゆっくりドリーイン | c4 |
| XF | 5.00–5.10 | 0.10s | クロスフェード | ― | ffmpeg |
| C7 | 5.10–7.37 | 2.27s | 紫の顔・赤い目・不敵な笑み → 引いて黒の長髪が見える | 寄り → 6.3秒からドリーアウト | c8 |

## 共通プロンプト要素
photorealistic live-action film still, anamorphic 16:9, extreme close-up on the eyes,
skin pores and fine detail, cinematic rim light, shallow depth of field, film grain,
dramatic high-contrast lighting, embers and heat haze

## 開始フレーム用プロンプト(gpt_image_2_6 / 16:9 / 2k / medium、参照 = 各キャラシート)
- C1: Extreme close-up of the eyes of the character in the reference (spiky blond hair, whisker-like dark marks on cheeks, glowing orange eyes, golden flame aura), live-action photoreal, intense determined glare, roaring orange fire behind, sparks, warm backlight.
- C2: Extreme close-up of the eyes of the character in the reference (silver-white spiky hair, dark navy face mask covering nose and mouth), both eyes glowing red, live-action photoreal, cold teal-blue light on skin, a sharp white light streak slashing diagonally across the frame, dark background.
- C3: Extreme close-up of the eyes of the giant golden fox in the reference, glowing red slit pupils, burning fur with black markings, raging fire background, live-action creature VFX realism.
- C4: Extreme close-up of the eyes of the character in the reference (blond spiky hair, flame aura), face lit deep orange, dark irises, a white light streak across the frame, live-action photoreal.
- C6: Extreme close-up of the eyes of the character in the reference (white spiky hair, red markings on face), red eyes, stern cold glare, near-black background, soft top light, live-action photoreal.
- C7: Close-up of the face of the character in the reference (long wild black hair, red armor), sinister wide grin, glowing red eyes, eerie purple-tinted lighting, dark forest background, live-action photoreal.

## 動画化(seedance_2_5 / omni_reference / start_image = 上の静止画 / 4秒 / 720p / 音声なし)
各カットのカメラ指示(上表)を英語で付け、出来上がった4秒から必要な秒数だけ切り出す。

## 費用見積り(2026-12-04 時点。無制限枠は利用不可)
- 静止画 1枚 ≒ 1.75 クレジット × 6 = 約 10.5
- 動画 4秒 = 28 クレジット × 6 = 168
- 合計 約 180 クレジット(残高 1417)
- 代替案: B01 全体を 8 秒 1 本で生成 = 56 クレジット(安いが、6人を正しく切り替えられる保証はない)

## 確定割り当て(2026-12-05 ユーザー承認)と静止画ジョブ
gpt_image_2_6 / quality medium / 2k / 16:9 / 通常クレジット(ユーザー承認済み)

| # | 時間 | キャラ | 静止画 job_id | 仕上げ |
|---|---|---|---|---|
| 1 | 0.47–1.20 | c1 | 28100407-159c-4672-8820-a5d28272e4c9 | 動画化 |
| 2 | 1.20–1.50 | c2 | 8d7d1ae2-58ea-442e-bdd2-1b4eb0d47273 | ffmpeg ズーム + 光の筋 |
| 3 | 1.50–1.70 | c9 | db6d6646-f4b5-49ee-a060-c87761b90903 | ffmpeg ズーム + 光の筋 |
| 4 | 1.70–2.20 | c6 | b5fd4f35-8fac-4d88-81e7-b6aebcbc67a3 | 動画化 |
| 5 | 2.40–2.66 | c5 | 2f51e8b8-992c-4f0a-86e8-1496b48b917f | ffmpeg ズーム + 光の筋 |
| 6 | 2.66–3.40 | c3(羽織の背中「四代目火影」) | ead45e96-ca45-4405-a579-57a5755a4bf9 | 動画化(寄り → 引き) |
| 7 | 3.60–5.00 | c4 | a6f50691-737c-4069-96e9-14915c5be472 | 動画化 |
| 8 | 5.10–6.20 | c7 | 46fa7224-7992-4c4d-8031-8d5c5dd29c83 | 動画化 |
| 9 | 6.20–7.30 | c8 | 89124644-6288-4c88-b767-a8981235b61a | 動画化(ドリーアウト) |

※ プロンプト本文は generate_image_batch 呼び出し時のもの(上の「開始フレーム用プロンプト」を9枠向けに書き直した版)
