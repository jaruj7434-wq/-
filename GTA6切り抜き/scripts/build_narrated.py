#!/usr/bin/env python3
"""日本語ナレーション付きショートを作る。

使い方: python3 -I scripts/build_narrated.py <config.json> <元動画.mp4> <出力ディレクトリ>

config の segments は、ナレーション1文ごとに:
  narr: ナレーション音声ファイル(config からの相対パス可)
  clips: [[開始, 終了], ...]  映像の候補区間。ナレーションの長さに合わせて各区間を均等に使う
  game_audio: true/false  元動画の音(ゲーム音)を小さく残すか(元のナレーションが入る区間は false)
  x, free_crop, l1, l2: build_clip.py と同じ(クロップ位置・テロップ)
全体: narr_speed(ナレーションの速さ倍率), gap(文の間の秒数), game_vol(ゲーム音の音量)
"""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_clip import render, run  # noqa: E402


def dur(path):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]).stdout)


def build(cfg, cfg_dir, src, outdir):
    tmp = tempfile.mkdtemp()
    sw, sh = map(int, run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=width,height", "-of", "csv=p=0", src]).stdout.strip().split(","))
    ch = cfg.get("crop_h", sh)
    speed = cfg.get("narr_speed", 1.0)
    gap = cfg.get("gap", 0.15)
    gvol = cfg.get("game_vol", 0.12)
    parts, times, t = [], [], 0.0
    for i, s in enumerate(cfg["segments"]):
        narr = os.path.join(cfg_dir, s["narr"])
        # ナレーションの前後の無音を詰め、速さを調整
        nw = os.path.join(tmp, f"n{i:02d}.wav")
        # narr_start: ナレーション音声の途中から使う(読み間違えた冒頭を切るときなど)
        # narr_end: ナレーション音声をここ(元音声の秒)で打ち切る(読み間違えた末尾を切るとき)
        cut = ["-t", str(s["narr_end"] - s.get("narr_start", 0))] if s.get("narr_end") else []
        run(["ffmpeg", "-v", "error", "-y", "-ss", str(s.get("narr_start", 0))] + cut + ["-i", narr, "-af",
             "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
             "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
             f"atempo={speed},aresample=48000", "-ac", "2", nw])
        d = round((dur(nw) + gap + s.get("hold", 0)) * 30) / 30  # hold: 短い文の後に映像を少し長く見せる
        clips = s["clips"]
        each = d / len(clips)
        vparts = []
        for j, clip in enumerate(clips):
            # clip: [開始, 終了] または [開始, 終了, 速度(0.5=1/2スロー), 拡大率(1.4=1.4倍ズーム)]
            c0, c1 = clip[0], clip[1]
            spd = clip[2] if len(clip) > 2 else 1.0
            zm = clip[3] if len(clip) > 3 else 1.0
            ln = min(each, (c1 - c0) / spd) if j < len(clips) - 1 else d - each * (len(clips) - 1)
            vp = os.path.join(tmp, f"v{i:02d}_{j}.mkv")
            vol = gvol if s.get("game_audio", True) else 0
            vf = f"setpts=PTS/{spd}," if spd != 1.0 else ""
            # pre_crop: [x, y, w, h] 配信のワイプ(顔出し枠)や透かしを除くため、先に切り取って元サイズに戻す
            if cfg.get("pre_crop"):
                px, py, pw, ph = cfg["pre_crop"]
                vf += f"crop={pw}:{ph}:{px}:{py},scale={sw}:{sh}:flags=lanczos,"
            if zm != 1.0:
                vf += f"crop=iw/{zm}:ih/{zm},scale={sw}:{sh}:flags=lanczos,"
            run(["ffmpeg", "-v", "error", "-y", "-ss", f"{c0:.3f}", "-t", f"{ln * spd:.4f}", "-i", src,
                 "-vf", vf + f"fps=30,format=yuv420p,tpad=stop_mode=clone:stop_duration={ln:.3f},trim=0:{ln:.4f}",
                 "-af", f"atempo={max(0.5, spd)},volume={vol},aresample=48000,apad,atrim=0:{ln:.4f},afade=t=in:d=0.05,"
                        f"afade=t=out:st={max(0, ln-0.08):.4f}:d=0.08",
                 "-ac", "2", "-c:v", "libx264", "-crf", "16", "-preset", "fast", "-c:a", "pcm_s16le", vp])
            vparts.append(vp)
        lst = os.path.join(tmp, f"l{i:02d}.txt")
        with open(lst, "w") as f:
            f.writelines(f"file '{p}'\n" for p in vparts)
        vcat = os.path.join(tmp, f"vc{i:02d}.mkv")
        run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", vcat])
        # ゲーム音 + ナレーション(先頭から)を合成し、長さを d に揃える
        p = os.path.join(tmp, f"seg{i:02d}.mkv")
        run(["ffmpeg", "-v", "error", "-y", "-i", vcat, "-i", nw, "-filter_complex",
             f"[0:a][1:a]amix=inputs=2:duration=first:normalize=0,atrim=0:{d:.4f}[a]",
             "-map", "0:v", "-map", "[a]", "-t", f"{d:.4f}", "-c:v", "copy", "-c:a", "pcm_s16le", p])
        parts.append(p)
        times.append((t, t + d, s.get("x", cfg.get("x", 0.5)), s.get("free_crop", False)))
        print(f"seg{i:02d}: {d:.2f}s  clips={clips}")
        t += d
    lst = os.path.join(tmp, "list.txt")
    with open(lst, "w") as f:
        f.writelines(f"file '{p}'\n" for p in parts)
    master = os.path.join(tmp, "master.mkv")
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", master])
    render(cfg, master, times, t, sw, ch, tmp, outdir)


if __name__ == "__main__":
    cfg_path = os.path.abspath(sys.argv[1])
    with open(cfg_path, encoding="utf-8") as f:
        cfg = json.load(f)
    build(cfg, os.path.dirname(cfg_path), os.path.abspath(sys.argv[2]), os.path.abspath(sys.argv[3]))
