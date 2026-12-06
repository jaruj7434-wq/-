# B01 一本生成プラン(クレジット節約版)

参考動画 part01(6.3秒)を Seedance 2.5 の video_edit モードで「実写化+キャラ差し替え」する。
動き・カメラ・タイミングは参考動画のまま使う。費用は参考動画の長さで決まる。

- model: seedance_2_5 / mode: video_edit / 720p / generate_audio: false
- video_references: d818f07a-cf61-4715-ba00-240cfd178e01(part01)
- 見積り: 48 クレジット(比較: omni_reference 7秒 = 49、カットごとに8本作る場合 = 約224)

## image_references(この順番で渡す。プロンプトでは @Image1〜9 と書く)
1. S1 c1 目を開いた版 28100407-159c-4672-8820-a5d28272e4c9
2. S2 c2 8d7d1ae2-58ea-442e-bdd2-1b4eb0d47273
3. S3 c9 aa97ffe8-5502-4588-b75d-dddc7bb44b69
4. S4 c6 b5fd4f35-8fac-4d88-81e7-b6aebcbc67a3
5. S5 c7 見つめる顔 d295bf3f-f603-47be-af93-b9db69522129
6. S6 c5 目を開いた版 2f51e8b8-992c-4f0a-86e8-1496b48b917f
7. S7 c3 28fe7d5d-1e58-4b45-990a-1fa889a0938e
8. S8 c4 a6f50691-737c-4069-96e9-14915c5be472
9. S9 c8 27b31bac-b38f-43cb-b68b-9af07732a20c

## プロンプト(案)
Transform the reference video into a photorealistic live-action cinematic anime-opening montage. Keep EXACTLY the same cut timing, camera moves, framing, head motion, eye blinks/eye-opening timing, light streaks, dissolves, white flash, glass-shatter transition and fades as the reference video. Replace each cartoon face with the real-looking character from the matching reference image, extreme close-ups on the eyes:
0.0-0.47s black. 0.47-1.17s @Image1 (eyes closed, then snap open into a fierce glare, slow push-in, fire behind).
1.2-1.48s @Image2 (red eyes, diagonal white light streaks).
1.5-1.78s @Image3 (head tilted, only one red eye, green light streak).
1.83-2.15s @Image4 (fox eyes glaring sideways, dark red background).
2.17-2.43s @Image5 (eyes open from almost closed to a cold stare, white streaks).
2.47-2.77s @Image6 (eyes closed then open, star glint in the eye, then white flash).
2.83-3.43s @Image7 (golden bokeh, camera pulls back, image cracks and shatters).
3.47-4.97s @Image8 (still cold stare, glass shards flying outward).
5.0-6.27s @Image9 (half-lidded sinister smirk, head tilting, slow push-in, fade to black).
Realistic skin pores, cinematic lighting, anamorphic lens, film grain. No text.

## リスク
- 9人を1本で切り替えるため、顔が混ざる・一部の参照が無視される可能性がある
- 0.3秒前後の短いカットは、AIが差し替えきれずアニメ調が残る可能性がある
- 失敗した場合は、うまくいかなかったカットだけを個別に作り直す

## 生成記録
- 2026-12-05 480p 下書き(draft)/ video_edit / 音声なし / 通常クレジット 23(ユーザー承認済み)
  - job_id: 2b2b3569-1115-40e3-9e07-f2f91a6506ad
  - S5 の参照は c7 見つめる顔(d295bf3f...)、S7 は作り直し版(28fe7d5d...)
  - 結果: **ip_detected「Rejected due to copyright restrictions.」**(著作権制限で拒否)。残高は 4359.91 のまま(クレジットは消費されていない)
- 2026-12-06 再試行(ユーザーがサポートに問い合わせ、誤判定の可能性ありとの回答を受けて、同一内容で1回のみ)
  - job_id: a0782820-3e95-40aa-8d9d-f938c8f84a8e
  - 結果: 再び ip_detected「Rejected due to copyright restrictions.」。23 クレジットは一度引かれたあと返金済み(transactions で確認)
  - 方針: 同一内容での再送信はこれで終了。次はオリジナルキャラ、またはユーザー自身が権利を持つキャラで進める
