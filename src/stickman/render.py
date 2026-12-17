"""カット単位のレンダリング。

1カット = 背景1枚 + キャラ + 小物 + テロップ + カメラワーク + 音。
カットごとに MP4 を書き出し、最後に concat で結合する(長尺でも作り直しをカット単位で済ませるため)。
"""
from __future__ import annotations

import math
import multiprocessing as mp
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from . import sound, voice
from .backgrounds import load_background
from .character import POSES, ActorState, CharacterDesign, blend_pose, draw_character
from .props import draw_snow
from .text import draw_subtitle, draw_time_card

W, H, FPS, SS = 1920, 1080, 30, 2
VOICE = True      # False: 読み上げ音声なし(テロップのみ。尺は文字数から推定)
CHAR_SEC = 0.13   # 仮のセリフ尺(1文字あたり秒)。読み上げ音声を入れたら実測値に置き換える。


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


# ---- データ構造 ---------------------------------------------------------

@dataclass
class Line:
    speaker: str | None      # None ならナレーション
    text: str
    dur: float | None = None
    pause: float = 0.25      # このセリフの後の間
    color: tuple | None = None
    show_tag: bool = True
    emotion: str | None = None   # shout / whisper / sad(読み上げの調子)
    voiced: bool = True          # False なら読み上げない(テロップのみ)
    start: float = 0.0       # 自動計算
    end: float = 0.0
    audio: object = None     # 読み上げ波形(自動)

    def length(self):
        return self.dur if self.dur else max(0.9, len(self.text) * CHAR_SEC + 0.35)


SENTENCE_END = tuple("。!?！？」")


def voice_groups(lines):
    """[(行番号のリスト, まとめて生成する文)]。文の途中で分けた同じ話者の行をつなぐ。"""
    groups, cur = [], []
    for i, ln in enumerate(lines):
        if not ln.voiced:
            if cur:
                groups.append(cur)
                cur = []
            continue
        if cur and (lines[cur[-1]].speaker != ln.speaker or lines[cur[-1]].text.endswith(SENTENCE_END)):
            groups.append(cur)
            cur = []
        cur.append(i)
    if cur:
        groups.append(cur)
    out = []
    for g in groups:
        text = ""
        for i in g:
            if text and not text.endswith(("、", "…", "。", "!", "?", "！", "？")):
                text += "、"   # 字幕の切れ目は、読みでは読点の短い間にする
            text += lines[i].text
        out.append((g, text))
    return out


@dataclass
class Cut:
    name: str
    bg: str
    tone: str | None = None
    lines: list[Line] = field(default_factory=list)
    dur: float | None = None
    lead: float = 0.3
    tail: float = 0.5
    actors: dict[str, list] = field(default_factory=dict)   # 名前 -> [(t, {状態}), ...]
    cam: tuple = ((1.0, 960, 540), (1.04, 960, 540))         # (zoom, cx, cy) 始点→終点
    snow: dict | None = None
    stage_fx: list[Callable] = field(default_factory=list)  # f(draw, t, cut) ステージ(SS倍)に描く
    post_fx: list[Callable] = field(default_factory=list)   # f(img, draw, t, cut) 最終画面に描く
    time_card: str | None = None
    shake: list[tuple] = field(default_factory=list)        # (t0, t1, 強さpx)
    flash: list[tuple] = field(default_factory=list)        # (t, 秒)
    fade_in: float = 0.0
    fade_out: float = 0.0
    vignette: float = 0.55
    ambience: str | None = "room"                            # room / wind / None
    sfx: list[tuple] = field(default_factory=list)          # (t, 名前, gain)
    drone: bool = False
    offset: float = 0.0          # 回想(再生し直し)用: 元カットの何秒目から再生するか
    cam_dur: float | None = None # 回想用: カメラの動きは元カットの尺で計算する
    memory: bool = False         # 回想フィルター(少し色を抜き、白い枠)
    # 3D の静止画: [(開始秒, 画像パス, 口を開けた画像パス or None, 話者 or None), ...]
    # 話者のセリフ中は、口の開いた絵と閉じた絵を交互に出す(簡易の口パク)
    stills: list = field(default_factory=list)
    # 3D アニメ: (フレームのフォルダ, fps, 枚数)。00000.png から順に
    frames: tuple | None = None

    def layout(self):
        # 読み上げ音声を合成し、その長さをセリフの尺にする。
        # 文の途中で字幕を分けたセリフ(同じ話者が続き、前の行が句点などで終わらない)は、
        # 1つの文としてまとめて生成し(区切りが不自然にならないように)、字幕だけ文字数の比で分ける。
        if VOICE:
            for idx, text in voice_groups(self.lines):
                first = self.lines[idx[0]]
                if first.audio is not None or not first.voiced:
                    continue
                spk = first.speaker.split("(")[0] if first.speaker else None
                first.audio = voice.synth(text, spk, first.emotion, full_speaker=first.speaker)
                total = len(first.audio) / voice.SR + 0.15
                n = sum(len(self.lines[i].text) for i in idx)
                for k, i in enumerate(idx):
                    ln = self.lines[i]
                    if ln.dur is None:
                        ln.dur = total * len(ln.text) / n
                    if k < len(idx) - 1:
                        ln.pause = 0.0
                    if k > 0:
                        ln.voiced = False
        t = self.lead
        for ln in self.lines:
            ln.start = t
            ln.end = t + ln.length()
            t = ln.end + ln.pause
        if self.dur is None:
            self.dur = max(t - (self.lines[-1].pause if self.lines else 0) + self.tail, 1.0)
        return self

    def line_at(self, t):
        for ln in self.lines:
            if ln.start <= t < ln.end + min(ln.pause, 0.15):
                return ln
        return None


# ---- キャラの状態補間 ---------------------------------------------------

NUMERIC = ("x", "y", "scale", "mouth_open", "head_tilt", "bob", "tint", "rotate")


def actor_state(track: list, t: float) -> ActorState:
    track = sorted(track, key=lambda k: k[0])
    prev = track[0]
    nxt = None
    for kf in track:
        if kf[0] <= t:
            prev = kf
        else:
            nxt = kf
            break
    # 前のキーフレームまでの値を積み上げる(未指定の値は引き継ぐ)
    st: dict = {}
    for kf in track:
        if kf[0] <= t:
            st.update(kf[1])
    base = dict(st)
    pose_a = POSES.get(base.get("pose", "stand"), POSES["stand"])
    pose = dict(pose_a)
    if nxt is not None:
        span = nxt[0] - prev[0]
        u = smooth((t - prev[0]) / span) if span > 0 else 1
        for key in NUMERIC:
            if key in nxt[1] and key in base:
                base[key] = base[key] + (nxt[1][key] - base[key]) * u
        if "pose" in nxt[1] and u > 0:
            pose = blend_pose(pose_a, POSES[nxt[1]["pose"]], u)
    s = ActorState(x=base.get("x", 960), y=base.get("y", 1000))
    for key in ("scale", "facing", "eyes", "mouth_open", "head_tilt", "tint", "props"):
        if key in base:
            setattr(s, key, base[key])
    s.bob = base.get("bob", 0.0)
    s.rotate = base.get("rotate", 0.0)
    if base.get("walk"):  # 歩き: 脚と腕を交互に振る
        ph = math.sin(t * 9.0)
        pose = dict(pose)
        pose["legs"] = 6 + 22 * abs(ph)
        pose["la"] = (14 + 16 * ph, 10)
        pose["ra"] = (14 - 16 * ph, 10)
        s.bob += -abs(ph) * 5
    s.pose = pose
    return s


# ---- 1フレームの描画 ----------------------------------------------------

_CTX: dict = {}


def _vignette_mask(strength):
    y, x = np.mgrid[0:H, 0:W]
    d = np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2)
    m = 1 - strength * np.clip(d - 0.45, 0, 1) ** 1.6
    return Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).convert("RGB")


def render_frame(i: int) -> bytes:
    cut: Cut = _CTX["cut"]
    cast: dict[str, CharacterDesign] = _CTX["cast"]
    t_local = i / FPS
    t = t_local + cut.offset
    if cut.frames:
        stage = _anim_frame(cut, t)
    elif cut.stills:
        stage = _still_at(cut, t).copy()
    else:
        stage = _CTX["bg2x"].copy()
    d = ImageDraw.Draw(stage)

    if cut.snow and cut.snow.get("back"):
        draw_snow(d, t, SS, **{k: v for k, v in cut.snow.items() if k != "back"})

    for fx in cut.stage_fx:
        if getattr(fx, "layer", "back") == "back":
            fx(d, t, cut)

    line = cut.line_at(t)
    # 奥(y が小さい)から順に描く
    states = []
    for name, track in cut.actors.items():
        s = actor_state(track, t)
        if line and line.speaker and line.speaker.split("(")[0] == name.split("(")[0] and line.start <= t < line.end:
            ph = int(t * 11 + hash(name) % 5)
            s.mouth_open = [0.9, 0.3, 0.7, 0.0, 1.0, 0.4][ph % 6]
        s.bob += math.sin(t * 2.1 + hash(name) % 7) * 1.6
        states.append((name, s))
    for name, s in sorted(states, key=lambda p: p[1].y):
        if abs(getattr(s, "rotate", 0)) > 0.5:
            _draw_rotated(stage, cast[name], s)
            d = ImageDraw.Draw(stage)
        else:
            draw_character(d, cast[name], s, SS)

    for fx in cut.stage_fx:
        if getattr(fx, "layer", "back") == "front":
            fx(d, t, cut)
    if cut.snow and not cut.snow.get("back"):
        draw_snow(d, t, SS, **{k: v for k, v in cut.snow.items() if k != "back"})

    # カメラ(ズーム・パン・手ぶれ)
    (z0, x0, y0), (z1, x1, y1) = cut.cam
    u = smooth(t / (cut.cam_dur or cut.dur)) if cut.dur else 0
    z = z0 + (z1 - z0) * u
    cx = x0 + (x1 - x0) * u
    cy = y0 + (y1 - y0) * u
    for (a, b, amp) in cut.shake:
        if a <= t < b:
            fall = 1 - (t - a) / (b - a)
            cx += math.sin(t * 73) * amp * fall
            cy += math.cos(t * 61) * amp * fall
    hw, hh = W / (2 * z), H / (2 * z)
    cx = min(max(cx, hw), W - hw)
    cy = min(max(cy, hh), H - hh)
    box = ((cx - hw) * SS, (cy - hh) * SS, (cx + hw) * SS, (cy + hh) * SS)
    img = stage.resize((W, H), Image.BOX, box=box)
    cut._cam = (cx - hw, cy - hh, z)  # post_fx がステージ座標→画面座標の変換に使う

    if cut.vignette:
        img = ImageChops.multiply(img, _CTX["vig"])

    fd = ImageDraw.Draw(img)
    for fx in cut.post_fx:
        fx(img, fd, t, cut)
    if cut.time_card:
        draw_time_card(fd, cut.time_card)
    if line and line.start <= t < line.end + min(line.pause, 0.15):
        tag = None
        if line.speaker and line.show_tag:
            tag = line.speaker.split("(")[0]
        design = cast.get((line.speaker or "").split("(")[0])
        draw_subtitle(fd, line.text, speaker=tag, tag_color=design.tag_color() if design else (210, 210, 210),
                      color=line.color or (255, 255, 255))

    if cut.memory:
        img = _memory_filter(img)
        fd = ImageDraw.Draw(img)
        for fx in getattr(cut, "memory_fx", []):
            fx(img, fd, t, cut)
    # フラッシュ・フェード(フラッシュ・フェードはこのカット自身の時刻で計算)
    tl = t_local
    for (ft, fdur) in cut.flash:
        if ft <= tl < ft + fdur:
            img = Image.blend(img, Image.new("RGB", (W, H), (255, 255, 255)), 1 - (tl - ft) / fdur)
    k = 1.0
    if cut.fade_in and tl < cut.fade_in:
        k = tl / cut.fade_in
    if cut.fade_out and tl > cut.dur - cut.fade_out:
        k = min(k, (cut.dur - tl) / cut.fade_out)
    if k < 1:
        img = Image.blend(Image.new("RGB", (W, H)), img, max(0, k))
    return img.tobytes()


def _anim_frame(cut, t):
    d, fps, n, *rest = cut.frames
    i0 = rest[0] if rest else 0          # 回想: 元カットの途中(i0 枚目)から使う
    i = max(0, min(n - 1, i0 + int(t * fps)))
    im = Image.open(f"{d}/{i:05d}.png").convert("RGB")
    return im.resize((W * SS, H * SS), Image.BICUBIC)


def _still_at(cut, t):
    cur = cut.stills[0]
    for st in cut.stills:
        if st[0] <= t:
            cur = st
    _, path, alt, spk = cur
    if alt and spk:
        line = cut.line_at(t)
        if line and line.speaker and line.speaker.split("(")[0] == spk and line.voiced is not None \
                and line.start <= t < line.end:
            ph = int(t * 11 + sum(map(ord, spk)) % 5)
            if [0.9, 0.3, 0.7, 0.0, 1.0, 0.4][ph % 6] > 0.5:
                path = alt
    return _CTX["stills"][path]


def to_screen(cut, x, y):
    """ステージ座標 → 現在のフレームの画面座標(post_fx 用)。"""
    ox, oy, z = cut._cam
    return (x - ox) * z, (y - oy) * z, z


def _draw_rotated(stage: Image.Image, design, s):
    """横たわる等の回転したキャラ: 透明レイヤーに描いて足元を中心に回す。"""
    size = int(900 * s.scale * SS)
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    s2 = ActorState(**{**s.__dict__})
    s2.x, s2.y = size / 2 / SS, size / 2 / SS
    s2.rotate = 0
    draw_character(ld, design, s2, SS)
    layer = layer.rotate(s.rotate, resample=Image.BICUBIC, center=(size / 2, size / 2))
    stage.paste(layer, (int(s.x * SS - size / 2), int(s.y * SS - size / 2)), layer)


def _memory_filter(img: Image.Image) -> Image.Image:
    a = np.asarray(img).astype(np.float32)
    g = a.mean(axis=2, keepdims=True)
    a = a * 0.45 + g * 0.55
    a = a * np.array([1.04, 0.98, 0.9]) * 0.92 + 8
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(out)
    d.rectangle([14, 14, W - 14, H - 14], outline=(235, 230, 215), width=10)
    return out


# ---- 書き出し -----------------------------------------------------------

def _init(cut, cast):
    _CTX["cut"] = cut
    _CTX["cast"] = cast
    bg = load_background(cut.bg, cut.tone)
    _CTX["bg2x"] = bg.resize((W * SS, H * SS), Image.BICUBIC)
    _CTX["stills"] = {}
    for _, path, alt, _ in cut.stills:
        for p in (path, alt):
            if p and p not in _CTX["stills"]:
                _CTX["stills"][p] = Image.open(p).convert("RGB").resize((W * SS, H * SS), Image.LANCZOS)
    _CTX["vig"] = _vignette_mask(cut.vignette)


def build_audio(cut: Cut, path: Path, voice_dir: Path | None = None):
    tr = sound.Track(cut.dur)
    if cut.ambience == "room":
        tr.add(sound.room(cut.dur + 0.5, seed=len(cut.name)), 0)
    elif cut.ambience == "wind":
        tr.add(sound.wind(cut.dur + 0.5, seed=len(cut.name)), 0)
    elif cut.ambience == "school":
        tr.add(sound.school(cut.dur + 0.5, seed=len(cut.name)), 0)
    elif cut.ambience == "factory":
        tr.add(sound.ambience_factory(cut.dur + 0.5, seed=len(cut.name)), 0)
    if cut.drone:
        tr.add(sound.drone(cut.dur), 0)
    for (at, name, gain) in cut.sfx:
        if at - cut.offset >= 0:
            tr.add(sound.SFX[name](), at - cut.offset, gain)
    for ln in cut.lines:
        if ln.audio is not None and ln.start - cut.offset >= 0:
            tr.add(np.asarray(ln.audio), ln.start - cut.offset, 1.0)
    tr.write(path)


def render_cut(cut: Cut, cast: dict, out_dir: Path, workers: int = 4, preview_frames: list[float] | None = None) -> Path:
    cut.layout()
    out_dir.mkdir(parents=True, exist_ok=True)
    n = int(round(cut.dur * FPS))
    _init(cut, cast)

    if preview_frames is not None:  # 静止画チェック用
        for ts in preview_frames:
            fi = min(n - 1, int(ts * FPS))
            Image.frombytes("RGB", (W, H), render_frame(fi)).save(out_dir / f"{cut.name}_{ts:05.2f}.png")
        return out_dir

    wav = out_dir / f"{cut.name}.wav"
    build_audio(cut, wav)
    mp4 = out_dir / f"{cut.name}.mp4"
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-i", str(wav), "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-shortest", str(mp4)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    ctx = mp.get_context("fork")
    with ctx.Pool(workers) as pool:
        for buf in pool.imap(render_frame, range(n), chunksize=4):
            proc.stdin.write(buf)
    proc.stdin.close()
    proc.wait()
    return mp4


def _nb_frames(mp4: Path) -> int:
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets",
                        "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", str(mp4)],
                       capture_output=True, text=True, check=True).stdout
    return int(o.strip())


def concat(mp4s: list[Path], out: Path):
    """映像は -c copy で結合し、音声はカットごとの WAV を「そのカットの映像の長さ」ちょうどに
    切り詰め/無音で埋めてから1本につなぎ、最後に1回だけ AAC に変換する。
    (カット MP4 をそのまま concat すると AAC の前後パディングがカットごとに数十 ms ずつ溜まり、
     後半ほど口と声がズレるため)"""
    lst = out.with_suffix(".txt")
    lst.write_text("".join(f"file '{p.resolve()}'\n" for p in mp4s))
    # 映像: concat デマルチプレクサ(-c copy)はカットの長さを音声側に合わせてしまい、
    # タイムスタンプが少しずつ後ろへずれる。各カットを1コマずつ取り出して1本の
    # エンコーダに流し込み、30fps 固定・コマ数そのままで作り直す。
    vid = out.with_name(out.stem + "_v.mp4")
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{W}x{H}",
                            "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                            "-pix_fmt", "yuv420p", str(vid)], stdin=subprocess.PIPE)
    fsize = W * H * 3 // 2
    for p in mp4s:
        n = _nb_frames(p)
        dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(p), "-an", "-f", "rawvideo", "-pix_fmt", "yuv420p",
                                "-fps_mode", "passthrough", "-"], stdout=subprocess.PIPE)
        got = 0
        while True:
            buf = dec.stdout.read(fsize)
            if len(buf) < fsize:
                break
            if got < n:
                enc.stdin.write(buf)
                last = buf
            got += 1
        dec.wait()
        for _ in range(n - got):  # 足りなければ最後のコマで埋める(コマ数を必ず合わせる)
            enc.stdin.write(last)
    enc.stdin.close()
    enc.wait()
    parts, total = [], 0
    for p in mp4s:
        n = _nb_frames(p)
        ns = round(n * sound.SR / FPS)
        x = _read_wav(p.with_suffix(".wav"))
        if len(x) >= ns:
            x = x[:ns]
        else:
            x = np.concatenate([x, np.zeros((ns - len(x),) + x.shape[1:], x.dtype)])
        parts.append(x)
        total += n
    wav = out.with_name(out.stem + "_a.wav")
    _write_wav(wav, np.concatenate(parts))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(vid), "-i", str(wav), "-map", "0:v", "-map", "1:a",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", f"{total / FPS:.6f}", str(out)], check=True)
    vid.unlink()
    wav.unlink()
    return out


def _read_wav(path: Path) -> np.ndarray:
    import wave
    with wave.open(str(path)) as w:
        assert w.getframerate() == sound.SR and w.getsampwidth() == 2, path
        ch = w.getnchannels()
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16)
    return x.reshape(-1, ch)


def _write_wav(path: Path, x: np.ndarray):
    import wave
    with wave.open(str(path), "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(sound.SR)
        w.writeframes(np.ascontiguousarray(x, np.int16).tobytes())
