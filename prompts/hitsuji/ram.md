# 巨大ひつじから逃げろ：親分ひつじの3Dモデル

オリジナルのキャラクター（既存の作品のキャラではない）。2本足で走る、大きな怒ったひつじ。
もこもこの白い毛、金茶色の巻き角、灰色の顔に光る目、首に紅白のしめ縄。

| 手順 | Higgsfield のジョブ | 費用 |
|---|---|---|
| 参照画像（正面・全身、seedream） | 05ece9c9-1d70-41ae-bb13-5880b2edc07d | 約1.25 クレジット |
| 3D 化（meshy v7、骨なし） | 4e3704e2-3af1-4bf6-9ec7-f72791585a92 | 38 クレジット |
| 骨入れ（`generate_3d`、`use_case: "rigging"`、height 2.2m） | d6ff55e6-04e0-48d4-96a4-9cc7c426d628 | 約5 クレジット |

- 骨入れの結果を `scripts/hitsuji3d/assets/models/ram.glb` に保存（git 管理外）。ボーン名はお母さん・部長と同じ。
- 群れの小さなひつじ・風車は 3D Jutsu の無料素材（`Sheep`、`Bld Windmill 01`）を `get_glb` で取得し、
  `sheep.glb`・`windmill.glb` として保存。

## 参照画像のプロンプト
Full-body character reference of an original giant angry ram creature that stands and runs on two legs like a person.
Fluffy cream-white wool body, big curled golden-brown horns, dark grey face with angry glowing amber eyes and furrowed brow,
open mouth showing flat teeth, strong arms ending in dark hooves, thick legs with dark hooves, a small red-and-white
New Year shimenawa rope with paper streamers tied around its neck. Front view, symmetrical A-pose with arms slightly away
from the body, standing straight, whole body visible from horns to hooves, plain pure white background, soft even studio
lighting, stylized realistic 3D game character render, high detail wool texture. No text, no logo, no watermark.
