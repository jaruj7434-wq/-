# 第1話「白い声」 背景リスト(Higgs Field で生成予定)

**生成は必ずユーザーの許可を得てから行う。** `use_unlim: true` を優先する。
背景には人物を描かない(棒人間はコードで重ねる)。伏線になる小物(スマホ、ハンガーの上着、黒板の文字、石積みの中身など)は背景に含めず、コードで描く。

共通スタイル指定(全プロンプトの末尾に付ける):
> hand-painted anime background art, detailed, muted desaturated colors, soft dark vignette, clean ink outlines, cinematic composition, no people, no text, 16:9

| ID | 場面 | 使うシーン | プロンプト(案) | 状態 |
|---|---|---|---|---|
| BG_HUT_EXT_DUSK | 夕方の山小屋の外観、雪 | S01, S03 | snowy mountain hut exterior at dusk, wooden cabin with warm lit windows, heavy snowfall, pine trees, path in snow | **生成済み** 2026-11-30 / job 17e00b3b  |
| BG_HUT_ENTRANCE | 山小屋の玄関・土間 | S01 | interior entrance of a Japanese mountain hut, wooden floor, shoe rack, small empty blackboard on the wall, warm lamp light | **生成済み** 2026-11-30 / job c169b01c  |
| BG_HUT_LIVING | 居間(薪ストーブ・長テーブル・窓・壁のハンガー) | S02, S04〜S08, S10, S11, S13, S14 | cozy mountain hut living room, wood stove, long wooden table with benches, large window showing blizzard, empty coat hooks on the wall, lamp light | **生成済み** 2026-11-30 / gpt_image_2_6・2k・medium・16:9 / 1.75クレジット / job 33e2e8f8-a2f2-46fd-8b15-4bf30c32ea3c(夜・夜明け・朝の3トーンはコードで色調補正して作る) |
| BG_KURODA_ROOM | 一階奥の客室、窓が開き雪が吹き込む | S09 | small guest room in a mountain hut at night, single bed, window wide open with snow blowing in, dark blue night light | **生成済み** 2026-11-30 / job 8104e776  |
| BG_CLIFF_NIGHT | 夜の崖の手前、吹雪 | S00, S09 | snowy cliff edge at night in a blizzard, flat snowfield ending at a dark drop, faint moonlight, no footprints | **生成済み** 2026-11-30 / job 846a46ab (足跡はコードで描く) |
| BG_CLIFF_DAWN | 夜明けの崖の手前、石積みのケルン | S11 | snowy cliff edge at dawn, pale blue light, small stone cairn near the edge, calm after the storm | **生成済み** 2026-11-30 / job 1ce49b5a  |
| BG_FLASHBACK_RIDGE | 回想: 吹雪の尾根 | S04, S14 | mountain ridge in a violent blizzard, steep snowy slope, low visibility | **生成済み** 2026-11-30 / job b0d55b59 (セピア調はコードで加工) |
| BG_HUT_EXT_MORNING | 晴れた朝の山小屋 | S15 | mountain hut exterior on a clear sunny morning after snowfall, blue sky, deep fresh snow | **生成済み** 2026-11-30 / job aafccd47  |

合計 8枚。同じ居間を時間帯違いで使い回すことで枚数を抑える。

## 生成記録

- BG_HUT_LIVING の実際のプロンプト:
  > Interior of a small wooden Japanese mountain hut living room at night, wide eye-level shot, front-facing composition. A black cast-iron wood stove with a glowing orange fire on the left side with a chimney pipe going up. A long rustic wooden table with benches in the middle ground, nothing on the table. A large window on the right side showing a dark blue blizzard outside with snow streaking. On the back wall between the stove and the window, three empty metal coat hooks with nothing hanging on them. Warm lamp light from above, wooden plank walls and floor. Lots of empty floor space in the foreground for characters. （＋共通スタイル指定）
- 壁のフック位置(1920x1080 換算): 約 x=735 / 840 / 942, y≈300。伏線#8 の上着はここにコードで掛ける。
- 無制限枠はこのアカウントでは利用不可(2026-11-30 時点)。生成はクレジット消費になるため、毎回ユーザー確認を取る。
- 残り7枚は 2026-11-30 に一括生成(gpt_image_2_6・2k・medium・16:9、約12クレジット)。実際のプロンプトは表の案を具体化したもの(人物・文字・足跡なしを明記)。
- BG_CLIFF_NIGHT の崖の縁は y≈653(1920x1080 換算)。足跡はここで途切れるように描く。
- BG_CLIFF_DAWN のケルン(石積み)は画面右寄り、崖の縁の上。伏線#12・#13 のスマホはこの石積みの中にコードで描く。
