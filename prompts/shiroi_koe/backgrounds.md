# 第1話「白い声」 背景リスト(Higgs Field で生成予定)

**生成は必ずユーザーの許可を得てから行う。** `use_unlim: true` を優先する。
背景には人物を描かない(棒人間はコードで重ねる)。伏線になる小物(スマホ、ハンガーの上着、黒板の文字、石積みの中身など)は背景に含めず、コードで描く。

共通スタイル指定(全プロンプトの末尾に付ける):
> hand-painted anime background art, detailed, muted desaturated colors, soft dark vignette, clean ink outlines, cinematic composition, no people, no text, 16:9

| ID | 場面 | 使うシーン | プロンプト(案) | 状態 |
|---|---|---|---|---|
| BG_HUT_EXT_DUSK | 夕方の山小屋の外観、雪 | S01, S03 | snowy mountain hut exterior at dusk, wooden cabin with warm lit windows, heavy snowfall, pine trees, path in snow | 未生成 |
| BG_HUT_ENTRANCE | 山小屋の玄関・土間 | S01 | interior entrance of a Japanese mountain hut, wooden floor, shoe rack, small empty blackboard on the wall, warm lamp light | 未生成 |
| BG_HUT_LIVING | 居間(薪ストーブ・長テーブル・窓・壁のハンガー) | S02, S04〜S08, S10, S11, S13, S14 | cozy mountain hut living room, wood stove, long wooden table with benches, large window showing blizzard, empty coat hooks on the wall, lamp light | 未生成(夜・夜明け・朝の3トーンはコードで色調補正して作る) |
| BG_KURODA_ROOM | 一階奥の客室、窓が開き雪が吹き込む | S09 | small guest room in a mountain hut at night, single bed, window wide open with snow blowing in, dark blue night light | 未生成 |
| BG_CLIFF_NIGHT | 夜の崖の手前、吹雪 | S00, S09 | snowy cliff edge at night in a blizzard, flat snowfield ending at a dark drop, faint moonlight, no footprints | 未生成(足跡はコードで描く) |
| BG_CLIFF_DAWN | 夜明けの崖の手前、石積みのケルン | S11 | snowy cliff edge at dawn, pale blue light, small stone cairn near the edge, calm after the storm | 未生成 |
| BG_FLASHBACK_RIDGE | 回想: 吹雪の尾根 | S04, S14 | mountain ridge in a violent blizzard, steep snowy slope, low visibility | 未生成(セピア調はコードで加工) |
| BG_HUT_EXT_MORNING | 晴れた朝の山小屋 | S15 | mountain hut exterior on a clear sunny morning after snowfall, blue sky, deep fresh snow | 未生成 |

合計 8枚。同じ居間を時間帯違いで使い回すことで枚数を抑える。
