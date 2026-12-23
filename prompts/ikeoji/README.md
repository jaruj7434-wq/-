# イケオジ・ファッション動画 制作記録

## 固定ID(現在のHiggsfieldアカウント)
- @イケおじ エレメント: `<<<ad37b36e-ea82-40b5-a6e1-897dd49bf638>>>`
- @イケおじ 正面リファレンス画像: `84491a10-b564-4733-9a43-561d83f33601`
- 引き継ぎ文にあった旧エレメント `fc3b3485-…` は使えない。

## 編集スクリプト
`scripts/` の `prep3.py` → `flat.py` → `render5.py` の順に使う。
`render5.py` は背景に出る細い枠線を消す修正を入れた版。

## MAISON KITSUNÉ × Salomon(2026-12)
- 設定: `2026-12_kitsune_salomon_cfg.json`(`prep3.py` のしきい値は200)
- 静止画 job: `6b19613f-6912-43f7-a31d-56edcda2bbb5`(nano_banana_pro、2クレジット)
- 歩き動画 job: `5b703dca-c7f8-466a-9a57-b3b992fdaec0`(seedance_2_0、120クレジット)
- 商品画像 media: jk `9a03a712-1ddf-40c8-b7bc-1da1b168f096` / pt `73d8643f-20ea-424e-98c2-a74b4f5b4e49` / sh `524931a7-7482-41c4-835a-fa99b7b4ccf5`
- 完成動画 media: `8b373ab0-375a-47c4-8db0-d948b8015bb6`(13.1秒、音声は無音)
- 静止画プロンプトでは、参照画像の服が混ざらないよう「no denim jacket, no shirt collar, no tie」を明記した。
