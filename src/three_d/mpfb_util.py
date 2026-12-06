"""MPFB(MakeHuman for Blender, CC0)を Blender のスクリプトから使うための小道具。
Blender 内の Python で import する(blender --background --python ...)。"""
import importlib
import math
import sys

import bpy


def _imp(pkg, key):
    for m in list(sys.modules):
        if m.endswith(pkg):
            return getattr(importlib.import_module(m), key)
    raise ValueError(pkg)


HumanService = _imp("mpfb.services.humanservice", "HumanService")
TargetService = _imp("mpfb.services.targetservice", "TargetService")
AssetService = _imp("mpfb.services.assetservice", "AssetService")
HumanObjectProperties = _imp("mpfb.entities.objectproperties", "HumanObjectProperties")


def asset(name, sub):
    p = AssetService.find_asset_absolute_path(name, asset_subdir=sub)
    if p is None:
        raise RuntimeError(f"素材が見つからない: {sub}/{name}")
    return p


def make_human(name, *, gender=0.0, age=0.5, muscle=0.5, weight=0.5, height=0.5,
               asian=0.9, skin="young_asian_male", hair=None, clothes=(), eyebrows="eyebrow001",
               rig=True, skin_type="ENHANCED_SSS"):
    """人物を1人作る。age は 0.5≒25歳、1.0≒90歳(MakeHuman の macro 値)。"""
    h = HumanService.create_human()
    h.name = name
    for k, v in dict(gender=gender, age=age, muscle=muscle, weight=weight, height=height,
                     asian=asian, caucasian=1 - asian, african=0.0).items():
        HumanObjectProperties.set_value(k, v, entity_reference=h)
    TargetService.reapply_macro_details(h)
    arm = HumanService.add_builtin_rig(h, "default") if rig else None
    HumanService.set_character_skin(asset(f"{skin}.mhmat", "skins"), h, skin_type=skin_type)
    for sub, fn, typ in [("eyes", "high-poly.mhclo", "Eyes"),
                         ("eyebrows", f"{eyebrows}.mhclo", "Eyebrows"),
                         ("eyelashes", "eyelashes01.mhclo", "Eyelashes")]:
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
