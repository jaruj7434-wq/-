# コンビニ逃走 v6：バケモノになった店員

## 参考画像（gpt_image_2_6, high, 2k, 2:3）
- 元画像：人間の店員の参考画像（Higgsfield media `ca133eb3-…`）を image_references に指定して編集
- 1回目（血・腐敗などの語を含む）は安全フィルタで止まったため、表現を弱めた下記で生成（job `6d822577-…`）

```
Edit this full-body character reference for a horror game: keep the same red convenience store uniform vest, white long-sleeved shirt, blank white name tag, black slacks, black shoes, the same symmetric A-pose, framing, plain pure white background and soft even studio lighting. Turn the character into an original fictional creature: ashen grey-green skin with dark vein patterns on the face and neck, completely black eyes with small glowing red pupils, an unnaturally wide grin stretching across the face full of long sharp pointed teeth, gaunt cheekbones, messy thin black hair, long bony fingers with dark claws. Facing the camera. Creature-effects makeup look, sharp detail, entire body visible from head to shoes, no props, no text.
```

## 3D（骨入り）
- meshy_v7_image_to_3d：should_texture, enable_pbr, target_polycount 30000, enable_rigging, pose_mode a-pose（job `99d81de9-…`）
- 骨の名前は人間の店員（clerk.glb）と同じなので、同じ動かし方がそのまま使える
- 保存先：assets/models/clerk_monster.glb（git 管理外）
