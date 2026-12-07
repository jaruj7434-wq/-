# 「逃げろ」YouTube Playables 版 作業計画

調べた日:2026-12-07
注意:このクラウド環境からは developers.google.com を直接開けなかった。下の要件は、公式ページを引用している検索結果から拾ったもの。提出前に公式ページ(英語版が正)で読み直すこと。

## 公式要件の要点(MUST = 必須、SHOULD = 推奨)

| 項目 | 要件 | 出典 |
|---|---|---|
| 参加資格 | 開発者向けはまだアーリーアクセス。「Playables interest form」で申し込み、招待された人だけが Developer Portal から提出できる | playables トップ |
| 初期バンドル | gameReady を呼ぶまでに読み込む量:MUST 30 MiB 未満、SHOULD 15 MiB 未満 | requirements_stability |
| 合計バンドル | MUST 250 MiB 未満。必要な分だけ先に読み、残りは後から読む | requirements_stability |
| セーブデータ | MUST 3 MiB 未満、SHOULD 500 KiB 未満。SDK の saveData / loadData を使う(Google アカウントに紐づく)。loadData が終わってから saveData を呼ぶ | requirements_stability, SDK |
| 外部通信 | 外部への読み込みをしてはいけない。データはすべてバンドルに入れる | certification FAQ |
| 外部リンク | 外部リンク、追加の利用規約への同意、YouTube の操作部品とまぎらわしい UI は置かない | requirements_design |
| 画面 | どの縦横比でも遊べる(例:9:32〜32:9)。画面サイズが変わったら自動で合わせる。表示領域をできるだけ埋める(SHOULD) | requirements_design |
| SDK 必須呼び出し | firstFrameReady()(読み込み画面など最初の表示が出たとき)→ gameReady()(操作できるようになったとき)。SDK のスクリプトはゲームのコードより先に読む | getting_started |
| 一時停止・音 | system.onPause / onResume で止める・再開する。isAudioEnabled / onAudioEnabledChange で音を消す・戻す。ページの表示状態のイベントでは代わりにならない | SDK |
| 言語 | 英語対応が MUST。言語は system.getLanguage()(例 "en-US")で取る。navigator.language を使うのは禁止。言語をセーブデータに入れない | requirements_i18n_l10n |
| 広告 | 公開プレビュー扱い。使うなら YouTube 提供の広告機能だけ(外部の広告は禁止)。使うときは Portal で収益化の設定も必要 | requirements_monetization |
| 課金 | 外部サービスでのアプリ内課金はできない | requirements_monetization |
| 内容 | YouTube コミュニティガイドラインに従う。ホラーを禁止する規定は見つからなかった。ただし、ショックを与えるためだけの暴力・ゴア表現は YouTube 全体で禁止。ジャンプスケアは広告主向けガイドラインで「子どもを驚かせうる内容」の例に入っている | YouTube ヘルプ |

## 作業リスト(修正版)

1. **方針の決定**:パッケージは1本にまとめてステージ選択(決定)。ホラー表現は少し弱める(決定)。広告の有無は未定。いまの公開サイト版に広告はない
2. **ビルドスクリプト** `tools/build_playables.py`:
   - 各ステージを `PLATFORM = 'youtube'` で組み立てる
   - three.js を同梱する(npm から取得、`three.module.min.js`)
   - 出力先は `playables-build/`(gitignore)。提出用 ZIP も作る
3. **外部依存をなくす**:
   - フォント(Shippori Mincho B1 / Dela Gothic One、どちらも SIL OFL で同梱してよい)を、使う文字だけにサブセット化して woff2 で同梱
   - Google Fonts・jsdelivr への読み込みを 0 にする
4. **SDK を組み込む**(`PLATFORM === 'youtube'` の分岐)
   - 必須:firstFrameReady / gameReady
   - 一時停止・再開:onPause / onResume。ゲームのループと音を止める
   - 音:isAudioEnabled / onAudioEnabledChange。いまの消音条件(自分で消した/SDK の設定で消音/広告中)に入れる
   - 言語:getLanguage で日本語か英語を選ぶ(英語は必須で、すでに対応済み)
   - セーブ:ベストタイムと解禁状況を loadData / saveData に入れる(数百バイト)。YouTube の外では localStorage で代用する
   - 任意:engagement.sendScore(ベストタイム)、health.logError / logWarning
5. **外す UI**:X 共有、コピー、YouTube 動画リンク、CrazyGames 用の分岐(未公開・使っていないコード)、`?ads` などの URL パラメータ頼みの処理、外部サイトへのリンク
6. **画面サイズ**:極端な横長・縦長(9:32〜32:9)で崩れないか確認し、レターボックスと UI 配置を直す。リサイズしても状態を保つ。タッチ・マウス・キーボードで遊べるか確認する
7. **容量**:
   - いまの素材は 5 ステージ合計でおよそ 22MB。共通の効果音は重複を除く
   - `*_run.png`(約 2MB)のスプライトと第一夜の BAD END 動画を圧縮する(WebP 化、音声のビットレート見直し)
   - 1 本にまとめる場合は、ステージを選んだときにそのステージの素材を読む(初期読み込みを 15 MiB より十分小さく)
8. **内容の見直し**(決定:サイト版より少し弱める):血の跡と壁の落書きを薄くし、絶叫の音量を少し下げる。ジャンプスケアと BAD END の実写映像は残す。年齢に関する正式な規定は審査のときに確認する
9. **動作確認**:
   - Playwright で各ステージを `?capture` の自動プレイで最後まで通す
   - 外部へのリクエストが 0 件であることを確認する
   - 縦横比を変えてスクリーンショットを撮る
   - SDK のモックで pause / resume / 消音 / セーブを確かめる
   - 公式の Playables Test Suite での確認は、Portal に入れるようになってから
10. **提出物**:アイコン、カバー画像、説明文(日本語と英語)。画像生成が必要なら許可を取ってから Higgs Field で作る。申請・提出はユーザーが行う

## 進捗(2026-12-07)

- 済:`tools/build_playables.py` と `tools/playables_menu.html`
  - 5ステージを1本にまとめ、ステージ選択画面と第五夜の解禁をつけた
  - three.js とフォントを同梱した
  - SDK とつないだ:firstFrameReady → loadData → gameReady、一時停止、消音、言語、saveData
  - X シェア・コピー・動画リンクを外した
  - 表現を少し弱めた
- 確認済(Playwright、SDK はモック):
  - 5ステージとも自動プレイでクリアできる
  - 一時停止中は進まない
  - セーブに記録が入り、4ステージをクリアすると第五夜が開く
  - 外部へのリクエストは Playables SDK だけ
  - エラーは 0 件
  - 英語表示と横長画面で表示できる
- 残り:
  - 横長画面で、ステージの左右が黒い帯になる(要件では「画面を埋める」のは推奨)
  - 素材の圧縮(合計 23.6 MiB、最初に読む量は約 0.9 MiB で要件内)
  - 公式 Test Suite での確認(Portal に入れるようになってから)
  - 提出用の画像と説明文
