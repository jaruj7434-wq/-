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

## 残りの3本(案は提示済み・未制作)
- MODE SPACE https://select.modespace.shop : items/157498614, 133149878, 75009999
- LUMARQ https://lumarq.base.shop (バッグ専門): items/166366719
- UNION & FORGE https://ktclothing.base.ec : items/156000016, 131957554, 154681525
- BASEの店はcurlだと429になるが、Playwrightのブラウザなら開ける。
