# 素材クレジット・ライセンス記録

| 素材 | 用途 | 入手元 | ライセンス | 表記 |
|---|---|---|---|---|
| M PLUS Rounded 1c ExtraBold | テロップ・タイトル | Google Fonts(fonts.gstatic.com) | SIL Open Font License 1.1 | 不要(フォント本体は再配布しない・`assets/fonts/` は git 管理外) |
| 効果音・環境音 | 全編 | `src/stickman/sound.py` でコード合成(自作) | — | 不要 |
| 背景画像 | 全編 | Higgs Field で生成(生成ごとにユーザー許可) | Higgs Field の利用規約に従う | — |
| 読み上げエンジン Open JTalk(pyopenjtalk-plus) | 予備(Higgs 音声が無いセリフのみ) | PyPI | 修正BSDライセンス | 不要(推奨) |
| HTS Voice "Mei" | 予備の声(現在の第1話では未使用) | pyopenjtalk-plus 同梱 | **CC BY 3.0**(Copyright (c) 2009-2013 Nagoya Institute of Technology) | **必要**: 概要欄に下記を記載 |

## 動画の概要欄に入れるクレジット(必須)

```
音声: HTS Voice "Mei" (c) Nagoya Institute of Technology, licensed under CC BY 3.0
音声合成: Open JTalk / pyopenjtalk-plus
Motion capture data: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), funded by NSF EIA-0196217
```

## 第1話「白い声」の声(Higgs Field / ElevenLabs v4、2026-11-30 生成、245本・約55クレジット)

| 役 | Higgs Field プリセット音声 |
|---|---|
| ナレーション | Gideon |
| サエキ | Landon(2026-12-01 に Julian から変更:明るく元気な声に) |
| クロダ | Harrison(2026-12-01 に Barrett から変更:ハキハキした声に) |
| タカギ | Kevin |
| ヨシノ | Chloe(2026-12-01 に Nora から変更:ハキハキした声に) |
| アズサ | Hana |
| ミナト(録音) | Evan(録音風の加工はコードで追加) |

- 音声ファイルは `assets/source/voices_hf/`(git 管理外)。対応表は `manifest.json`。
- 第1話は全セリフが Higgs Field の音声なので、"Mei" のクレジット表記は不要(予備の読み上げを使った場合のみ必要)。
- Higgs Field / ElevenLabs の生成物の利用条件はサービスの規約に従う。

### 修正履歴
- 2026-12-01: 読み違い6本を再生成(7年前・崖・道・「あなたは部長と」、約1.4クレジット)。
- 2026-12-01: ミナト・窓側のアクセント修正で9本を漢字の台本で再生成(約2.1クレジット)。
- 2026-12-01: サエキの声を Landon に変更し43本を再生成(約10クレジット、聞き比べ約0.7クレジット)。
- 2026-12-01: 読み違い37本をひらがな読みで再生成(約8.5クレジット)。
- 2026-12-01: クロダ・ヨシノの声を変更し、2人の全セリフ80本をひらがな読みで再生成(約18クレジット、聞き比べ6本 約1.4クレジット)。

## 第2話「3人の10分間」の声(Higgs Field / ElevenLabs v4、2026-12-02 生成、144本・約33クレジット)

| 役 | Higgs Field プリセット音声 |
|---|---|
| ナレーション | Gideon(第1話と同じ) |
| ソウタ | Benji |
| レン | Ian |
| ミユ | Daisy |
| アカリ | Pixie |
| カナエ | Sloane |
| オオタ先生 | Marcus |

- 音声ファイルは `assets/source/voices_hf_ep2/`(git 管理外)。対応表は `manifest.json`(送った文は `tts`)。
- 読みの置き換え表は `prompts/sannin_no_juppun/yomi_words.tsv`。文の途中で字幕を分けたセリフは1文にまとめて生成している。
- 生成後、`tools/check_voices.py`(faster-whisper medium、MIT ライセンス。モデルは Hugging Face から取得)で文字に起こし、
  台本の読みと比べて確認した(平均一致度 0.966)。結果は `assets/source/voices_hf_ep2/check.json`。

## AivisSpeech(「命札」ゲーム1〜、2026-12-06 試作開始)
- エンジン: AivisSpeech Engine(LGPL v3。ソフト本体はクレジット表記不要・商用可)。ソースから導入し `127.0.0.1:10101` で起動。
  導入: `git clone https://github.com/Aivis-Project/aivisspeech-engine` → `uv sync --no-dev --no-group build` → `uv pip install setuptools`
  → `HF_HUB_DISABLE_XET=1 .venv/bin/python run.py --host 127.0.0.1 --port 10101`
- 声のモデル: AivisHub(api.aivis-project.com)から取得。すべて **ACML 1.0**(商用利用可・クレジット表記は任意。
  禁止事項: 話者本人/公式と誤解させる利用、実在の人物・団体への攻撃、詐欺など)。
  | 役 | モデル(AivisHub) | 制作者 |
  |---|---|---|
  | カイト | kokuren_voice | AivisHub 公開者 |
  | ゴトウ | 阿井田 茂(CV: 古山キリヲ) | 古山キリヲ |
  | ハルキ | 澤原 玄二郎 | AivisHub 公開者 |
  | レイカ | morioki | AivisHub 公開者 |
  | ジン | ろてじん(長老ボイス) | AivisHub 公開者 |
  | ユキ | コハク(©Oz Chat/Trippy) | AivisSpeech 既定モデル |
  | サワダ | fumifumi | AivisHub 公開者 |
  | マコ | まお(©Oz Chat/Trippy、CV: ねゆたろ。表記するなら「AivisSpeech: まお」) | AivisSpeech 既定モデル |
  | 声(運営) | 観測症 | AivisHub 公開者 |
- 概要欄の表記(任意だが推奨): 「音声: AivisSpeech(まお、コハク、阿井田 茂 ほか)」
- 2026-12-06: 聞き比べ用に Higgs Field「Text to Speech V2」(ElevenLabs エンジン)で感情タグ付き3本を生成
  (マコ=Pixie [crying] / ゴトウ=Barrett [angry] / カイト=Ian [whispers]、計0.45クレジット)。

## 3DCG 試作(2026-12-06)

| 素材・ツール | ライセンス | 備考 |
|---|---|---|
| Blender 4.5.17 LTS(download.blender.org) | GPL(本体) | 作ったレンダー画像・動画は自由に使える(Blender の GPL は出力物に及ばない)。クレジット不要 |
| MPFB2(MakeHuman for Blender、github.com/makehumancommunity/mpfb2) | コード GPL / 同梱素材 CC0 | 人体の土台メッシュ・ターゲット・リグ。`/home/user/tools/mpfb2` から拡張機能として導入 |
| makehuman_system_assets(files.makehumancommunity.org、`_cc0.zip`) | CC0 | 肌・目・眉・まつ毛・髪・服・靴。クレジット不要 |

- 導入手順: `src/mpfb` を zip にして `blender --command extension install-file -r user_default -e mpfb.zip`。
  素材は `~/.config/blender/4.5/extensions/.user/user_default/mpfb/data/<skins|hair|clothes…>` にシンボリックリンク。
- 服のうち `female_casualsuit01/02`・`male_casualsuit02/04` は MakeHuman のロゴ入りTシャツなので使わない。

## 3D アニメーションのモーションキャプチャ(2026-12-07)

| 素材 | ライセンス | 備考 |
|---|---|---|
| CMU Graphics Lab Motion Capture Database(mocap.cs.cmu.edu)。Hugging Face `codepawl/cmu-mocap-glb` の glb 版(標準的な人型骨格に移したもの、24fps)を使用 | CMU の利用条件(mocap.cs.cmu.edu/faqs.php): 無料で利用可。作品・製品に含めてよい。データそのものの再配布・再販は不可 | クレジットは任意だが、概要欄に「Motion capture data: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), funded by NSF EIA-0196217」と入れる。データは `/home/user/tools/cmu_glb/`(git に入れない) |

- 使っているクリップ: `src/three_d/anim3d.py` の IDLE / TALK / TALK_ANGRY / BY_EXPR / BY_POSE / LIE。
- リターゲットは `src/three_d/mocap3d.py`(焼き付け結果は `assets/output/three_d/mocap/*.npz` にキャッシュ)。

## フィギュア風3Dの顔写真(Higgs Field、2026-12-07)
- 正面の顔 8枚: Higgsfield Soul 2.0(約1クレジット)。口パク・まばたきの差分: Seedream 5.5(マコ3枚、約3クレジット)。
- プロンプトと job_id は `prompts/oseba_ichioku/faces.md`。画像は `assets/source/faces_hf/oseba/`(git 管理外)。
- 生成物の利用条件は Higgs Field の規約に従う。実在の人物を模したものではない(文章だけから作った架空の人物)。

## 公式 VOICEVOX(「命札」ゲーム1、2026-12-12〜 全キャラの声。ユーザー決定)
- エンジン: VOICEVOX ENGINE 0.26.2(linux-cpu-x64、GitHub の公式リリースから取得)。`/home/user/tools/voicevox_engine/run --host 127.0.0.1 --port 50021` で起動。
  作り方: `python3 -m src.episodes.oseba_ichioku.episode --anim --voicevox`(配役は `src/episodes/oseba_ichioku/cast.py` の `VOICEVOX`)。
- 各キャラの規約はエンジン同梱の利用規約(`/speaker_info`)で確認済み。どれも「VOICEVOX:キャラ名」のクレジットを書けば商用・非商用で使える。
  | 役 | 音声 | 規約で必要な表記 |
  |---|---|---|
  | カイト / カイト(心) | 玄野武宏(ノーマル・ツンギレ・悲しみ) | VOICEVOX:玄野武宏 |
  | ゴトウ | 青山龍星(ノーマル・熱血・かなしみ・囁き) | VOICEVOX:青山龍星 ※企業が関わる形で使う場合は事前に「ななはぴ」へ確認が必要 |
  | ハルキ | 白上虎太郎(ふつう・おこ・びくびく) | VOICEVOX:白上虎太郎 |
  | レイカ | 冥鳴ひまり | VOICEVOX:冥鳴ひまり |
  | ジン | 麒ヶ島宗麟 | VOICEVOX:麒ヶ島宗麟 |
  | ユキ | 雨晴はう | VOICEVOX:雨晴はう |
  | サワダ | 雀松朱司 | VOICEVOX:雀松朱司 |
  | マコ | 中部つるぎ(おどおど・絶望と敗北・ヒソヒソ) | VOICEVOX:中部つるぎ |
  | 声(運営) | 剣崎雌雄 | VOICEVOX:剣崎雌雄 |
- **概要欄に必ず書く表記**: 「VOICEVOX:玄野武宏、VOICEVOX:青山龍星、VOICEVOX:白上虎太郎、VOICEVOX:冥鳴ひまり、VOICEVOX:麒ヶ島宗麟、VOICEVOX:雨晴はう、VOICEVOX:雀松朱司、VOICEVOX:中部つるぎ、VOICEVOX:剣崎雌雄」
