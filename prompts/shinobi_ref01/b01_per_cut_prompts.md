# B01 カット別プロンプト(ユーザーが Higgs Field サイトで自分で実行する用)

共通設定: 画像から動画(start frame / end frame 指定)/ 16:9 / 4秒(最短)/ 音声なし
生成した4秒のうち「使う範囲」だけを切り出し、ffmpeg で B01 の尺に並べる。

| カット | 最初のフレーム | 最後のフレーム | 使う範囲 → B01での位置 |
|---|---|---|---|
| S1 | 53442ced(c1 目を閉じた版) | 28100407(c1 目を開いた版) | 0.0–0.7秒 → 0.47–1.17 |
| S2 | 8d7d1ae2(c2) | なし | 0.0–0.3秒 → 1.20–1.48 |
| S3 | aa97ffe8(c9) | なし | 0.0–0.3秒 → 1.50–1.78 |
| S4 | b5fd4f35(c6) | なし | 0.0–0.35秒 → 1.83–2.15 |
| S5 | 7870c3c0(c7 ほぼ閉じた目) | d295bf3f(c7 見つめる顔) | 0.0–0.3秒 → 2.17–2.43 |
| S6 | cc391c4e(c5 目を閉じた版) | 2f51e8b8(c5 目を開いた版) | 0.0–0.3秒 → 2.47–2.77 |
| S7 | 28fe7d5d(c3) | なし | 0.0–0.6秒 → 2.83–3.43 |
| S8 | a6f50691(c4) | なし | 0.0–1.5秒 → 3.47–4.97 |
| S9 | 27b31bac(c8) | なし | 0.0–1.3秒 → 5.00–6.27 |

※ 最後のフレームを指定すると、4秒かけてそこに到達する。0.3秒で目を開けたい S1/S5/S6 は、
  最後のフレームを使わず、プロンプトで「冒頭ですぐ開く」と指示するほうが短いカットに合う場合がある。

## S1(c1)
Photorealistic live-action extreme close-up on the eyes. The man starts with his eyes closed, then at 0.3 seconds snaps his eyes open into a fierce, intense glare and furrows his brows. Slow steady push-in toward the eyes. Roaring fire flickers behind him, embers drift, heat haze. Cinematic, anamorphic lens, film grain. No text.

## S2(c2)
Photorealistic live-action extreme close-up on red eyes, staring coldly and perfectly still. Two sharp white light streaks sweep quickly diagonally from lower left to upper right across the eyes, making them glint. Locked-off camera. Cold blue light, film grain. No text.

## S3(c9)
Photorealistic live-action extreme close-up. Head tilted about 10 degrees, the single red eye glints with an orange highlight and glances slightly. The frame drifts slowly to the right. A thin green light streak slides horizontally across the lower part of the frame. Cold green light, film grain. No text.

## S4(c6)
Photorealistic live-action extreme close-up on the giant fox's glowing red eyes, glaring sideways with menace. Burning golden fur flickers like living flame. The frame drifts slowly to the left. Dark red background, embers. Hyper-real creature VFX, film grain. No text.

## S5(c7)
Photorealistic live-action extreme close-up. The man's eyes are almost closed, then at 0.1 seconds open quickly to a cold half-lidded stare with glowing red eyes. Several thin white light streaks flow horizontally across the frame. Locked-off camera, cold blue-grey light, film grain. No text.

## S6(c5)
Photorealistic live-action extreme close-up. The man's eyes are closed, then at 0.1 seconds open sharply; a flash of light runs across his pupils and a small star-shaped glint sparkles in his right eye. A diagonal white light streak crosses the frame. Orange firelight, locked-off camera, film grain. No text.

## S7(c3)
Photorealistic live-action extreme close-up on calm, resolute blue eyes. The camera pulls back steadily, revealing more of the face. Golden flame aura shimmers, soft golden bokeh orbs float in the background. Warm backlight, film grain. No text.

## S8(c4)
Photorealistic live-action extreme close-up. The man stares straight into the camera, completely still, no blinking, cold glowing red eyes. Small shards of broken glass fly outward from the center toward the frame edges and slowly thin out. Locked-off camera, near-black background, film grain. No text.

## S9(c8)
Photorealistic live-action close-up. The man looks down at the camera with half-lidded glowing red eyes and a cold sinister smirk, slowly tilting his head clockwise. Slow steady push-in. Long wild black hair sways slightly. Violet light on his face, dark background, film grain. No text.
