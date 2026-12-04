#!/usr/bin/env python3
"""参考動画を分析し、カット表とカメラ動きを shots.json に書き出す。

使い方:
    python3 tools/analyze_video.py <動画> <出力先analysisディレクトリ> [--thresh 0.3] [--min-len 0.25]

出力:
    shots.json        カットごとの時刻・カメラ動き(パン/ティルト/ズーム/回転)
    frames/cut_XXX.png 各カットの先頭・中央・末尾を並べた画像
    frames/cuts_sheet_NN.png カット一覧のコンタクトシート
"""
import argparse
import json
import math
import os
import subprocess

import cv2
import numpy as np


def detect_cuts(path, thresh):
    """ffmpeg の scene スコアでカットの切り替わり時刻を検出する。"""
    cmd = ["ffmpeg", "-hide_banner", "-i", path, "-vf",
           f"select='gt(scene,{thresh})',showinfo", "-an", "-f", "null", "-"]
    out = subprocess.run(cmd, capture_output=True, text=True).stderr
    times = []
    for line in out.splitlines():
        if "pts_time:" in line:
            t = line.split("pts_time:")[1].split()[0]
            times.append(float(t))
    return times


def merge_short(bounds, min_len):
    """短すぎるカット(フラッシュ等)を前のカットに統合する。"""
    merged = [bounds[0]]
    for b in bounds[1:]:
        if b - merged[-1] < min_len:
            continue
        merged.append(b)
    return merged


def global_motion(prev, cur):
    """2フレーム間のカメラ動き(相似変換)を推定する。"""
    pts = cv2.goodFeaturesToTrack(prev, maxCorners=300, qualityLevel=0.01, minDistance=8)
    if pts is None or len(pts) < 10:
        return None
    nxt, st, _ = cv2.calcOpticalFlowPyrLK(prev, cur, pts, None)
    good0 = pts[st.flatten() == 1]
    good1 = nxt[st.flatten() == 1]
    if len(good0) < 10:
        return None
    m, inl = cv2.estimateAffinePartial2D(good0, good1, method=cv2.RANSAC,
                                         ransacReprojThreshold=2.0)
    if m is None:
        return None
    scale = math.hypot(m[0, 0], m[1, 0])
    rot = math.degrees(math.atan2(m[1, 0], m[0, 0]))
    ratio = float(inl.sum()) / len(inl) if inl is not None else 0.0
    return {"dx": float(m[0, 2]), "dy": float(m[1, 2]), "scale": scale,
            "rot": rot, "inlier": ratio}


def classify(total, w, h, dur):
    """累積動きから人が読めるカメラワーク名を付ける。"""
    labels = []
    # 背景が右→左へ流れる = カメラは右へパン
    px = total["dx"] / w
    py = total["dy"] / h
    z = total["zoom"]
    if abs(px) > 0.08:
        labels.append("パン右" if px < 0 else "パン左")
    if abs(py) > 0.08:
        labels.append("ティルト下" if py < 0 else "ティルト上")
    if z > 1.08:
        labels.append("ズームイン/ドリーイン")
    elif z < 0.93:
        labels.append("ズームアウト/ドリーアウト")
    if abs(total["rot"]) > 4:
        labels.append("ロール(回転)")
    if total["shake"] > 2.5:
        labels.append("揺れ(手持ち/衝撃)")
    if not labels:
        labels.append("フィックス")
    return labels


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("outdir")
    ap.add_argument("--thresh", type=float, default=0.3)
    ap.add_argument("--min-len", type=float, default=0.25)
    args = ap.parse_args()

    framedir = os.path.join(args.outdir, "frames")
    os.makedirs(framedir, exist_ok=True)

    cap = cv2.VideoCapture(args.video)
    fps = cap.get(cv2.CAP_PROP_FPS)
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    dur = n / fps

    bounds = merge_short([0.0] + detect_cuts(args.video, args.thresh), args.min_len)
    bounds.append(dur)

    # 全フレームを一度だけ読み、カットごとに動きを積算する
    frames_gray = []
    frames_small = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        g = cv2.cvtColor(cv2.resize(f, (w // 2, h // 2)), cv2.COLOR_BGR2GRAY)
        frames_gray.append(g)
        frames_small.append(cv2.resize(f, (w // 2, h // 2)))
    cap.release()
    n = len(frames_gray)

    shots = []
    thumbs = []
    for i in range(len(bounds) - 1):
        s, e = bounds[i], bounds[i + 1]
        fs, fe = int(round(s * fps)), min(int(round(e * fps)), n)
        if fe - fs < 1:
            continue
        per_frame = []
        tot = {"dx": 0.0, "dy": 0.0, "zoom": 1.0, "rot": 0.0}
        jitter = []
        for k in range(fs + 1, fe):
            mo = global_motion(frames_gray[k - 1], frames_gray[k])
            if mo is None or mo["inlier"] < 0.3:
                per_frame.append(None)
                continue
            # 半分の解像度で計算しているので元解像度に戻す
            dx, dy = mo["dx"] * 2, mo["dy"] * 2
            tot["dx"] += dx
            tot["dy"] += dy
            tot["zoom"] *= mo["scale"]
            tot["rot"] += mo["rot"]
            per_frame.append([round(dx, 2), round(dy, 2),
                              round(mo["scale"], 4), round(mo["rot"], 3)])
            jitter.append((dx, dy))
        if len(jitter) > 3:
            j = np.array(jitter)
            shake = float(np.mean(np.abs(np.diff(j, axis=0))))
        else:
            shake = 0.0
        tot["shake"] = shake
        valid = sum(1 for p in per_frame if p is not None)
        idx = len(shots) + 1
        shot = {
            "id": idx,
            "start": round(s, 3),
            "end": round(e, 3),
            "duration": round(e - s, 3),
            "frames": [fs, fe],
            "camera": {
                "labels": classify(tot, w, h, e - s),
                "total_dx_px": round(tot["dx"], 1),
                "total_dy_px": round(tot["dy"], 1),
                "total_zoom": round(tot["zoom"], 3),
                "total_rot_deg": round(tot["rot"], 2),
                "shake": round(shake, 2),
                "tracking_confidence": round(valid / max(1, fe - fs - 1), 2),
            },
            "per_frame_motion": per_frame,
            "content": "",  # 目視で記入する(被写体・動き・構図)
        }
        shots.append(shot)

        # カットごとの先頭/中央/末尾サムネ
        picks = [fs, (fs + fe - 1) // 2, max(fs, fe - 1)]
        row = np.hstack([frames_small[p] for p in picks])
        cv2.putText(row, f"#{idx} {s:.2f}-{e:.2f}s", (6, 22),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
        cv2.imwrite(os.path.join(framedir, f"cut_{idx:03d}.png"), row)
        thumbs.append(row)

    # コンタクトシート(1枚に8カット)
    for p in range(0, len(thumbs), 8):
        sheet = np.vstack(thumbs[p:p + 8])
        cv2.imwrite(os.path.join(framedir, f"cuts_sheet_{p // 8 + 1:02d}.png"), sheet)

    meta = {"source": os.path.basename(args.video), "fps": fps, "width": w,
            "height": h, "duration": round(dur, 3), "frame_count": n,
            "shots": shots}
    with open(os.path.join(args.outdir, "shots.json"), "w") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)

    for sh in shots:
        c = sh["camera"]
        print(f"#{sh['id']:3d} {sh['start']:6.2f}-{sh['end']:6.2f} ({sh['duration']:5.2f}s) "
              f"{'/'.join(c['labels']):30s} dx={c['total_dx_px']:7.1f} dy={c['total_dy_px']:7.1f} "
              f"zoom={c['total_zoom']:.3f} rot={c['total_rot_deg']:6.2f} shake={c['shake']:.2f} "
              f"conf={c['tracking_confidence']}")


if __name__ == "__main__":
    main()
