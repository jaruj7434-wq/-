"""MPFB(MakeHuman for Blender, CC0)を Blender のスクリプトから使うための小道具。
Blender 内の Python で import する(blender --background --python ...)。"""
import importlib
import math
import sys

import os

import bpy
import numpy as np


def _imp(pkg, key):
    for m in list(sys.modules):
        if m.endswith(pkg):
            return getattr(importlib.import_module(m), key)
    raise ValueError(pkg)


HumanService = _imp("mpfb.services.humanservice", "HumanService")
TargetService = _imp("mpfb.services.targetservice", "TargetService")
AssetService = _imp("mpfb.services.assetservice", "AssetService")
HumanObjectProperties = _imp("mpfb.entities.objectproperties", "HumanObjectProperties")
ClothesService = _imp("mpfb.services.clothesservice", "ClothesService")
LocationService = _imp("mpfb.services.locationservice", "LocationService")
TEX_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "output", "three_d", "tex")

# 左右対称に効かせる顔ターゲット(l-/r- の両方を読む)
_SIDED = ("eyes", "ears", "cheek")


def apply_face(h, face):
    """顔の形のターゲットを読み込む。face = {"nose-scale-horiz-incr": 0.5, "eye-scale-incr": 0.3, ...}
    eye-/ear-/cheek- で始まるものは左右両方に効かせる。"""
    root = LocationService.get_mpfb_data("targets")
    for key, w in face.items():
        names = [key]
        if key.startswith(("eye-", "ear-", "cheek-")):
            names = ["l-" + key, "r-" + key]
        for nm in names:
            found = None
            for d in os.listdir(root):
                fp = os.path.join(root, d, nm + ".target.gz")
                if os.path.exists(fp):
                    found = fp
                    break
            if found is None:
                raise RuntimeError(f"顔ターゲットが無い: {nm}")
            TargetService.load_target(h, found, weight=w, name=nm)


def asset(name, sub):
    p = AssetService.find_asset_absolute_path(name, asset_subdir=sub)
    if p is None:
        raise RuntimeError(f"素材が見つからない: {sub}/{name}")
    return p


def make_human(name, *, gender=0.0, age=0.5, muscle=0.5, weight=0.5, height=0.5,
               asian=0.9, skin="young_asian_male", hair=None, clothes=(), eyebrows="eyebrow001",
               rig=True, skin_type="ENHANCED_SSS", face=None):
    """人物を1人作る。age は 0.5≒25歳、1.0≒90歳(MakeHuman の macro 値)。"""
    h = HumanService.create_human()
    h.name = name
    for k, v in dict(gender=gender, age=age, muscle=muscle, weight=weight, height=height,
                     asian=asian, caucasian=1 - asian, african=0.0).items():
        HumanObjectProperties.set_value(k, v, entity_reference=h)
    TargetService.reapply_macro_details(h)
    if face:
        apply_face(h, face)
    arm = HumanService.add_builtin_rig(h, "default") if rig else None
    HumanService.set_character_skin(asset(f"{skin}.mhmat", "skins"), h, skin_type=skin_type)
    for sub, fn, typ in [("eyes", "high-poly.mhclo", "Eyes"),
                         ("eyebrows", f"{eyebrows}.mhclo", "Eyebrows"),
                         ("eyelashes", "eyelashes01.mhclo", "Eyelashes"),
                         ("teeth", "teeth_base.mhclo", "Teeth"), ("tongue", "tongue01.mhclo", "Tongue")]:
        HumanService.add_mhclo_asset(asset(fn, sub), h, asset_type=typ)
    if hair:
        HumanService.add_mhclo_asset(asset(f"{hair}.mhclo", "hair"), h, asset_type="Hair")
    for c in clothes:
        HumanService.add_mhclo_asset(asset(f"{c}.mhclo", "clothes"), h, asset_type="Clothes")
    return h, arm


def relax_arms(arm, down=40.0):
    """MakeHuman の A ポーズ(腕を広げた姿勢)から、ワールドの前後軸まわりに腕を下ろす。"""
    if arm is None:
        return
    from mathutils import Matrix
    bpy.context.view_layer.update()
    for side, s in (("L", 1), ("R", -1)):
        b = arm.pose.bones.get(f"upperarm01.{side}")
        if b is None:
            continue
        m = b.matrix.copy()
        head = m.to_translation()
        r = Matrix.Translation(head) @ Matrix.Rotation(math.radians(down) * s, 4, "Y") @ Matrix.Translation(-head)
        b.matrix = r @ m
        bpy.context.view_layer.update()


def human_root(h, arm):
    return arm if arm is not None else h


def recolor(obj, color, rects=None, remove_logo=False, tag=None):
    """服・髪のテクスチャを塗り替える(明暗の模様は残して色だけ変える)。
    rects: 塗り替える範囲 [(x0, y0, x1, y1)](テクスチャ左上基準 0〜1)。None なら全体。
    remove_logo: 範囲内で地の色と大きく違う画素(ロゴ・ライン)を地の色で埋める。
    結果は assets/output/three_d/tex/ に PNG で保存し、.blend から開き直しても使えるようにする。"""
    mat = obj.data.materials[0]
    node = mat.node_tree.nodes["diffuseTexture"]
    src = node.image
    w, hgt = src.size
    a = np.empty(w * hgt * 4, dtype=np.float32)
    src.pixels.foreach_get(a)
    a = a.reshape(hgt, w, 4)[::-1].copy()  # 上下を反転して左上基準に
    mask = np.zeros((hgt, w), bool)
    for x0, y0, x1, y1 in (rects or [(0, 0, 1, 1)]):
        mask[int(y0 * hgt):int(y1 * hgt), int(x0 * w):int(x1 * w)] = True
    mask &= a[..., 3] > 0.3
    rgb = a[..., :3]
    base = np.median(rgb[mask], axis=0)
    if remove_logo:
        bad = mask & (np.linalg.norm(rgb - base, axis=-1) > 0.18)
        rgb[bad] = base
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    blum = float(base @ np.array([0.299, 0.587, 0.114]))
    ratio = np.clip(lum / max(blum, 1e-3), 0, 2.2)[..., None]
    rgb[mask] = np.clip(np.array(color, np.float32) * ratio, 0, 1)[mask]
    a[..., :3] = rgb
    os.makedirs(TEX_DIR, exist_ok=True)
    name = tag or obj.name
    img = bpy.data.images.new(name, w, hgt, alpha=True)
    img.pixels.foreach_set(a[::-1].ravel())
    img.filepath_raw = os.path.abspath(os.path.join(TEX_DIR, name + ".png"))
    img.file_format = "PNG"
    img.save()
    node.image = img
