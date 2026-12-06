"""「押せば、3億。」の3D 人物デザイン。8人の髪型・服・顔・体型をすべて別にして、
ひと目で見分けられるようにする(シルエット+テーマ色)。
| 人 | テーマ色 | 見分けポイント |
| ジン | 黒 | 中折れ帽・黒スーツ・白髪・面長でわし鼻の老人 |
| レイカ | ワイン | 黒のロングヘア・ストライプのブラウスとスカート・頬骨の高い大人の女性 |
| カイト | オリーブ | 濃い茶の短髪・オリーブのジャケット・切れ長の目 |
| ゴトウ | 青 | 黒の坊主頭・作業用のつなぎ・大柄で四角い顔・下がり眉 |
| マコ | ピンク | 黒のボブ・ピンクのTシャツと短パン・小柄で丸顔・困り眉 |
| サワダ | 水色 | はげ頭・デニムシャツ・やせ型でこけた頬・目の下のくま |
| ハルキ | 黒×赤 | パーマ(アフロ)・黒の長袖Tシャツ・筋肉質で角ばったあご・口角が上がる |
| ユキ | 黄 | 明るい茶のポニーテール・黄色のTシャツとジーンズ・卵形の顔 |
"""
import math

import mpfb_util as U

# Tシャツ部分(テクスチャ上の範囲)。ロゴは塗りつぶして消す
TEE_F = [(0, 0, 1, 0.42), (0.72, 0.56, 1, 0.87)]   # female_casualsuit01/02
TEE_M2 = [(0, 0, 1, 0.41), (0.86, 0.41, 1, 1)]     # male_casualsuit02

CAST = {
    "Jin": dict(
        macro=dict(gender=1.0, age=0.92, weight=0.35, muscle=0.35, height=0.45),
        skin="old_asian_male", hair="short04", hair_color=(0.78, 0.77, 0.74), eyebrows="eyebrow006",
        clothes=["male_elegantsuit01", "shoes04", "fedora01"],
        face={"head-oval": 0.7, "chin-height-incr": 0.5, "nose-hump-incr": 0.8, "nose-scale-vert-incr": 0.5,
              "eye-scale-decr": 0.4, "cheek-volume-decr": 0.6, "mouth-scale-horiz-decr": 0.3}),
    "Reika": dict(
        macro=dict(gender=0.0, age=0.62, weight=0.45, height=0.6),
        skin="middleage_asian_female", hair="long01", hair_color=(0.06, 0.05, 0.05), eyebrows="eyebrow009",
        clothes=["female_elegantsuit01", "shoes03"],
        face={"head-diamond": 0.6, "cheek-bones-incr": 0.7, "eye-height2-decr": 0.3, "eye-corner1-up": 0.4,
              "mouth-scale-horiz-decr": 0.2, "nose-scale-horiz-decr": 0.3}),
    "Kaito": dict(
        macro=dict(gender=1.0, age=0.5, muscle=0.55, weight=0.45, height=0.55),
        skin="young_asian_male", hair="short02", hair_color=(0.13, 0.08, 0.05), eyebrows="eyebrow001",
        clothes=["male_casualsuit05", "shoes02"],
        face={"head-rectangular": 0.4, "eye-height2-decr": 0.45, "eye-corner2-up": 0.4, "chin-prominent-incr": 0.4,
              "eyebrows-angle-down": 0.3, "nose-scale-vert-incr": 0.2}),
    "Goto": dict(
        macro=dict(gender=1.0, age=0.7, weight=0.95, muscle=0.7, height=0.65),
        skin="middleage_asian_male", hair="short01", hair_color=(0.04, 0.04, 0.04), eyebrows="eyebrow003",
        clothes=["male_worksuit01", "shoes01"],
        face={"head-square": 0.9, "head-fat-incr": 0.6, "neck-double-incr": 0.7, "nose-scale-horiz-incr": 0.6,
              "nose-flaring-incr": 0.5, "eyebrows-angle-down": 0.8, "eye-scale-decr": 0.3, "chin-width-incr": 0.5,
              "mouth-scale-horiz-incr": 0.4}),
    "Mako": dict(
        macro=dict(gender=0.0, age=0.4, weight=0.38, height=0.3),
        skin="young_asian_female", hair="bob01", hair_color=(0.05, 0.04, 0.04), eyebrows="eyebrow010",
        clothes=["female_casualsuit02", "shoes05"],
        recolor={"female_casualsuit02": dict(color=(0.95, 0.62, 0.70), rects=TEE_F, remove_logo=True)},
        face={"head-round": 0.7, "eye-scale-incr": 0.5, "chin-width-decr": 0.4, "nose-scale-horiz-decr": 0.4,
              "nose-scale-vert-decr": 0.3, "eyebrows-angle-up": 0.6, "mouth-scale-horiz-decr": 0.3}),
    "Sawada": dict(
        macro=dict(gender=1.0, age=0.64, weight=0.15, muscle=0.25, height=0.5),
        skin="middleage_asian_male", hair=None, hair_color=None, eyebrows="eyebrow008",
        clothes=["male_casualsuit01", "shoes04"],
        face={"head-scale-horiz-decr": 0.4, "cheek-volume-decr": 0.9, "cheek-bones-incr": 0.4, "eye-bag-incr": 0.9,
              "eye-bag-height-incr": 0.5, "ear-scale-incr": 0.5, "eyebrows-angle-up": 0.5, "mouth-angles-down": 0.5}),
    "Haruki": dict(
        macro=dict(gender=1.0, age=0.48, muscle=0.9, weight=0.55, height=0.75),
        skin="young_asian_male", hair="afro01", hair_color=(0.10, 0.06, 0.04),
        eyebrows="eyebrow002",
        clothes=["male_casualsuit02", "shoes06"],
        recolor={"male_casualsuit02": dict(color=(0.11, 0.11, 0.12), rects=TEE_M2, remove_logo=True)},
        face={"head-square": 0.5, "chin-width-incr": 0.7, "chin-bones-incr": 0.5, "mouth-angles-up": 0.6,
              "eyebrows-trans-down": 0.3, "nose-scale-horiz-incr": 0.2}),
    "Yuki": dict(
        macro=dict(gender=0.0, age=0.5, weight=0.45, height=0.5),
        skin="young_asian_female", hair="ponytail01", hair_color=(0.42, 0.27, 0.15), eyebrows="eyebrow011",
        clothes=["female_casualsuit01", "shoes03"],
        recolor={"female_casualsuit01": dict(color=(0.98, 0.80, 0.25), rects=TEE_F, remove_logo=True)},
        face={"head-oval": 0.6, "eye-scale-incr": 0.2, "eye-corner2-down": 0.3, "nose-point-width-decr": 0.4,
              "mouth-lowerlip-volume-incr": 0.3}),
}


def build(name, loc=(0, 0), rot_deg=0.0):
    c = CAST[name]
    h, arm = U.make_human(name, skin=c["skin"], hair=c["hair"], clothes=c["clothes"],
                          eyebrows=c["eyebrows"], face=c["face"], **c["macro"])
    if c.get("hair") and c.get("hair_color"):
        U.recolor(_child(h, c["hair"]), c["hair_color"], tag=f"{name}_hair")
    for asset_name, kw in c.get("recolor", {}).items():
        U.recolor(_child(h, asset_name), tag=f"{name}_{asset_name}", **kw)
    U.relax_arms(arm)
    root = U.human_root(h, arm)
    root.location = (loc[0], loc[1], 0)
    root.rotation_euler = (0, 0, math.radians(rot_deg))
    return h, arm


def _child(h, asset_name):
    import bpy
    o = bpy.data.objects.get(f"{h.name}.{asset_name}")
    if o is None:
        raise RuntimeError(f"{h.name}.{asset_name} が無い")
    return o
