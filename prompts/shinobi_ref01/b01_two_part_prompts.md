# B01 を2本に分けて作るプロンプト(ユーザーがサイトで実行する用)

## 分け方
| | 範囲(part01基準) | 長さ | 中身 | 参照動画(切り出し済み・ローカル) |
|---|---|---|---|---|
| 前半 A | 0.00–1.80 | 1.8秒 | S1 c1 → S2 c2 → S3 c9 | assets/source/part01_A_S1-S3.mp4 |
| 後半 B | 1.80–6.30 | 4.5秒 | S4 c6 → S5 c7 → S6 c5 → S7 c3 → S8 c4 → S9 c8 | assets/source/part01_B_S4-S9.mp4 |

※ 前半Aは1.8秒しかなく、Genjutsu(4〜30秒必要)は使えない。
   Seedance 2.5 の omni_reference で4秒を作り、冒頭1.31秒だけ使う(0.47秒の黒は編集で付ける)。
※ 後半Bは4.5秒なので Genjutsu(キャラ差し替え)が使える。

## 前半 A(Seedance 2.5 / omni_reference / 4秒 / 16:9 / 音声なし)
- start_image: 53442ced(c1 目を閉じた版)
- image_references: 1 = 28100407(c1), 2 = 8d7d1ae2(c2), 3 = aa97ffe8(c9)
- (任意)video_references: part01_A_S1-S3.mp4

Photorealistic live-action anime-opening montage of three fast cuts, extreme close-ups on the eyes, cut timing exactly as follows:
0.0-0.7s: the man from reference image 1, eyes closed, then at 0.35s snaps his eyes open into a fierce glare and furrows his brows. Slow push-in, roaring fire behind, embers.
0.7-1.0s: quick dissolve to the man from reference image 2, red eyes perfectly still and cold, two sharp white light streaks sweep diagonally from lower left to upper right across his eyes. Cold blue light.
1.0-4.0s: quick dissolve to the man from reference image 3, head tilted about 10 degrees, only one eye glowing red with an orange glint, a thin green light streak slides horizontally across the lower frame, the frame drifts slowly to the right. Cold green light.
Cinematic lighting, anamorphic lens, film grain. No text.

## 後半 B(Genjutsu キャラ差し替え / 480p で約14クレジット)
- Source video: part01_B_S4-S9.mp4(4.5秒)
- reference images(この順): 1 = b5fd4f35(c6), 2 = d295bf3f(c7), 3 = 2f51e8b8(c5), 4 = 28fe7d5d(c3), 5 = a6f50691(c4), 6 = 27b31bac(c8)

Replace each cartoon face in the source video with the real-looking character from the matching reference image, turning the clip into a photorealistic live-action cinematic montage. Keep exactly the same cut timing, camera moves, framing, head motion, eye-opening timing, light streaks, white flash, glass-shatter transition and fade as the source video. Extreme close-ups on the eyes.
0.0-0.35s: reference image 1. Giant fox eyes glaring sideways, dark red background.
0.37-0.63s: reference image 2. Eyes open from almost closed to a cold stare, white light streaks.
0.67-0.97s: reference image 3. Eyes closed then open, star glint in the eye, then white flash.
1.03-1.63s: reference image 4. Golden bokeh, camera pulls back, the image cracks and shatters.
1.67-3.17s: reference image 5. Still, cold stare, glass shards flying outward.
3.2-4.5s: reference image 6. Half-lidded sinister smirk, head slowly tilting, slow push-in, fade to black.
Realistic skin pores, cinematic lighting, anamorphic lens, film grain. No text.

## 組み立て(こちらで ffmpeg、無料)
黒 0.47秒 + A の 0.00–1.31(S3は1.03–1.31 の0.28秒分)+ ディゾルブ + B 全体 → 6.3秒
