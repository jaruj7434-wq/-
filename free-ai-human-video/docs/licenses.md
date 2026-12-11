# 使用素材のライセンス記録

| 素材 | 使っている場所 | ライセンス | 入手先 | メモ |
|---|---|---|---|---|
| Yuji Boku(筆文字フォント) | `scripts/ball_laser/`「失敗したら・・・」 | SIL Open Font License 1.1(商用利用可・クレジット不要) | https://github.com/google/fonts/tree/main/ofl/yujiboku | `assets/fonts/` に置き、`~/.fonts/` にコピーして `fc-cache -f` で使う(フォント本体は git 管理外) |
| Piper TTS 音声 Norman(en_US-norman-medium) | ガラス回転の回の色名の声 | MIT(モデル)/ パブリックドメイン(学習データ) | https://huggingface.co/rhasspy/piper-voices | `assets/source/icon_spiral/piper/`(git 管理外) |
| Zen Kaku Gothic New(ゴシック体) | `scripts/power_drill/` の画面の文字 | SIL Open Font License 1.1(商用利用可・クレジット不要) | https://github.com/google/fonts/tree/main/ofl/zenkakugothicnew | `assets/fonts/` に置き、`~/.fonts/` にコピーして `fc-cache -f` で使う(フォント本体は git 管理外) |
| Yuji Syuku(筆文字フォント) | `scripts/power_drill/`「失敗したら…」 | SIL Open Font License 1.1(商用利用可・クレジット不要) | https://github.com/google/fonts/tree/main/ofl/yujisyuku | `assets/fonts/` に置き、`~/.fonts/` にコピーして `fc-cache -f` で使う(フォント本体は git 管理外) |
| Playfair Display(英字・イタリック) | `scripts/cage_bounce/` 成功時の「Congratulations!!」「COMPLETE」 | SIL Open Font License 1.1(商用利用可・クレジット不要) | https://github.com/google/fonts/tree/main/ofl/playfairdisplay | `assets/fonts/` に置き、`~/.fonts/` にコピーして `fc-cache -f` で使う(フォント本体は git 管理外) |
| Reggae One(太い見出し文字) | `scripts/common/rainbow_cutin.py` 成功時の「大当たり」「激アツ!!」 | SIL Open Font License 1.1(商用利用可・クレジット不要) | https://github.com/google/fonts/tree/main/ofl/reggaeone | `assets/fonts/` に置き、`~/.fonts/` にコピーして `fc-cache -f` で使う(フォント本体は git 管理外) |


## 50本目「犬の合体進化」の犬の写真
- Higgs Field(Seedream 5.0 Pro・背景透明・1024x1024)で生成した AI 画像7枚(チワワ〜セントバーナード)。ユーザーのアカウントのクレジットで生成(約8.75クレジット)。
- 投稿時は各SNSの AI 生成ラベルをつける。ファイルは assets/source/dog_evolve/(git 管理外)、取得は scripts/dog_evolve/fetch_assets.py。

## 52本目「日本の名所の合体進化」の名所の写真
- Higgs Field(Seedream 5.0 Pro・背景透明・1024x1024)で生成した AI 画像7枚(ちょうちん〜東京スカイツリー)。ユーザーのアカウントのクレジットで生成(約8.75クレジット)。
- 投稿時は各SNSの AI 生成ラベルをつける。ファイルは assets/source/landmark_evolve/(git 管理外)、取得は scripts/landmark_evolve/fetch_assets.py。
- 効果音:ユーザーの指示で、参考動画(ユーザー提供の他の人の TikTok 動画)の音声 0.68〜1.91秒 を切り抜いて使用(scripts/landmark_evolve/cut_ref_sfx.py → assets/source/landmark_evolve/ref_sfx.wav・git 管理外)。
  元の曲・声の権利は不明。著作権の申し立て(音声の削除・収益化停止など)のリスクがあることをユーザーに伝えたうえで、ユーザーの判断で使用している。
  切り抜いた音がない場合は、合成したオリジナルの「アー」(scripts/common/choir_ah.py)に自動で切りかわる。

## 70本目「年代ごとのゲーム機の合体進化」のゲーム機の写真
- Higgs Field(Seedream 5.5・背景透明・1024x1024)で生成した AI 画像8枚(ファミコン風〜PS5風)。ロゴ・文字なし。ユーザーの許可を取り、アカウントのクレジットで生成(1枚1クレジット。最初の歴代プレステ版7枚+作り直しの6枚で計13クレジット。使っているのは8枚)。
- 進化の声「DOPA GAKI!」は61本目と同じ(ElevenLabs・男性の声 Grady)。
- ファミコン・ゲームキューブ・DS・Wii・Switch は任天堂の、PlayStation・PSP はソニー・インタラクティブエンタテインメントの商標。動画は非公式で、ロゴは使っていない。
- 投稿時は各SNSの AI 生成ラベルをつける。ファイルは assets/source/ps_evolve/(git 管理外)、取得は scripts/ps_evolve/fetch_assets.py。
