"""G / P3 に残っている「幹細胞の光(シアンの発光)」を消す(ネズミの研究パートを外したため)。
光る前の G のフレーム(0.85秒)を参照画像にし、各フレームへ位置合わせ(ECC・アフィン)して、
光っている部分だけを参照の組織でぼかし合成して差し替える。
使い方: python3 remove_glow.py 入力.mp4 出力.mp4 参照動画 参照秒 [処理する秒数の上限]"""
import sys, subprocess, cv2, numpy as np
src, dst, refsrc, reft = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
limit = float(sys.argv[5]) if len(sys.argv) > 5 else 1e9
rc = cv2.VideoCapture(refsrc); rc.set(cv2.CAP_PROP_POS_MSEC, reft*1000); _, ref = rc.read()
cap = cv2.VideoCapture(src); fps = cap.get(cv2.CAP_PROP_FPS); w, h = int(cap.get(3)), int(cap.get(4))
p = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{w}x{h}','-r',str(fps),'-i','-',
                      '-c:v','libx264','-crf','12','-pix_fmt','yuv420p',dst], stdin=subprocess.PIPE)
S = 0.25
rg = cv2.cvtColor(cv2.resize(ref, None, fx=S, fy=S), cv2.COLOR_BGR2GRAY).astype(np.float32)
warp = np.eye(2, 3, dtype=np.float32); n = hit = 0
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))
while True:
    ok, f = cap.read()
    if not ok: break
    if n / fps <= limit:
        hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
        m = cv2.inRange(hsv, (78, 25, 120), (102, 255, 255))
        if m.sum() > 0:
            hit += 1
            fg = cv2.cvtColor(cv2.resize(f, None, fx=S, fy=S), cv2.COLOR_BGR2GRAY).astype(np.float32)
            try:
                _, warp = cv2.findTransformECC(rg, fg, warp, cv2.MOTION_AFFINE,
                                               (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-5), None, 5)
            except cv2.error:
                pass
            W = warp.copy(); W[:, 2] /= S
            rw = cv2.warpAffine(ref, W, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            m = cv2.dilate(m, k)
            a = cv2.GaussianBlur(m, (0, 0), 14).astype(np.float32)[..., None] / 255.0
            a = np.clip(a * 1.6, 0, 1)
            f = (f * (1 - a) + rw * a).astype(np.uint8)
    p.stdin.write(f.tobytes()); n += 1
p.stdin.close(); p.wait(); print('frames', n, 'patched', hit)
