# 「押せば、3億。」フィギュア風3Dの顔写真(Higgs Field)

体はコードで作るフィギュア風の3D(`src/figure3d/figure_anim.py`)、顔だけ Higgs Field の写真を板にして貼る(ユーザー決定 2026-12-07)。
画像は `assets/source/faces_hf/oseba/`(git 管理外)。板用の切り抜きは `python3 -m src.figure3d.faces` で作る。

## 1. 正面の顔(2026-12-07、Higgsfield Soul 2.0・1:1・1.5k、1枚 約0.12クレジット × 8)

共通の締め: 「Facing the camera straight on, head and shoulders centered, … expression, mouth closed, eyes open looking into the lens. Even soft front lighting, plain light grey background, sharp focus.」

| 役 | プロンプト(人物の部分) | job_id |
|---|---|---|
| カイト | Japanese man around 30, short dark brown hair, sharp narrow eyes, slightly prominent chin, olive green casual jacket over a dark shirt | 3e3230d1-9532-4baa-8848-bed98ebd239c |
| ゴトウ | big heavy-set Japanese man around 45, black buzz-cut hair, broad square face, thick downturned eyebrows, wide nose, slight double chin, blue work coverall | b2500b10-f7dd-49ba-a51d-edd6e691a825 |
| ハルキ | muscular Japanese man around 28, voluminous dark brown afro perm hair, square strong jaw, confident slight smile, black long-sleeve t-shirt | ae743481-2a1c-4cf9-a4e6-ce8d5d8e202a |
| レイカ | elegant Japanese woman around 40, long straight black hair, high cheekbones, wine-red pinstriped blouse | d6ba6975-64e9-44d0-8744-43de780f5173 |
| ジン | elderly Japanese man around 75, white hair under a grey fedora hat, long face with a hooked nose, black suit, white shirt, striped tie | 962a90c2-afc5-4811-88e4-ac7b76bee824 |
| ユキ | Japanese woman around 30, light brown hair in a ponytail, oval face, mustard yellow t-shirt | 7bf383ab-0e20-4696-ad1b-288e251f1444 |
| サワダ | thin Japanese man around 50, completely bald, gaunt hollow cheeks, dark circles under the eyes, worried eyebrows, light blue denim shirt | 2a57e26f-54f4-44c0-8885-c11149104849 |
| マコ | petite young Japanese woman around 22, black bob haircut with bangs, round face, slightly worried upturned eyebrows, pink t-shirt | 212e9327-cc5f-4c65-8077-2814e3181b1c |

## 2. 口パク・まばたき用の差分(Seedream 5.5・1:1・1k・透明背景、1枚 約1クレジット)

元の顔(上の job_id)を参照にして、口と目だけ変える。まずマコの3枚で試す(2026-12-07)。

- closed: 「Keep exactly the same woman, same face, hair, pink t-shirt, pose, framing and lighting. Mouth gently closed, neutral expression, eyes open. Remove the background completely (transparent). Remove any text.」
- open: 「… Only change the mouth: open as if in the middle of speaking the vowel 'a', teeth slightly visible. Eyes open. …」
- blink: 「… Only change the eyes: both eyes fully closed as in a natural blink. Mouth closed. …」
