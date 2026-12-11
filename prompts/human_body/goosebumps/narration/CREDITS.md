# クレジット表記(公開時に必須)

ナレーションは VOICEVOX で合成している。公開時は、概要欄に次の表記を必ず入れること。

```
VOICEVOX:四国めたん
```

- 合成環境: VOICEVOX CORE 0.17.1(公式配布)、VOICEVOX ONNX Runtime 1.23.2、モデル 0.vvm(voicevox_vvm 0.17.1)、Open JTalk 辞書 1.11
- 声: 四国めたん ノーマル(style ID 2)
- パラメータ: speed_scale 0.95(1.28 → 1.22 → 0.95。映像の最初から最後まで話し続ける速さに合わせた) / intonation_scale 1.1 / pause_length_scale 0.35 / pre_phoneme_length 0.02 / post_phoneme_length 0.02
- 後処理: 1文ずつ合成し、前後の無音を -45dB でカットしてから文末に 0.08 秒の無音を足す → 結合 → loudnorm I=-14:TP=-1:LRA=7 → MP3 192k
- 読みの修正: 立毛筋 → 「りつもうきん」(そのままだと「たちげすじ」と読まれるため)
- 再生成: `python3 prompts/human_body/goosebumps/narration/make_narration.py <VOICEVOXのファイル置き場> <出力.mp3>`
