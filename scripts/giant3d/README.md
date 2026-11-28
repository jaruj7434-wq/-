# giant3d — 巨大生物逃走エクササイズの3D下書き

無料（ローカル描画のみ・Higgsfield不使用）で動きを確定させるためのブロックアウト。

- `timeline.js` … 全体の時刻・運動の区間・振り返り・怪獣との距離（ここを直せば動きが変わる）
- `scene.js` … 舞台3つ・怪獣3体（仮の形）・カメラの動き・画面の合図
- `render.mjs` … ヘッドレスChromiumで書き出し

```
npm install
node render.mjs shots <出力フォルダ> 960 540 10 62.5 183      # 静止画確認
node render.mjs video <出力.mp4> 0 375 30 960 540 3            # 動画（開始秒 終了秒 fps 幅 高さ 並列数）
```
