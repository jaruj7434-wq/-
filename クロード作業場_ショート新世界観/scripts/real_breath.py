"""第3話でHiggsfieldから作った本物の息づかい（走る・落ち着く・驚く）を、各話の場面に並べる共通処理"""
import os, wave
import numpy as np

SR = 44100
BREATH_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "projects", "20261113_逃走POV_第3話", "assets", "audio")


def available():
    return os.path.exists(os.path.join(BREATH_DIR, "bre_run.wav"))


def _load(path):
    with wave.open(path) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32767
        if w.getnchannels() == 2: a = a.reshape(-1, 2).mean(1)
    a = a - np.convolve(a, np.ones(400) / 400, mode="same")
    return a / (np.abs(a).max() + 1e-9)


def _env(a, win=0.02):
    w = int(win * SR); return np.sqrt(np.convolve(a * a, np.ones(w) / w, mode="same"))


def _peaks(a, min_gap=0.5, thr=0.35):
    e = _env(a); out = []; gap = int(min_gap * SR); top = e.max()
    taken = np.zeros(len(e), bool)
    for k in np.argsort(-e):
        if e[k] < thr * top: break
        if taken[max(0, k - gap):k + gap].any(): continue
        taken[k] = True; out.append(k)
    return out


def build(n, runs=(), calms=(), gasps=(), events=(), relief=None, zeros=(), seed=21):
    """runs/calms: [(t0,t1,gain)]、gasps: [t]、events: 跳ぶ・しゃがむ時刻、relief: ほっとする時刻、zeros: 息を消す区間"""
    run_a = _load(os.path.join(BREATH_DIR, "bre_run.wav"))
    calm = _load(os.path.join(BREATH_DIR, "bre_calm.wav"))
    react = _load(os.path.join(BREATH_DIR, "bre_react.wav"))
    rb = np.random.default_rng(seed)
    br = np.zeros(n)

    def put(t0, sig, g, fade=0.03):
        i = int(t0 * SR); j = min(n, i + len(sig))
        if i < 0 or i >= n: return
        s = sig[: j - i].copy(); f = int(fade * SR)
        if len(s) > 2 * f: s[:f] *= np.linspace(0, 1, f); s[-f:] *= np.linspace(1, 0, f)
        br[i:j] += s * g

    def loop(src, t0, t1, g):
        t = t0; xf = 0.25
        while t < t1:
            L = min(rb.uniform(2.5, 4.0), t1 - t + xf)
            st = rb.uniform(0, max(0.01, len(src) / SR - L))
            put(t, src[int(st * SR): int((st + L) * SR)], g, xf)
            t += L - xf

    segs = [react[max(0, k - int(0.12 * SR)): k + int(0.5 * SR)] for k in _peaks(react)]
    gs = segs[:3] or [react[:int(0.6 * SR)]]
    grunts = segs[3:] or segs
    calm6 = calm[: int(min(len(calm), 6 * SR))]
    for t0, t1, g in runs: loop(run_a, t0, t1, g)
    for t0, t1, g in calms: loop(calm6, t0, t1, g)
    for i, t in enumerate(gasps): put(t, gs[i % len(gs)], 1.0)
    for i, et in enumerate(events):
        a0, a1 = int((et - 0.25) * SR), int((et + 0.25) * SR); br[max(0, a0):a1] *= 0.5
        put(et - 0.12, grunts[i % len(grunts)], 0.85)
    if relief is not None:
        put(relief, calm[int(max(0, len(calm) - 4.5 * SR)):], 0.9, 0.2)
    for t0, t1 in zeros: br[int(t0 * SR): int(t1 * SR)] = 0
    # 音量の波をならす
    k = int(0.08 * SR)
    env = np.sqrt(np.convolve(br ** 2, np.ones(k) / k, mode="same")) + 1e-6
    target = np.percentile(env[env > 1e-4], 75) if (env > 1e-4).any() else 1.0
    gain = np.clip((env / target) ** -0.55, 0.6, 3.5)
    gain[env < target * 0.05] = 1.0
    return br * gain
