# 逃走POV 深夜病棟:実写素材(Higgsfield / gpt_image_2_6, quality=low, 2026-11-29)

src/tousou/tex/ に縮小して配置。元画像は assets/source/tousou/(git 管理外)。

| ファイル | job_id | 比率 | 内容 |
|---|---|---|---|
| nurse.png | 8ed1b012-b968-4ca5-b18f-4d72a78d70a8 | 9:16 透過 | 白衣の看護師の全身(正面)。いつもこちらを向く板として3Dに立たせる |
| face.jpg | 8714d61e-f80d-4102-82a6-617146c0ae48 | 1:1 | 顔のアップ。つかまったとき・最後のどんでん返しで画面いっぱいに出す |
| wall.jpg | 497d3ed9-4115-40d2-917e-07d71d751ebf | 1:1 | 廊下の壁(腰壁つき) |
| floor.jpg | 7e311df9-8922-4f80-b479-ce8eb1098aa3 | 1:1 | 床タイル 2x2 |
| ceil.jpg | 69a1415b-614e-4b50-89c7-bcd769637291 | 1:1 | 天井板 2x2 |
| door.jpg | 65a0de62-7eb9-4b4e-bb32-47ae68f5457e | 9:16 | 病室のドア(304) |
| blood.png | 74fd91a6-a7be-4811-b499-b259927d3245 | 1:1 透過 | 血の手形・飛び散り |

## プロンプト(要旨)
- nurse: Full-body photograph of a terrifying ghostly Japanese nurse standing still facing the camera, tall and thin, long wet black hair, pale grey skin, hollow eyes, nurse cap, stained white dress with blood, transparent background
- face: Extreme close-up of a ghost woman's face, frontal, pale skin, hollow eyes, wet black hair, nurse cap, harsh light from above, black background
- wall / floor / ceil / door: flat orthographic texture photos of an abandoned Japanese hospital, evenly lit
- blood: dried blood splatter and bloody handprints, transparent background

## 走るコマ(nurse_run.png)
- 動画 job_id: 4700e003-6e6f-4813-9313-0f3f10131459(Seedance 2.5 / omni_reference / 720p / 5秒 / 音なし)
- 最初のコマ:nurse.png を緑の背景(#00B140)に置いた画像(assets/source/tousou/nurse_green.jpg)
- プロンプト要旨:固定カメラ、緑背景。看護師がその場でこちらに向かって全力で走る(ルームランナーのように位置は動かない)
- 24fps で書き出した 81〜111 コマ目(つなぎ目が目立たない2歩分のループ)を緑抜きし、6x6 に並べた(30コマ使用)
