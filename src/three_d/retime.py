"""描き終わった 3D アニメのコマを、新しいセリフのタイミングに合わせて並べ直す(描き直さずに済ませる)。

声を差し替えるとカットの長さとセリフの位置が変わる。口が映らないカット(手元・引き・ナレーションだけ)は、
古い anim.json と新しい anim.json のセリフの始め・終わりを区切りにして時間を区分的に伸び縮みさせ、
古いコマを新しいコマ番号へ写す。古いコマは <anim>_old/<カット> に移す。

使い方: python3 src/three_d/retime.py 古いanim.json 新しいanim.json カット,カット,...
"""
import json
import os
import shutil
import sys


def anchors(old, new):
    a = [(0.0, 0.0)]
    for lo, ln in zip(old["lines"], new["lines"]):
        a += [(ln["start"], lo["start"]), (ln["end"], lo["end"])]
    if len(old["segments"]) == len(new["segments"]):
        a += [(sn["t"], so["t"]) for so, sn in zip(old["segments"], new["segments"])]
    a.append((new["dur"], old["dur"]))
    a = sorted(set(a))
    out = [a[0]]
    for t, s in a[1:]:   # 単調に増えるものだけ残す
        if t > out[-1][0] and s >= out[-1][1]:
            out.append((t, s))
    return out


def remap(t, a):
    for (t0, s0), (t1, s1) in zip(a, a[1:]):
        if t <= t1:
            return s0 + (s1 - s0) * (t - t0) / (t1 - t0)
    return a[-1][1]


def main():
    old = {c["name"]: c for c in json.load(open(sys.argv[1]))["cuts"]}
    cfg = json.load(open(sys.argv[2]))
    fps = cfg["fps"]
    root = os.path.join(os.path.dirname(os.path.abspath(sys.argv[2])), "anim")
    for name in sys.argv[3].split(","):
        new = next(c for c in cfg["cuts"] if c["name"] == name)
        o = old[name]
        assert len(o["lines"]) == len(new["lines"]), name
        src = os.path.join(root + "_old", name)
        dst = os.path.join(root, name)
        if not os.path.exists(src):
            os.makedirs(root + "_old", exist_ok=True)
            shutil.move(dst, src)
        shutil.rmtree(dst, ignore_errors=True)
        os.makedirs(dst)
        n_old = len([f for f in os.listdir(src) if f.endswith(".png")])
        n = int(round(new["dur"] * fps))
        a = anchors(o, new)
        for f in range(n):
            g = min(n_old - 1, max(0, int(round(remap(f / fps, a) * fps))))
            os.link(os.path.join(src, f"{g:05d}.png"), os.path.join(dst, f"{f:05d}.png"))
        print(f"{name}: {n_old} -> {n} コマ")


if __name__ == "__main__":
    main()
