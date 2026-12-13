"""白い背景だけを指定色(ラベンダー #C6B8FB)に置き換える。
使い方: python3 recolor_bg.py <入力mp4> <出力mp4>
- 白っぽく(明るく、色味が少ない)かつ画面の端とつながっている領域だけを「背景」とみなす。
  皮膚や毛の中の白いハイライトは端とつながらないので変わらない。
- 背景は「乗算」で色を付ける: 純白 → 指定色そのまま、背景に落ちた薄い影 → 少し暗いラベンダー。
- 境目は少しぼかしてなじませる。
"""
import sys, subprocess
import cv2, numpy as np

SRC, DST = sys.argv[1], sys.argv[2]
BG = np.array([251, 184, 198], np.float32)   # BGR。ユーザー指定の画像の平均色 (198,184,251) = #C6B8FB
cap = cv2.VideoCapture(SRC)
fps = cap.get(cv2.CAP_PROP_FPS); W = int(cap.get(3)); H = int(cap.get(4))
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}',
                        '-r', f'{fps}', '-i', '-', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', DST],
                       stdin=subprocess.PIPE)
k3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
while True:
    ok, f = cap.read()
    if not ok: break
    mx = f.max(2).astype(np.int16); mn = f.min(2).astype(np.int16)
    # 背景の白は 250 前後。灰色のシャツの明るい所は 185 程度までなので、228 で分ければシャツは変わらない
    whiteish = ((mn > 228) & (mx - mn < 14)).astype(np.uint8)
    whiteish = cv2.morphologyEx(whiteish, cv2.MORPH_OPEN, k3)
    # 画面の端とつながっている白っぽい領域だけを残す
    n, lab = cv2.connectedComponents(whiteish, connectivity=4)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    edge = edge[edge != 0]
    hard = np.isin(lab, edge).astype(np.uint8)
    # 髪の毛のすき間: 細い毛に囲まれた白は端とつながらないので、上の判定だけでは白いまま残る。
    # そこで背景のすぐ近く(45px 以内)では、白っぽさに応じて少しずつ色を付ける(柔らかい切り抜き)。
    # 明るさ 190 以下(シャツの明るい所は 185 程度まで)と、色味の強い画素(肌・毛そのもの)には付けない
    band = cv2.dilate(hard, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (91, 91))).astype(np.float32)
    soft = np.clip((mn - 190) / 40.0, 0, 1) * np.clip((40 - (mx - mn)) / 20.0, 0, 1) * band
    hardf = cv2.GaussianBlur(cv2.dilate(hard, k3).astype(np.float32), (0, 0), 1.5)
    mask = np.maximum(hardf, soft.astype(np.float32))[..., None]
    ff = f.astype(np.float32)
    tinted = ff / 255.0 * BG[None, None, :]
    out = ff * (1 - mask) + tinted * mask
    enc.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
enc.stdin.close(); enc.wait()
