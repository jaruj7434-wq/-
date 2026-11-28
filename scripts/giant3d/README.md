# giant3d — 巨大生物逃走エクササイズ（無料ローカル3D）

Higgsfield を使わず、ローカルの WebGL（three.js）だけで描く。クレジット消費なし。
カット無しのひと続きの世界：ジャングル → 崖から川 → 滝 → 火山の谷 → 溶岩洞窟 → 廃線の地下鉄 → 階段 → 夜の街 → 朝日。

- `timeline.js` … 時刻・運動の区間・振り返り・怪獣との距離（ここを直せば動きが変わる）
- `player.js` … カメラ＝視聴者の体の動き（走る・ジャンプ・落下・泳ぐ…）と地形の高さ
- `world.js` … 舞台すべて（地形・木・川・滝・溶岩・洞窟・地下鉄・街）と動く仕掛け
- `monsters.js` … ゴリラ・ティラノ・巨大タコ
- `textures.js` … 質感はすべてコードで生成（ライセンス問題なし）
- `scene.js` … 空・光・影・ブルーム・色調補正・画面の合図
- `assets/*.hdr` … 環境光用 HDRI（Poly Haven / CC0、three.js リポジトリ経由で取得）
- `scene_v1_blockout.js` + `timeline_v1.js` … 旧ブロックアウト版（参考）

```
npm install
node render.mjs shots <出力フォルダ> 960 540 10 62.5 183        # 静止画確認
node render.mjs video <出力.mp4> 0 388 30 960 540 3              # 動画（開始秒 終了秒 fps 幅 高さ 並列数）
```
