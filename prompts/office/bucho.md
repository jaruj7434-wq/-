# 部長（追いかけてくる上司）の生成記録

架空の人物。実在の人物の写真は使っていない。

1. 参照画像：gpt_image_2_6（約2クレジット）
   - 怒った太めのサラリーマン、紺のスーツ・赤いネクタイ・メガネ、赤く光る目、頭から湯気、A ポーズ、白背景
   - 保存先：`assets/source/office/bucho_ref.png`（git 管理外）
2. 3D モデル：meshy_v7_image_to_3d（リギングあり・A ポーズ・30000 ポリゴン、約44クレジット）
   - 保存先：`scripts/office3d/assets/models/bucho.glb`（git 管理外）
   - ボーン名は工場長と同じ（Hips, Spine, Spine01, Spine02, neck, Head, Left/Right Arm, ForeArm, Hand, UpLeg, Leg, Foot）
   - 動きは `manager.js` の `poseManager` で手続き的に付ける（座る・走る・叩く・のぼる・懐中電灯で歩く・すべってころぶ）
