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

## 効果音(src/tousou/snd/、Higgsfield / mirelo_text_to_audio、2026-11-30)
| ファイル | job_id | 秒 | 内容 |
|---|---|---|---|
| scream.mp3 | d63a5dda-b326-49e7-a7b1-a5a641eba809 | 3 | 女の叫び声(つかまった時。冒頭は1.85秒〜を短く使う) |
| (shriek) | 4da080ca-abe0-4745-9ffd-6b8fa165a526 | 2 | 金切り声。ほぼ無音で使えなかったので未使用 |
| steps.mp3 | 1fdce75b-faa7-46b1-8bb7-98dfea950395 | 4 | 女が硬い床を走る足音(ループして距離で音量を変える) |
| breath.mp3 | 9ca0fa86-3e08-4b47-9b00-1ab1f1853028 | 6 | 走る人の息。1回分ずつ切り出して使う(BREATH_SEG) |
| breath2.mp3 | dab98b0a-10c7-46b9-a542-c61e6708cc47 | 6 | 限界の苦しい息。ゲージが減ると混ざる |
| impact.mp3 | 12be6386-1eb5-4553-bca7-21b612108944 | 2 | 驚かす衝撃音 |
| amb.mp3 | 6be65f90-8ccd-4e23-82eb-8c30e9f90faf | 8 | 夜の病院の環境音(ループ) |
| scream_big.mp3 | dfb4291b…(v0) / 25eaffdc…(v1) / 057745ef…(v2) | 2.6 | 失敗時の爆音の絶叫。v1 全体に v0 の頭 1.1 秒と v2 の山場(1.9〜3.0秒)を重ね、圧縮して音圧を上げた |
| alarm.mp3 | 3598372b-3330-46da-baa6-e4a1f4ec042a(4a9200d1… は不採用) | 3 | 冒頭の非常警報(大音量のサイレン) |

## 左ルートの最後の映像(vid/badend.mp4 / .webm)
- job_id: b47f282f-625d-4ea5-89f3-81d54b92b012(Seedance 2.5 / omni_reference / 720p / 5秒 / 音なし)
- 参照画像:nurse.png と face.jpg の生成ジョブ
- プロンプト要旨:エレベーター内の主観。赤い非常灯の中で天井を見上げると、点検口から看護師が逆さまに飛び出し、腕を垂らして見つめたあと、口を開けてカメラに襲いかかる
- 最初の1.2秒(ゆっくり見上げる部分)を切り、3.83秒にして使用。1.48秒で落ちてくる、3.15秒で襲いかかる(CUT)
| doom.mp3 | 17e1fe9c-4694-4452-a949-feb19980298d | 5 | 冒頭の予兆:だんだん迫るサイレンと重低音(1.6秒かけてフェードイン) |
| bigalarm.mp3 | f752734b-40fc-42fb-b770-ea89f1591217 | 3.1 | DANGER の瞬間の巨大な警報(空襲警報+地鳴り+重低音)。非常警報 alarm.mp3 と重ねる |
