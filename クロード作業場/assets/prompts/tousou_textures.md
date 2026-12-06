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

# 第二夜「大岩」(src/stage2/、2026-12-02)
参考:ユーザーの動画「逃走POV_完成_v4.mp4」(霧の杉並木の参道を大岩が転がってくる → 分かれ道 → 左は吊り橋が崩落 / 右は竹林から山門へ、ボタンで門を閉める)

## 写真(src/stage2/tex/、元画像は assets/source/stage2/)
| ファイル | job_id | 内容 |
|---|---|---|
| bark.jpg | 6fd060f3-da40-4783-8a1c-5ae8c5b0fc8a | 杉の樹皮(縦長のタイル) |
| dirt.jpg | 1f767597-4d5e-4baa-889d-7d08659e7809 | 参道の土 |
| moss.jpg | c3ab270e-2df0-476b-9d72-b067580f5193 | 苔むした地面 |
| bamboo.jpg | e043d419-66a4-41eb-a6d5-cf809b6e7da3 | 竹の表面 |
| red.jpg | 9d7005a7-ce8a-4a7d-b099-2abd15268fcf | 鳥居の朱塗り |
| gate.jpg | 67607777-7004-43b4-9299-799573b7a412 | 山門の両開きの木の扉(左右に分けて使う) |
| stone.jpg | 4fc4d89b-e86f-4075-8b27-9b2029abe454 | 境内の石畳 |
| rock.jpg | 52cb4631-2f80-4fc2-99a1-265af634f168 | 大岩・崖の岩肌 |
| plank.jpg | 45bce6ca-8e72-4551-b5ed-1bad3869be53 | 吊り橋の板と縄 |
| back.jpg | 6cc9e645-b0cb-4eed-867a-5367d90bacf3 | 霧の杉林の遠景 |

## 効果音(src/stage2/snd/、音量をそろえて保存)
| ファイル | job_id | 内容 |
|---|---|---|
| rumble.mp3 | f18f8d17-c673-4ecb-80ea-6d9b1a247836 | 大岩が転がる地鳴り(1.6秒以降を4.44秒のループに) |
| forest.mp3 | 4caf0f3e-c1fd-4cdc-86ec-aa86d65084f8 | 霧の森の環境音(ループ) |
| creak.mp3 | 93804860-c54b-4b4f-b52d-939b424e6c60 | 吊り橋・門がきしむ音 |
| snap.mp3 | 4f904c5e-fdc9-4466-94b9-bc84c4584116 | 吊り橋の縄が切れる音 |
| slam.mp3 | 6661e2d6-af82-45f4-851e-3929791b0136 | 門が閉まる音 |
| crash.mp3 | 00fe725e-93d5-44f2-b10e-a67a7d80af0a | 大岩が激突する音 |
- doom / bigalarm / alarm / impact / breath / breath2 は第一夜の音をそのまま使う

---

# 第三夜「深夜コンビニ」(src/stage3/)

## 画像(元画像は assets/source/stage3/、ゲーム用に縮小して src/stage3/tex/)
| ファイル | job_id | 内容 |
|---|---|---|
| clerk.png | 819257ae-e973-43ce-94d5-97e8c5cb25e8 | 笑う店員(全身・立ち姿、切り抜き) |
| face.jpg | 3a0338c0-a9c9-4ba9-a9d7-9758cecc91a4 | 店員の顔のアップ(驚かし用) |
| floor.jpg | d2838902-6aca-406c-86e7-8fc68dac9bbb | 店内の床タイル |
| ceil.jpg | f141b084-2989-4ae2-a08c-612903cafbbc | 店内の天井 |
| shelf.jpg | c4270c1f-7041-47e1-a9d4-67bc07e50adb | 商品棚 |
| fridge.jpg | 101882bc-aafc-4fa2-a0a5-1a92c9020b50 | 冷蔵ケース |
| front.jpg | a9ab8ff7-6161-4893-9ce5-31e6319ffe07 | 店の外観(実在チェーンに似ないよう赤・白・金に色変換) |
| asphalt.jpg | 3407bd3f-a250-4ec1-b687-56fcc6cda06f | 夜道のアスファルト |
| house.jpg | 0cc47160-db73-4e6f-bb32-feff0568b38c | 住宅の壁 |
| block.jpg | 5765c554-dea1-4560-bd7a-f88c04dc2abf | ブロック塀 |
| garbage.png | 586692fe-43ff-44cc-805c-2c7ea71a3a2c | ゴミ袋の山(透過) |
| backroom.jpg | 3d41c916-6eed-4b73-acad-e41e7cf2d2a0 | バックヤードの棚 |
| tdoor.jpg | b0c510fa-02ca-47e4-a182-8dac541142dd | トイレの扉 |
| bike.png | c2f71dc3-80d2-4a8b-b2cb-83e0f5dc59be | 乗り捨てられた自転車(透過) |

## 動画
| ファイル | job_id | 内容 |
|---|---|---|
| clerk_run.png | d350ac73-bdaf-4e7c-be0f-0abf6865eae5 | 店員が不気味に走る動画(グリーンバック)→ 30コマを抜き出し、緑を抜いて 6x6 のスプライトに |

## 効果音(src/stage3/snd/)
| ファイル | job_id | 内容 |
|---|---|---|
| chime.mp3 | 69d8147f-88d9-4c0f-964a-b53c051153bb | 入店チャイム |
| steps.mp3 | cb3fe82c-cc32-4947-9fc7-5a9b5d23a432 | 追ってくる足音(ループ) |
| pedal.mp3 | b0e460ed-2145-48fc-8b13-999d7075208a | 自転車をこぐ音(ループ) |
| cat.mp3 | f32693e5-e86a-4e6a-9cad-73422966bb55 | 猫の叫び声 |
| knock.mp3 | 60e8d04c-a151-4203-a6fa-9365f55eede8 | トイレの扉のノック |
| lock.mp3 | aa83bcfd-70e5-4f49-9a6c-102ecb341b02 | 鍵をかける音 |
| laugh.mp3 | b3b64515-caaa-4f45-a4da-5b644d72f4a1 | 店員の笑い声 |
| street.mp3 | 43814875-4028-4c97-9233-9b0b5ce830cf | 深夜の住宅街(ループ) |
| vent.mp3 | 41484068-eb89-4185-bc19-c71204d5ad36 | 通気口の金網が外れる音 |
| store.mp3 | 819a5fb0-4265-46a6-8fa1-220525d1bec3 | 店内の蛍光灯のうなり(ループ) |
- doom / bigalarm / alarm / impact / breath / breath2 は第一夜の音をそのまま使う

# 第四夜「雪山」(src/stage4/)
逃走POV第5話(雪崩と雪男)をもとにした。スキーで滑って逃げる。

## 画像(src/stage4/tex/)
| ファイル | job_id | 内容 |
|---|---|---|
| yeti.png | 0d615c3c-73a2-432b-a8dd-aae75f825b93 | 雪男の全身(透過) |
| face.jpg | d9fa6442-d14a-4c21-a62a-040278b459d0 | 雪男の顔(つかまったときの画面) |
| yeti_leap.png | ab13c916-8b89-4add-b7a8-5bd6261f68d9 | 飛びかかる雪男(透過) |
| bear.png | c49f7aa2-2ac9-424d-a479-8c34774741c0 | 突進してくる熊(透過) |
| snow.jpg | 7156cd8f-eb88-4690-8755-30dfd37edb29 | 雪面 |
| mountains.jpg | b0c7e5ca-79b3-4aa1-899b-8ac0a24bfc39 | 遠くの山々(空) |
| tree.png | 33c7823b-c5d2-40e5-8a69-513116710165 | 雪をかぶった針葉樹(透過) |
| rock.jpg | 57888b6e-c54b-4a2a-849b-ddc88745f50b | 岩肌 |
| avalanche.png | cd599927-60fd-4f70-a421-423a3e8ca188 | 雪崩の雲(透過) |
| log.jpg | 8fc96f4d-87de-44be-9666-77ced245ad68 | 雪の積もった丸太 |
| crate.jpg | 1ac0690b-3e45-4a4b-8511-ef923242842c | 木箱 |
| lift.png | ef322850-9bc2-40b8-9d02-286bc3db56ab | リフトの鉄塔(透過) |
| tunwall.jpg | 31e006e8-6438-439b-a71c-672397227702 | トンネルの壁(灯りつき) |
| tunceil.jpg | 1d09a73e-e84d-4352-a6c2-630d793b35ed | トンネルの天井 |

## 動画
| ファイル | job_id | 内容 |
|---|---|---|
| yeti_run.png | f152fab5-b192-48e6-ac85-28ad0c0de395 | 雪男が走る動画(グリーンバック、seedance)→ 52コマの1周期から30コマを抜き出し、緑とランニングマシンを抜いて 6x5 のスプライトに |

## 効果音(src/stage4/snd/)
| ファイル | job_id | 内容 |
|---|---|---|
| wind.mp3 | 7ddb1b15-a763-4c1a-8db4-1e34f413fb78 | 吹雪(ループ) |
| ski.mp3 | d73ddd22-189e-47a4-b854-a5b0563cd219 | スキーで滑る音(ループ) |
| avalanche.mp3 | ec2d9455-2850-44cc-9ea3-fce655d30796 | 雪崩の地鳴り(ループ) |
| roar.mp3 | 4433d453-6c07-4209-ab72-70a415de0cf4 | 雪男のうなり声 |
| bear.mp3 | f56c15d6-2a21-4688-beac-3e5c6d6bcb42 | 熊のうなり声 |
| leap.mp3 | 2da6265d-b3a1-4589-9e11-4c299909c12b | 飛びかかる風切り音 |
| land.mp3 | 16310cb1-bcab-4750-b94d-b08f998ba7a1 | 着地の音 |
| bury.mp3 | 867edf88-12d2-46f3-a89f-7d5362371289 | 入口が雪で埋まる音 |
| lift.mp3 | e3071527-33a4-41f6-9c3a-84f7d818e005 | リフトのきしみ |
- doom / bigalarm / alarm / impact / breath / breath2 は第一夜の音をそのまま使う

# サイトのステージカード画像(nigero-site/img/)
4枚とも「追ってくる化け物のアップ」でそろえた(540x720)。
| ファイル | 元 | 内容 |
|---|---|---|
| stage1.jpg | src/tousou/tex/face.jpg | 看護師の顔(ゲーム内の素材を切り抜き) |
| stage2.jpg | 7193a8c6-85c3-4a32-990c-af86da5c3193(gpt_image_2_6) | 霧の杉並木で目の前に迫る大岩 |
| stage3.jpg | src/stage3/tex/face.jpg 系 | 店員の顔 |
| stage4.jpg | src/stage4/tex/face.jpg | 雪男の顔 |

## 第五夜「深夜モール」(ドパガキ)素材(2026-12-06)
参照: 逃走POV 第4話のコマ(ref_body / ref_face, media 1b3b3d11…, 6f76c6fd…)。gpt_image_2_6、各0.75クレジット、合計9。
- dopa 5bb2dceb-c1d4-4b4d-a74e-e4c61477d420 / face d162fc10-dd3c-472b-bd3c-889ed419582a / leap 7e09b4c4-3678-4e70-96ab-63cf5781e599
- floor 24ae28f2-9be8-432f-90cf-e1158f11fd81 / shutter 040d98ab-96c3-48db-a2b5-b4004c113653 / ceil 9696b0de-d7fa-43f1-8e8a-fea219f03803
- screenwall 4823c462-a4cb-4638-9df7-385523d95902 / console 2b619462-e76e-4a5d-9ab6-9840ba003080 / toys d0e8211a-ab0e-47fe-bfe2-a4c73af002db
- outlet 89888796-1669-4802-ac2d-322ced62eafd / denki 72bb9119-a540-4f67-a7d1-d929427033bf / fuku a256091c-5568-499e-842e-2dd9d344d628
- 走る動き(seedance_2_5, 720p, 5秒, 35クレジット) 3540d80f-6c5a-42cf-bf0a-d27be6dbb2cd(開始画像 dopa_green 7d08d012…)
- 効果音(mirelo, 各1): giggle 476b95fb / glitch 0cb502a9 / powerdown 52eea5bd / suck ab6007f8 / mall c9dc5517
