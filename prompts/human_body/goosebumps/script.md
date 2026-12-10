# 第1話「鳥肌が立つとき、皮膚の下で何が起きている?」台本 v1

- 尺: 約33秒 / 9:16 / 日本語ナレーション+1フレーズずつのテロップ
- 事実の根拠: `docs/anatomy/goosebumps.md`, `docs/anatomy/hair_follicle.md`
- スタイル: `prompts/human_body/style_guide.md`
- 画像モデル: `gpt_image_2_6`(high / 2k)

## ナレーション(全文)

> 寒いときや、感動したとき。腕に出るこのブツブツ…
> 皮膚の下では、何が起きているのか?
> 毛の根元には「立毛筋」という小さな筋肉がついています。
> 自分の意思では動かせない筋肉です。
> 寒さや強い感情を感じると、交感神経からノルアドレナリンが出て、
> 立毛筋がギュッと縮みます。
> すると、寝ていた毛が引っぱられて立ち上がり、
> 毛穴のまわりがポコッと盛り上がる。これが鳥肌の正体です。
> 毛の多い動物なら、立った毛が空気をためて体を温めてくれますが、
> 毛の少ない人間では、ほとんど役に立たない"名残"。
> ところが、マウスの研究で、この仕組みが
> 毛を生やす幹細胞のスイッチにも関わっていることがわかってきました。

(約290字 ≒ 33〜35秒。早口ショート向けのテンポ。長ければ動物のくだりを短縮)

## カット割り

| # | 秒 | 種類 | 映像 | ナレーション |
|---|---|---|---|---|
| 1 | 0–4 | 外側 | 前腕の内側のマクロ。なめらかな肌に、ブツブツが広がり産毛が立ち上がる | 寒いときや、感動したとき。腕に出るこのブツブツ… |
| 2 | 4–7 | 外側→内側 | 1本の産毛の根元の毛穴へカメラが突っ込む(トンネル視点) | 皮膚の下では、何が起きているのか? |
| 3 | 7–12 | 内側 | 皮膚の断面。斜めに寝た毛、皮脂腺、ゆるんだ立毛筋。細い神経線維が立毛筋に届いている | 毛の根元には「立毛筋」…自分の意思では動かせない筋肉です |
| 4 | 12–17 | 内側 | 神経線維を光の信号が走り、立毛筋の手前で光の粒(ノルアドレナリン)が放たれる。立毛筋が縮み始める | 寒さや強い感情を感じると…立毛筋がギュッと縮みます |
| 5 | 17–23 | 内側 | 立毛筋が縮み、毛が起き上がる。皮膚表面が毛穴のまわりで盛り上がる(カット3と同じ構図) | すると、寝ていた毛が…これが鳥肌の正体です |
| 6 | 23–28 | 内側(引き) | 断面のまま横に引くと、毛包が並び、全部の毛が立っている。毛の間に空気の層をイメージした淡い光 | 毛の多い動物なら…ほとんど役に立たない"名残" |
| 7 | 28–33 | 内側→外側 | 毛包のバルジ付近の幹細胞がほのかに光る → カメラが引いて、カット1と同じ前腕に戻る(ループ) | ところが、マウスの研究で…わかってきました |

### 解剖チェック(生成後に照合)

- [ ] 毛包は斜め、毛は毛球から毛穴まで1本につながる
- [ ] 皮脂腺と立毛筋は同じ側(毛包の下側)、立毛筋は皮脂腺の下に付き、斜め上の表皮直下へ
- [ ] 神経は細い線維1本。立毛筋とバルジ付近に届く
- [ ] 収縮後: 毛がより垂直、立毛筋が短く太く、毛穴まわりが盛り上がる
- [ ] 前腕の毛は細く短い(あご髭のような太い毛にしない)

## キー画像プロンプト(案)

すべて末尾に共通ネガティブ:
`Avoid: cartoon, flat illustration, plastic skin, beauty retouching, labels, text, watermark, blood, gore.`

### K1: 前腕(鳥肌前)— カット1の開始フレーム

```
Ultra-photorealistic macro photograph, extreme close-up of the inner forearm of an adult, skin relaxed and smooth,
fine short vellus hairs lying flat along the skin, visible pores, subtle natural skin texture and slight oil sheen,
no retouching, 100mm macro lens, shallow depth of field, soft diffused studio lighting,
seamless pure white studio background (#FFFFFF) behind the arm, clean medical-education aesthetic,
vertical 9:16 composition, arm crossing the frame diagonally.
```

### K2: 前腕(鳥肌後)— カット1の終了フレーム(K1 を参照画像にして編集)

```
Same image, same arm, same framing and lighting. Now the skin shows goosebumps: many small raised bumps around each
hair follicle, and the fine vellus hairs are standing upright. Everything else unchanged.
```

### K3: 皮膚断面(立毛筋ゆるんだ状態)— カット3

```
High-end photorealistic 3D medical animation still, anatomically accurate cross-section block of human forearm skin
with ONE fine body-hair follicle in the center, textbook-correct anatomy:
- The follicle enters the skin at an OBLIQUE angle (about 45 degrees, slanting to the left); the thin hair lies
  almost flat against the skin surface above.
- ONE continuous thin hair shaft from the small onion-shaped hair bulb at the bottom of the follicle, through the
  follicle canal, out of the pore. The dermal papilla indents the bulb from below with a tiny capillary.
- A small grape-like sebaceous gland on the underside (obtuse-angle side) of the follicle's upper third, duct opening
  into the follicle canal.
- A thin RELAXED, slightly long arrector pili smooth-muscle band on the same underside: attached to the follicle just
  below the sebaceous gland (bulge region) and running diagonally up to just beneath the epidermis.
- ONE very thin golden-yellow nerve fiber coming from deeper dermis and ending on the arrector pili muscle and near
  the bulge.
- Thin epidermis with wavy junction, thicker pink-beige dermis with fine red arteries and blue veins,
  yellow fat lobules at the bottom.
Wet glossy organic textures with subsurface scattering, soft studio lighting, shallow depth of field,
clean educational style. Skin block fills the lower two thirds; seamless pure white background (#FFFFFF)
above the skin surface. Vertical 9:16.
```

### K4: 皮膚断面(立毛筋が縮んだ状態)— カット5の終了フレーム(K3 を参照画像にして編集)

```
Same image, same camera and lighting. Now the arrector pili muscle is CONTRACTED: shorter and thicker. It has pulled
the follicle more upright, so the hair now stands nearly perpendicular to the skin, and the skin surface around the
pore is slightly raised into a small bump. A soft glow on the nerve ending at the muscle. Everything else unchanged.
```

### K5: 複数の毛包が並ぶ引きの断面(全部の毛が立った状態)— カット6

(K4 と同じスタイルで、毛包が4〜5本並ぶ引きの構図。プロンプトは K3/K4 を確定させてから作成)

### K6: バルジの幹細胞が光る — カット7

(K3 を参照画像にして、バルジ付近の外毛根鞘の細胞群がほのかに光る編集。確定後に作成)

## 動画化の方針(案)

- 動画モデル: `seedance_2_5`(start_image / end_image でつなぐ)
- K1→K2(カット1)、K3→K4(カット4〜5)のように「前後のキー画像」を指定し、間の動きを生成
- カット2(毛穴へ突入)、カット7(前腕へ戻る)はトランジション用に別途生成

## 生成ログ

| キー | job_id | 結果 | 判定 |
|---|---|---|---|
| K1 前腕(前) | ecc339d0-73da-4912-9670-2637f8f33a7d | 産毛が寝た超リアルな前腕。ターコイズ背景 | ◎ 採用 |
| K2 前腕(鳥肌) | ecf1c9b0-b23d-4804-b296-8dbc6841747e | K1 を編集。毛穴ごとに小さな隆起+産毛が立つ。赤み・発疹なし | ◎ 採用 |
| K3 断面(ゆるみ) | b824d572-b278-4d0b-9c90-4ea0e5735b34 | 斜めの毛包・皮脂腺と立毛筋が鈍角側・付着位置・毛乳頭は正しい | △ 不採用候補: ①毛包・立毛筋・表皮に囲まれた真皮がくぼんだ空洞のように見える(真皮は詰まった組織のはず) ②毛幹が毛包の管の中央でなく壁に沿って見える ③神経の枝先が何もない所で途切れている |

### K3 再生成用の追記(案)

```
The dermis is SOLID continuous connective tissue everywhere, including the triangle between the follicle,
the arrector pili muscle and the epidermis: no hollow pockets, no cavities, no recessed carved areas.
The hair shaft runs down the CENTER of the follicle canal, clearly visible as a dark strand inside the follicle,
and merges into the hair bulb. The nerve fiber ends ON the arrector pili muscle (fine terminal branches touching
the muscle) and one small branch touching the follicle at the bulge, no loose ends in empty space.
```
| K1w 前腕(前・白背景) | 9eed9b1e-7441-491a-8193-09863d482aec | K1 の背景を純白に編集。腕は維持 | ◎ 採用(K1 を置き換え) |
| K2w 前腕(鳥肌・白背景) | cbf9e6a0-5f04-42a7-9343-96713e9c15d9 | K2 の背景を純白に編集。鳥肌は維持 | ◎ 採用(K2 を置き換え) |
| K3v2 断面(ゆるみ・白背景) | 1428660f-8b6c-4a6d-a03b-3938245f86d8 | 真皮の空洞・神経の途切れは解消 | ✕ 不採用: ①毛包は上が右へ傾くのに、皮膚から出た毛は急に左へ折れて寝ている(傾きと毛の向きが逆) ②毛幹が毛包の壁沿いを走り、毛球の手前で先細りに見える |

### K3v3 の作り方(案)

解剖チェック済みの比較用画像(job 9dfb2546: 毛球が右下・毛は左上へ一直線・皮脂腺と立毛筋が右下側)を
**参照画像にして編集**し、正しい形をそのまま引き継ぐ。変更点は「背景を純白」「毛を細い体毛に」
「毛の傾きを少し寝かせる(毛包の軸の延長のまま)」「細い神経線維を立毛筋とバルジに追加」のみ。
| K3v3 断面(ゆるみ・白背景) | 7b5f29ec-05ff-4a37-943e-6a9a7d463233 | 合格済み断面(9dfb2546)を編集。毛球が右下・毛は左上へ一直線・毛は毛球の中で太く広がり毛乳頭を包む・皮脂腺と立毛筋が下側・立毛筋は皮脂腺の下に付着・神経終末が立毛筋とバルジに届く | ◎ 採用(軽微: 皮脂腺のまわりの切断面がわずかにくぼんで見える表現。構造の位置関係は正しい) |
| K4 断面(収縮・白背景) | b61da8ea-3458-479e-9fc6-7c7ff911dfdc | K3v3 を編集。立毛筋が短く太く、毛包がより垂直に、毛が急角度で立つ。毛穴まわりの皮膚がわずかに隆起。神経終末がほのかに光る | ◎ 採用 |

## 動画ログ(Seedance 2.5 下書き 480p / 5秒 / 各15クレジット)

| カット | job_id | 結果 | 判定 |
|---|---|---|---|
| 1 前腕 K1w→K2w | b4c2b70e-d5a6-4c25-a2a1-4758f85218b4 | 鳥肌が毛穴ごとにじわっと広がる動きは自然 | ✕ 後半で細く薄い産毛が**黒く太い毛に変わり、本数も増える**(毛が生えたように見える。鳥肌では毛は立つだけで、太さ・色・本数は変わらない)。K2w の見た目とも一致しない |
| 4〜5 断面 K3v3→K4 | 7119936b-70be-4b6a-8dd3-d4dcfa23bf8f | 立毛筋が縮む・毛包が起き上がる・毛が立つ・毛穴まわりが盛り上がる動き、構造の形の維持は良好 | ✕ 光のパルスが**毛球から毛包・毛の中を通って上へ走る**(信号が毛を通るように見える。正しくは神経線維だけを通って立毛筋へ届く) |

### 作り直しのプロンプト追記(案)

- カット1: `The fine light vellus hairs keep exactly the same thinness, light color and number throughout; no new hairs appear, hairs never darken or thicken. They only tilt up from lying flat to standing.`
- カット4〜5: `The light pulse travels ONLY along the thin yellow nerve fiber, from the bottom right up to the arrector pili muscle. The hair follicle, hair bulb and hair shaft never glow and no light travels through them.`
