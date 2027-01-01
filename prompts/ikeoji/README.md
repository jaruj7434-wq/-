# イケオジ・ファッション動画 制作記録

## 固定ID(現在のHiggsfieldアカウント)
- @イケおじ エレメント: `<<<ad37b36e-ea82-40b5-a6e1-897dd49bf638>>>`
- @イケおじ 正面リファレンス画像: `84491a10-b564-4733-9a43-561d83f33601`
- 引き継ぎ文にあった旧エレメント `fc3b3485-…` は使えない。

## 編集スクリプト
`scripts/` の `prep3.py` → `flat.py` → `render5.py` の順に使う。
`render5.py` は背景に出る細い枠線を消す修正を入れた版。
商品紹介中の上の進行バー(01/03)は出さない(ユーザー指定)。cfg に `"progress": true` を入れたときだけ出る。

## MAISON KITSUNÉ × Salomon(2026-12)
- 設定: `2026-12_kitsune_salomon_cfg.json`(`prep3.py` のしきい値は200)
- 静止画 job: `6b19613f-6912-43f7-a31d-56edcda2bbb5`(nano_banana_pro、2クレジット)
- 歩き動画 job: `5b703dca-c7f8-466a-9a57-b3b992fdaec0`(seedance_2_0、120クレジット)
- 商品画像 media: jk `9a03a712-1ddf-40c8-b7bc-1da1b168f096` / pt `73d8643f-20ea-424e-98c2-a74b4f5b4e49` / sh `524931a7-7482-41c4-835a-fa99b7b4ccf5`
- 完成動画 media: `8b373ab0-375a-47c4-8db0-d948b8015bb6`(13.1秒、音声は無音)
- 静止画プロンプトでは、参照画像の服が混ざらないよう「no denim jacket, no shirt collar, no tie」を明記した。

## SOMMESSO(2026-12)
- 設定: `2026-12_sommesso_cfg.json`(`prep3.py` のしきい値は200)
- 商品: コート items/168425573(チョコレートブラウン)/ タートル items/165979998(黒系)/ ブーツ items/126137460(ブラック)。店は https://sommesso.base.shop
- 静止画 job: `b9663e83-0c02-40ab-991c-86810b2685f5`(2クレジット)
- 修正済み静止画 media: `332d204c-968f-4d1e-952f-fea8c8eeca2f`。実物にない胸ポケットとフタ付きポケットを消し、丈を伸ばした(`scripts/fix_sommesso_still.py`)
- 歩き動画 job: `091710bb-aa50-4543-8016-38a1166f4ed8`(120クレジット)
- 商品画像 media: ct `38b43afd-adad-4d3f-8a18-46b3254c5900` / kn `68c4e635-887a-4504-802a-b71c60115ea2` / bt `21c5d3a9-96a5-46c0-a83b-89a418d14283`
- 完成動画 media: `aae853d8-695e-4702-a1f7-a43a766f3eb3`(13.1秒、音声は無音。上の進行バーなしの版)

## MODE SPACE(2026-12)
- 設定: `2026-12_modespace_cfg.json`(`prep3.py` のしきい値は200)。`flat.py` の後に `scripts/shadow.py` で足元の影の切れ目をぼかす
- 商品: ジャケット items/157498614(ブルー)/ パンツ items/133149878(ブラウン)/ ブーツ items/75009999(ブラック)。店は https://select.modespace.shop
- 静止画 job: `c198351a-de43-4170-85f8-338d21eda6a5`(2クレジット)
- 修正済み静止画 media: `e858ba1e-4fd5-4e16-9634-647ec5f86743`。裾の折り返しを消して幅を広げ、色を実物に寄せた(`scripts/fix_modespace_still.py`)
- 歩き動画 job: `6df3c644-1a9c-4481-984a-c2c5daee0f26`(120クレジット)
- 商品画像 media: jk `b6d46a8c-b10e-434e-b7e8-053d5f46469e` / pt `90254361-2dbc-4eeb-ab44-56c06f892fa8` / bt `d9a52462-27a8-4e65-903f-094c85c381f9`
- 完成動画 media: `f5b04eb9-e4f8-49af-8475-2ddd64677f5f`(13.1秒、音声は無音)

## 芸能人シリーズ 浜田雅功さん × BEAMS(2027-01)
- 設定: `2027-01_hamada_beams_cfg.json`(`prep3.py` のしきい値は200)。薄いグレーの服なので `flat.py` の代わりに `scripts/flat2.py`(人物の輪郭の外だけ背景を整える)を使い、その後に `shadow.py`
- 服: Champion for BEAMS「THE CLASSIC LOGO」アワードジャケット 黒 ¥41,800 / ロゴ スウェットパンツ グレー ¥15,950。靴はブランド不明なので商品パネルなし
- 出典: https://uptodate.tokyo/champion-x-beams-50th-anniversary-the-classic-logo-collection/ 。商品名と価格は https://www.fullress.com/beams-50th-logo-collection-champion/ の本文で確認(BEAMS公式は未確認)
- 広告の衣装なので「私服をチェック」ではなく「着こなしをチェック」とした。本人の写真は冒頭にそのまま載せただけで、AIの参照には顔を使っていない
- 価格の注記は cfg の `notetext` で変えられる
- 静止画 job: `7e299c34-170a-4890-9d7a-7e1090a9617b`(2クレジット、手直しなし)
- 歩き動画 job: `3a7461fb-05ed-4ef1-85d3-1ce46db424fc`(120クレジット)
- 服の見本 media: `1903ad54-ff78-44e8-9994-5455550a306a`
- 完成動画 media: `dee93b8e-449c-42ab-ae17-060c45a34fc7`(冒頭が本人の全身写真で、後ろの店員2人を `scripts/blur_staff.py` でぼかした版。13.1秒、音声は無音)
- 旧版 media: `e8d6a5a0-8eab-47c0-98ed-981667fb697c`(ぼかしなし)
- 旧版 media: `e3c6d741-04a4-4d54-946b-3cbbf95d67ef`(冒頭が本人の上半身写真)
- 旧版 media: `8bc18b4a-9f36-4ec3-ae8e-9b00a2cecc25`(冒頭が@イケおじ)
- 芸能人シリーズの冒頭は本人の、全身が見える写真を使う(ユーザー指定)。cfg は `"hookfull": false`、写真を `post.png` に置く

## 残りの2本(案は提示済み・未制作)
- LUMARQ https://lumarq.base.shop (バッグ専門): items/166366719
- UNION & FORGE https://ktclothing.base.ec : items/156000016, 131957554, 154681525
- BASEの店はcurlだと429になるが、Playwrightのブラウザなら開ける。
