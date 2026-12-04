# 効果音ミックス（コンビニ逃走 v1）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
# 使い方: python3 mix_audio.py <timeline.json> <効果音フォルダ> <出力.wav>
# 効果音は Epidemic Sound（Higgsfield 経由で取得、sfx_ids.txt 参照）。音源ファイル自体はリポジトリに入れない。
import json, subprocess, sys
import numpy as np

TL, SFX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SR, DUR = 48000, 495.0
N = int(SR * DUR)
d = json.load(open(TL))
SEGS = d['SEGS']; CUES = d['CUES']
rng = np.random.default_rng(11)
seg = lambda tp: next(s for s in SEGS if s['type'] == tp)

def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SFX}/{name}.mp3', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
NAMES = ['drone', 'tension', 'store', 'chime', 'street', 'steps', 'bike', 'brake', 'crash', 'cat', 'punch', 'box', 'freezer', 'knock',
         'duct', 'roof', 'heart', 'rewind', 'sting', 'bell', 'ending', 'lock', 'whoosh', 'failhit']
S = {n: load(n) for n in NAMES}
# ループ素材は音量をそろえる（RMS -20dBFS）。単発の効果音は元の音量差を生かす
for n in ['drone', 'tension', 'store', 'street', 'steps', 'bike', 'freezer', 'knock', 'duct', 'roof', 'heart', 'ending']:
    x = S[n]; r = float(np.sqrt(np.mean(x[np.abs(x).max(1) > 1e-4] ** 2))); S[n] = (x * (0.1 / max(r, 1e-6))).astype(np.float32)
out = np.zeros((N, 2), np.float32)
db = lambda x: 10 ** (x / 20)

def fade(x, fi=0.02, fo=0.05):
    x = x.copy(); n = len(x); a, b = min(n, int(fi * SR)), min(n, int(fo * SR))
    if a: x[:a] *= np.linspace(0, 1, a)[:, None]
    if b: x[n - b:] *= np.linspace(1, 0, b)[:, None]
    return x
def cut(name, a, b): return fade(S[name][int(a * SR):int(b * SR)])
def resample(x, r):  # r>1 で高く・短く
    n = int(len(x) / r); idx = np.arange(n) * r
    return np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1).astype(np.float32)
def place(x, t, g=0.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    if i < 0: x = x[-i:]; i = 0
    x = x[:N - i] * db(g)
    if pan: x = x * np.array([1 - max(0, pan), 1 + min(0, pan)], np.float32)
    out[i:i + len(x)] += x
def loop(name, n, xf=0.6, start=0.0):
    s = S[name][int(start * SR):]; k = int(xf * SR); res = s.copy()
    while len(res) < n:
        a = res[-k:] * np.linspace(1, 0, k)[:, None] + s[:k] * np.linspace(0, 1, k)[:, None]
        res = np.concatenate([res[:-k], a, s[k:]])
    return res[:n]
def bed(name, keys, start=0.0):
    """keys: [(時刻, dB), ...]  dB<=-90 は無音。区間外は無音。"""
    t0, t1 = keys[0][0], keys[-1][0]
    x = loop(name, int((t1 - t0) * SR) + 1, start=start)
    tk = np.array([k[0] for k in keys]); gk = np.array([db(k[1]) if k[1] > -90 else 0 for k in keys])
    env = np.interp(t0 + np.arange(len(x)) / SR, tk, gk).astype(np.float32)
    place(x * env[:, None], t0)
def onset(name, pre=0.02, length=0.6, nth=0):
    """素材の中の nth 番目の大きなアタックを切り出す"""
    x = S[name]; a = np.abs(x).max(1); k = int(0.01 * SR)
    e = np.array([a[i:i + k].max() for i in range(0, len(a) - k, k)]); thr = e.max() * 0.45
    hits = [i for i in range(1, len(e)) if e[i] > thr and e[i - 1] <= thr]
    i = hits[min(nth, len(hits) - 1)] * k / SR
    return cut(name, max(0, i - pre), i + length)
OFF = -95

# ===================== 環境音 =====================
# 店内（入店〜脱出 / 戻ってくる / 最後）
bed('store', [(0, -40), (0.6, -21), (28, -21), (29.5, -26), (31.2, OFF)])
bed('store', [(210, OFF), (210.8, -19), (224.6, -20), (225.3, OFF)], start=20)
bed('store', [(253, OFF), (253.4, -23), (254.6, -25), (255.2, OFF)], start=40)
bed('store', [(466, OFF), (467, -25), (493, -25), (495, OFF)], start=60)
# 住宅街〜公園
bed('street', [(31, OFF), (31.4, -20), (209.5, -20), (210.2, OFF)])
# 倉庫（低いうなり）
bed('freezer', [(225, OFF), (225.5, -30), (248.6, -30), (249, OFF)], start=10)
# 冷蔵庫
bed('freezer', [(255, OFF), (255.4, -15), (284.5, -15), (286, -20), (304.5, -22), (305.1, OFF)])
# トイレ〜換気口
bed('duct', [(345, OFF), (346, -24), (369, -20), (370.1, OFF)], start=40)
# ダクト
bed('duct', [(370, OFF), (370.6, -13), (394, -13), (395.1, OFF)])
# 屋上
bed('roof', [(395, OFF), (395.5, -15), (450, -16), (456, -20), (460.9, -20), (461.05, OFF)])

# ===================== 音楽 =====================
# 不穏なドローン（全編の下地）
bed('drone', [(0, OFF), (3, -30), (19, -27), (26.6, -20), (29, -24), (31, -28), (209, -28), (210, -22), (225, -22), (247, -18), (248.9, -18), (249.05, OFF)])
bed('drone', [(253.2, OFF), (254, -26), (283, -24), (305, -26), (325, -22), (345, -24), (395, -26), (450, -26), (456, -18), (460.9, -16), (461.05, OFF)], start=60)
# 追跡中の緊張（走る・漕ぐ・逃げる）
bed('tension', [(29, OFF), (29.3, -18), (33, -21), (100, -21), (102.5, -19), (169, -19), (170, -14), (209, -14), (210.5, OFF)])
bed('tension', [(285, OFF), (285.3, -15), (304, -15), (306, -14), (322.5, -14), (323.6, OFF)], start=20)
bed('tension', [(388.6, OFF), (389, -14), (394.5, -16), (395.5, -19), (450, -18), (451.5, OFF)], start=35)
# 心臓の音（隠れている間・息を殺している間）
bed('heart', [(19.5, OFF), (22, -26), (26.6, -20), (29.2, OFF)])
bed('heart', [(228, OFF), (229, -18), (243, -12), (247.4, -8), (248.9, OFF)], start=5)
bed('heart', [(326, OFF), (327, -20), (343, -16), (345.5, OFF)], start=15)
bed('heart', [(451, OFF), (452, -20), (457.4, -12), (459.2, OFF)], start=25)
# エンディング（クールダウン〜結果画面）
x = loop('ending', int(29 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 2, 26, 29], [0, db(-14), db(-14), 0]).astype(np.float32); place(x * env[:, None], 466)

# ===================== 店内 =====================
place(cut('chime', 0, 4.5), 0.4, -10)              # 入店チャイム
place(cut('bell', 0, 6), 8.4, -16)                 # 『いらっしゃいませ』
place(cut('chime', 0, 3.5), 29.9, -12)             # 飛び出す
place(cut('chime', 0, 3.5), 210.4, -13)            # 戻ってくる
place(cut('chime', 0, 3.5), 253.2, -14)

# ===================== 足音（走っている区間） =====================
def run_steps(t0, t1, g, rate=1.0):
    x = loop('steps', int((t1 - t0) * SR / rate) + SR)
    if rate != 1.0: x = resample(x, rate)
    x = x[:int((t1 - t0) * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 0.3, t1 - t0 - 0.3, t1 - t0], [0, 1, 1, 0]).astype(np.float32)
    place(x * env[:, None], t0, g)
run_steps(29.4, 31, -12, 1.1)
run_steps(31.2, 100, -13)
run_steps(209.6, 212, -14)
run_steps(302.5, 305, -13)
run_steps(395.5, 425.5, -14)
# 倉庫：店員の足音「コツ、コツ」
for k, t in enumerate(np.arange(234.6, 243.0, 0.72)): place(resample(onset('steps', length=0.25, nth=k % 4), 0.7), t, -20 + 6 * (t - 234.6) / 8.4, pan=0.4 - 0.5 * (t - 234.6) / 8.4)

# ===================== アクション =====================
WH = [onset('whoosh', length=0.45, nth=k) for k in range(4)]
wh = lambda t, g=-12, pan=0.0: place(WH[int(rng.integers(0, 4))], t, g, pan)
for i, e in enumerate(seg('skater')['ev']): wh(e - 0.2, -13, -0.5 if i % 2 == 0 else 0.5)
for e in seg('tuck')['ev']: wh(e - 0.25, -11); place(resample(onset('steps', length=0.3), 0.85), e + 0.35, -9)
for i, e in enumerate(seg('weave')['ev']): wh(e - 0.25, -11, 0.4 if i % 2 == 0 else -0.4)
for e in seg('star')['ev']: wh(e - 0.25, -12); place(resample(onset('steps', length=0.3), 0.85), e + 0.35, -10)
for r in seg('frontkick')['reps_t']: wh(r + 0.4, -10); place(resample(onset('punch', length=0.4), 0.8), r + 0.6, -8, -0.3)
wh(100.6, -12)

# 自転車
bed('bike', [(101.6, OFF), (102.6, -12), (144.2, -12), (145.4, OFF)])
bed('bike', [(168.6, OFF), (169.6, -12), (189.8, -11), (190.3, OFF)], start=6)
# 上り坂：自転車を降りて押して歩く（足音＋車輪の空転）
for r in seg('crunch')['reps_t']: place(resample(onset('steps', length=0.3, nth=int(r) % 4), 0.75), r + 0.55, -15)
bed('bike', [(145, OFF), (146, -24), (168.5, -24), (169.2, OFF)], start=12)
place(onset('brake', length=1.2), 144.6, -12)
for i, r in enumerate(seg('lunge')['reps_t']):
    wh(r + 0.25, -11, -0.5 if i % 2 == 0 else 0.5)               # ハンドルを切る
    if i in (0, 3): place(cut('cat', 0, 3), r - 0.1, -10, 0.3 if i == 0 else -0.3)
place(onset('brake', length=1.2), 189.8, -10)
place(cut('crash', 0, 1.0), 190.35, -2)
place(onset('punch', length=0.5, nth=1), 190.4, -6)

# ゲージ（連打）：パンチ・アッパー・膝蹴り・サイドキック
PU = [onset('punch', length=0.4, nth=k) for k in range(4)]
def mash(g0, g1, step, gain, pitch=1.0, alt=0.25):
    for k, t in enumerate(np.arange(g0, g1, step)):
        x = PU[k % 4] if pitch == 1.0 else resample(PU[k % 4], pitch)
        place(x, t + rng.uniform(-0.03, 0.03), gain + rng.uniform(-2.5, 1.0), alt if k % 2 else -alt)
mash(192.5, 207.5, 0.31, -9)
place(cut('failhit', 0, 3), 207.4, -10)
for k, t in enumerate(np.arange(287.5, 302.5, 1.25)): place(PU[k % 4], t + 0.2, -14); wh(t + 0.8, -9, rng.uniform(-0.3, 0.3)); place(cut('box', 0, 0.8), t + 1.05, -5, rng.uniform(-0.4, 0.4))  # 持ち上げて投げつける
for k, t in enumerate(np.arange(289, 302.5, 1.7)): place(cut('box', 0, 0.8), t + rng.uniform(0, 0.5), -6 + rng.uniform(-3, 1), rng.uniform(-0.5, 0.5))  # 段ボールが崩れる
mash(307.5, 322.5, 0.42, -11, 0.8, 0.1)
bed('knock', [(306.3, OFF), (306.8, -12), (322.2, -12), (322.6, OFF)])      # 外から押される
place(cut('lock', 0, 1.0), 322.5, -4)                                        # カチッ
for r in seg('stretch')['reps_t']: place(resample(onset('steps', length=0.3, nth=1), 0.8), r + 1.6, -12); place(resample(cut('lock', 0, 0.5), 0.7), r + 1.2, -14)  # 跳んで蓋を叩く
place(cut('crash', 0, 1.0), 340.2, -8)                                       # 蓋が外れる
place(cut('knock', 0, 3.2), 325.6, -9)                                       # コン、コン、コン
bed('knock', [(426.5, OFF), (427.2, -10), (447.2, -10), (447.6, OFF)], start=8)
mash(428, 447.5, 0.5, -9, 0.75, 0.15)
place(cut('crash', 0, 1.0), 447.5, -6); place(cut('lock', 0, 1.0), 447.7, -8)

# 分かれ道：カウントダウンの刻み
for t in np.arange(214, 223.5, 1.0): place(resample(cut('lock', 0, 0.3), 1.6), t, -16)
# 冷蔵庫：扉がガチャガチャ
for t in [283.2, 283.7, 284.3, 284.7]: place(cut('lock', 0, 0.6), t, -8, 0.2)
# 冷蔵庫・ジャンピングジャック：着地
for r in seg('jjack')['reps_t']: place(resample(onset('steps', length=0.2, nth=2), 1.1), r + 0.55, -20)
# ハシゴ・ダクト：金属のきしみ
for r in seg('ladder')['reps_t']: place(cut('duct', 5 + (r % 7), 5.6 + (r % 7)), r + 0.2, -14)
for r in seg('sidelunge')['reps_t']: place(cut('duct', 20 + (r % 9), 21 + (r % 9)), r, -12, -0.3); place(cut('duct', 31 + (r % 9), 32 + (r % 9)), r + 1.1, -12, 0.3)

# ===================== 巻き戻し =====================
place(cut('rewind', 0, 4.2), 249, -6)

# ===================== 怖い瞬間（スティンガー） =====================
STING_SKIP = {'猫！？'}
for c in CUES:
    if c['kind'] == 'danger' and c['big'] not in STING_SKIP: place(cut('sting', 0, 6), c['t0'] - 0.05, -9)
place(cut('bell', 0, 6), 244.6, -12)        # 倉庫『いらっしゃいませ』
place(cut('sting', 0, 5), 246.6, -8)        # つかまれる
place(cut('bell', 0, 6), 333.2, -16)        # 『お客様……？』
place(cut('sting', 0, 5), 170.0, -10)
place(cut('bell', 0, 6), 457.4, -10)        # 最後の『いらっしゃいませ』
place(cut('failhit', 0, 8), 459.3, -3)      # 振り向くと…
place(cut('failhit', 0, 5), 461.0, -9)      # 逃走失敗。

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
