"""小物・伏線オブジェクトの描画(すべてコードで正確に描く)。"""
from __future__ import annotations

import math
import random

from PIL import ImageDraw

from .character import INK


def draw_hand_prop(draw: ImageDraw.ImageDraw, prop: str, hand, k: float, facing: int):
    hx, hy = hand
    if prop == "glass":
        draw.polygon([(hx - 14 * k, hy - 38 * k), (hx + 14 * k, hy - 38 * k), (hx + 10 * k, hy + 4 * k), (hx - 10 * k, hy + 4 * k)],
                     fill=(225, 200, 150), outline=INK, width=max(1, int(3 * k)))
    elif prop == "water":
        draw.polygon([(hx - 14 * k, hy - 38 * k), (hx + 14 * k, hy - 38 * k), (hx + 10 * k, hy + 4 * k), (hx - 10 * k, hy + 4 * k)],
                     fill=(215, 232, 240), outline=INK, width=max(1, int(3 * k)))
    elif prop == "bottle":
        draw.rounded_rectangle([hx - 11 * k, hy - 60 * k, hx + 11 * k, hy + 6 * k], radius=5 * k, fill=(70, 95, 70), outline=INK, width=max(1, int(3 * k)))
        draw.rectangle([hx - 5 * k + facing * 20 * k, hy - 70 * k, hx + 5 * k + facing * 20 * k, hy - 55 * k], fill=(70, 95, 70))
    elif prop == "phone":
        draw.rounded_rectangle([hx - 12 * k, hy - 40 * k, hx + 12 * k, hy + 2 * k], radius=4 * k, fill=(40, 42, 50), outline=INK, width=max(1, int(2 * k)))
    elif prop == "cards":
        for i in range(3):
            a = math.radians(-20 + i * 20)
            cx, cy = hx + math.sin(a) * 16 * k, hy - 20 * k
            draw.rectangle([cx - 10 * k, cy - 16 * k, cx + 10 * k, cy + 16 * k], fill=(250, 250, 245), outline=INK, width=max(1, int(2 * k)))
    elif prop == "cig":
        draw.line([(hx, hy - 4 * k), (hx + facing * 26 * k, hy - 10 * k)], fill=(245, 245, 240), width=max(2, int(5 * k)))
        draw.ellipse([hx + facing * 24 * k - 3 * k, hy - 13 * k, hx + facing * 24 * k + 3 * k, hy - 7 * k], fill=(230, 90, 40))
    elif prop == "bag_phone":  # ビニール袋に入ったスマホ
        draw.rounded_rectangle([hx - 20 * k, hy - 56 * k, hx + 20 * k, hy + 6 * k], radius=6 * k, fill=(205, 215, 225), outline=INK, width=max(1, int(2 * k)))
        draw.rounded_rectangle([hx - 13 * k, hy - 48 * k, hx + 13 * k, hy - 2 * k], radius=4 * k, fill=(38, 40, 48))
    elif prop == "key":
        draw.ellipse([hx - 9 * k, hy - 22 * k, hx + 9 * k, hy - 4 * k], outline=(210, 190, 110), width=max(2, int(4 * k)))
        draw.line([(hx, hy - 4 * k), (hx + facing * 0 * k, hy + 22 * k)], fill=(210, 190, 110), width=max(2, int(4 * k)))
        draw.line([(hx, hy + 14 * k), (hx + facing * 8 * k, hy + 14 * k)], fill=(210, 190, 110), width=max(2, int(4 * k)))
    elif prop == "vial":
        draw.rounded_rectangle([hx - 6 * k, hy - 30 * k, hx + 6 * k, hy + 2 * k], radius=3 * k, fill=(170, 210, 230), outline=INK, width=max(1, int(2 * k)))
        draw.rectangle([hx - 5 * k, hy - 38 * k, hx + 5 * k, hy - 30 * k], fill=(240, 240, 240), outline=INK)
    elif prop == "flip":
        draw.rounded_rectangle([hx - 12 * k, hy - 46 * k, hx + 12 * k, hy + 2 * k], radius=4 * k, fill=(150, 152, 160), outline=INK, width=max(1, int(2 * k)))
        draw.rectangle([hx - 8 * k, hy - 40 * k, hx + 8 * k, hy - 24 * k], fill=(240, 220, 200))
    elif prop == "kit":
        draw.rectangle([hx - 26 * k, hy - 34 * k, hx + 26 * k, hy + 4 * k], fill=(240, 240, 236), outline=INK, width=max(1, int(2 * k)))
        draw.rectangle([hx - 4 * k, hy - 26 * k, hx + 4 * k, hy - 4 * k], fill=(210, 40, 40))
        draw.rectangle([hx - 12 * k, hy - 19 * k, hx + 12 * k, hy - 11 * k], fill=(210, 40, 40))
    elif prop == "icebag":
        draw.rounded_rectangle([hx - 30 * k, hy - 50 * k, hx + 30 * k, hy + 8 * k], radius=8 * k, fill=(240, 240, 236), outline=INK, width=max(1, int(2 * k)))
        for i, c in enumerate(((240, 120, 140), (120, 180, 240), (250, 220, 120))):
            draw.rectangle([hx - 24 * k + i * 16 * k, hy - 66 * k, hx - 12 * k + i * 16 * k, hy - 46 * k], fill=c, outline=INK)
    elif prop == "ice":
        draw.rectangle([hx - 7 * k, hy - 40 * k, hx + 7 * k, hy - 12 * k], fill=(240, 150, 170), outline=INK, width=max(1, int(2 * k)))
        draw.line([(hx, hy - 12 * k), (hx, hy + 4 * k)], fill=(220, 190, 140), width=max(2, int(4 * k)))
    elif prop == "sake_tray":
        draw.rectangle([hx - 50 * k, hy - 8 * k, hx + 50 * k, hy + 4 * k], fill=(110, 70, 40), outline=INK)
        draw.rounded_rectangle([hx - 10 * k, hy - 52 * k, hx + 10 * k, hy - 8 * k], radius=4 * k, fill=(240, 240, 236), outline=INK)
    elif prop == "crown":
        draw.polygon([(hx - 24 * k, hy - 4 * k), (hx - 24 * k, hy - 34 * k), (hx - 12 * k, hy - 18 * k), (hx, hy - 38 * k),
                      (hx + 12 * k, hy - 18 * k), (hx + 24 * k, hy - 34 * k), (hx + 24 * k, hy - 4 * k)],
                     fill=(240, 200, 60), outline=INK, width=max(1, int(2 * k)))
    elif prop == "script":
        draw.rectangle([hx - 22 * k, hy - 34 * k, hx + 22 * k, hy + 4 * k], fill=(250, 250, 246), outline=INK, width=max(1, int(2 * k)))
        draw.line([(hx - 14 * k, hy - 22 * k), (hx + 14 * k, hy - 22 * k)], fill=(150, 150, 150), width=max(1, int(2 * k)))
    elif prop == "logs":  # 抱えた薪
        for i in range(3):
            y = hy - 18 * k - i * 16 * k
            draw.rounded_rectangle([hx - 46 * k, y - 8 * k, hx + 46 * k, y + 8 * k], radius=8 * k, fill=(140, 98, 60), outline=INK, width=max(1, int(2 * k)))
            draw.ellipse([hx + 38 * k, y - 8 * k, hx + 54 * k, y + 8 * k], fill=(205, 170, 120), outline=INK, width=max(1, int(2 * k)))
    elif prop == "tray":
        draw.ellipse([hx - 60 * k, hy - 14 * k, hx + 60 * k, hy + 6 * k], fill=(110, 80, 52), outline=INK, width=max(1, int(3 * k)))
    elif prop == "flashlight":
        draw.rectangle([hx - 8 * k, hy - 8 * k, hx + facing * 40 * k, hy + 8 * k], fill=(60, 60, 64), outline=INK)


def draw_footprints(draw: ImageDraw.ImageDraw, path, ss: float, progress: float = 1.0, color=(150, 160, 190), size=1.0):
    """path: [(x, y, scale), ...] 手前から奥へ。progress で表示する割合。"""
    n = int(len(path) * progress)
    for i, (x, y, sc) in enumerate(path[:n]):
        side = -1 if i % 2 else 1
        w, h = 13 * sc * size * ss, 24 * sc * size * ss
        cx, cy = (x + side * 11 * sc) * ss, y * ss
        draw.ellipse([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], fill=color)


def footprint_path(start, end, steps, scale_start=1.0, scale_end=0.35):
    out = []
    for i in range(steps):
        t = i / max(1, steps - 1)
        # 奥ほど間隔が詰まるように t を曲げる
        tt = 1 - (1 - t) ** 1.6
        x = start[0] + (end[0] - start[0]) * tt
        y = start[1] + (end[1] - start[1]) * tt
        out.append((x, y, scale_start + (scale_end - scale_start) * tt))
    return out


def draw_table(draw: ImageDraw.ImageDraw, x0, y0, x1, y1, ss: float, color=(120, 82, 52)):
    """手前の長テーブル(天板+前面)。"""
    ink = INK
    draw.rectangle([x0 * ss, y0 * ss, x1 * ss, (y0 + 26) * ss], fill=color, outline=ink, width=int(4 * ss))
    front = tuple(int(c * 0.72) for c in color)
    draw.rectangle([x0 * ss, (y0 + 26) * ss, x1 * ss, y1 * ss], fill=front, outline=ink, width=int(4 * ss))


def draw_phone_on_table(draw: ImageDraw.ImageDraw, x, y, ss: float, color=(38, 40, 48)):
    draw.polygon([((x - 24) * ss, y * ss), ((x + 24) * ss, y * ss), ((x + 18) * ss, (y - 12) * ss), ((x - 18) * ss, (y - 12) * ss)],
                 fill=color, outline=INK)


def draw_snow(draw: ImageDraw.ImageDraw, t: float, ss: float, w=1920, h=1080, count=260, speed=1.0, wind=-140, seed=7, alpha_color=(235, 240, 250)):
    rnd = random.Random(seed)
    for _ in range(count):
        x0, y0 = rnd.uniform(0, w), rnd.uniform(0, h)
        r = rnd.uniform(1.5, 4.5)
        v = rnd.uniform(120, 260) * speed
        x = (x0 + wind * t * speed * (r / 3)) % w
        y = (y0 + v * t) % h
        draw.ellipse([(x - r) * ss, (y - r) * ss, (x + r) * ss, (y + r) * ss], fill=alpha_color)
