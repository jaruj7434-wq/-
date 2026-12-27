# 大掃除から逃げろ：お母さんの3Dモデル

架空の人物（実在の人ではない）。三角巾・エプロン・ゴム手袋の、怒ったお母さん。

| 手順 | Higgsfield のジョブ | 費用 |
|---|---|---|
| 参照画像（正面・全身） | 124bdb64-8bb2-495b-97db-60ba1f019cbb | 1.25 クレジット |
| 3D 化（meshy、骨なし） | 5b42f1ae-fe4d-4451-8634-db475ee2e7ea | 38 クレジット |
| 骨入れ（`generate_3d`、`use_case: "rigging"`） | 92dbee07-1bf5-47ea-8677-e8b70ca9fd0e | 5 クレジット |

- 骨入れの結果を `scripts/cleanup3d/assets/models/mama.glb` に保存（git 管理外）。
  ボーン名は部長モデルと同じ（Hips, Spine, Head, LeftArm …）ので `manager.js` の動きをそのまま使える。
- meshy の `should_rig` は効かない。骨を入れるときは `generate_3d` に `{ model: "auto", use_case: "rigging", model_url, height_meters }` を渡す。
- はたきは 3D で手に持たせている（`manager.js` の RightHand に棒と羽をつける）。
