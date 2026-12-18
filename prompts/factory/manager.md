# ブチギレ工場長（工場 v2 の追手）

v1 の「暴走ロボ」はつまらないという意見を受けて、v2 では追手を **ブチギレた工場長** に変えた。
ストーリー：主人公が「お疲れ様でーす」と定時で帰ろうとすると、後ろから「……もう帰るの？」→「残業してけーーー！！」と工場長がブチギレて追ってくる。

## 参照画像（Higgsfield generate_image、2 credits）
- 全身・正面・Aポーズ、無地の背景。架空の人物（実在の人物ではない）。
- 中年の工場長：作業着（グレーの上着）、黄色いヘルメット、腕章、安全靴。顔を真っ赤にして怒鳴っている表情。
- 保存先：`assets/source/factory_v2/manager_ref.png`（git 管理外）

## 3D モデル（Higgsfield generate_3d、44 credits）
- `meshy_v7_image_to_3d`、`enable_rigging: true`、Aポーズ。
- 骨の名前はコンビニ店員モデルと同じ（Hips / Spine / Spine01 / Spine02 / neck / Head / Left・Right Arm / ForeArm / Hand / UpLeg / Leg / Foot）。
- 保存先：`assets/models/manager.glb`（git 管理外）。動かし方は `scripts/factory3d/manager.js`。
