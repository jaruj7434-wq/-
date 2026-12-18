# 効果音ミックス（水族館 v2：海中トンネル→バックヤード→大水槽の上→ペンギンの岩場→干潟→スタジアム→桟橋→灯台）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
# 使い方: python3 mix_audio.py <timeline.json> <効果音フォルダ> <出力.wav>
# 効果音は Epidemic Sound（Higgsfield 経由で取得、効果音フォルダの SOURCES.txt 参照）。音源ファイル自体はリポジトリに入れない。
import os, json, subprocess, sys
import numpy as np

TL, SFX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SR, DUR = 48000, 495.0
N = int(SR * DUR)
d = json.load(open(TL))
SEGS = d['SEGS']; CUES = d['CUES']
rng = np.random.default_rng(11)
seg = lambda tp: next(s for s in SEGS if s['type'] == tp)

ALIAS = {}
def load(name, af=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SFX}/{name}.mp3'] + (['-af', af] if af else []) + ['-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
NAMES = ['pump', 'crack', 'shatter', 'flood', 'alarm', 'wade', 'steps', 'shutter', 'machine', 'metal', 'bigsplash', 'sea', 'wood', 'wavecrash',
         'stairs', 'wind', 'lamp', 'growl', 'sniff', 'sting', 'tension', 'heart', 'punch', 'whoosh', 'ending', 'success', 'gulls', 'drone', 'wet']
S = {n: load(n) for n in NAMES}
S['flood_far'] = load('flood', 'lowpass=f=600')      # 壁の向こうの水音
S['alarm_far'] = load('alarm', 'lowpass=f=1500')
# ループ素材は音量をそろえる（RMS -20dBFS）。単発の効果音は元の音量差を生かす
for n in ['pump', 'flood', 'flood_far', 'alarm', 'alarm_far', 'wade', 'steps', 'machine', 'metal', 'sea', 'wood', 'stairs', 'wind', 'tension', 'heart', 'ending', 'gulls', 'drone', 'crack']:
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
STORY = dict(walk=12.6, phone=17.2, grab=18.4, shadow=20.6, look=21.4, face=23.4, crack=25.4, burst=27.2, run=28.2)
bed('pump', [(0, OFF), (1.5, -34), (11.5, -30), (13, -22), (27.2, -22), (28, -30), (50, -32), (52, OFF)])           # 海中トンネル：水槽のポンプ
bed('flood', [(27.15, OFF), (27.3, -12), (31, -16), (50, -20), (52, -24), (75, -26), (76, OFF)])                      # 割れて、水があふれる
bed('flood_far', [(75, OFF), (76, -30), (119, -32), (120, OFF)])
bed('alarm', [(27.6, OFF), (28.4, -26), (50, -27), (75, -27), (75.5, OFF)], start=3)                                   # 非常警報
bed('alarm_far', [(75, OFF), (76, -36), (119, -37), (120, OFF)], start=20)
bed('machine', [(75, OFF), (75.6, -24), (119.5, -24), (120.2, OFF)])                                                  # バックヤード
bed('pump', [(119.8, OFF), (120.6, -20), (169.4, -22), (170.2, OFF)], start=30)                                        # 大水槽の上（水の音）
bed('flood_far', [(120, OFF), (121, -34), (169, -34), (170, OFF)], start=20)
bed('sea', [(169.8, OFF), (170.8, -22), (230, -24), (245, -26), (272, -27), (275, -30), (315, -30), (316.5, -18), (395, -18), (396, -30), (424, -30), (425, -17), (450, -18), (460, -22), (493, -24), (495, OFF)])
bed('wind', [(169.8, OFF), (171, -32), (275, -32), (276, -30), (315, -30), (316.5, -26), (395, -27), (396, -36), (424, -36), (425, -21), (450, -22), (470, -30), (495, OFF)], start=10)
bed('gulls', [(451, OFF), (456, -30), (462, -22), (493, -23), (495, OFF)])                                               # 夜明け：カモメ

# ===================== 音楽 =====================
bed('drone', [(0, OFF), (2, -30), (12, -28), (20, -26), (23.4, -18), (27.2, -20), (30, -26), (75, -27), (120, -24), (170, -27), (212.5, -20), (230, -27), (245, -21), (272, -19), (275, -26), (395, -26), (447, -24), (452, -32), (455, OFF)])
bed('tension', [(28.0, OFF), (28.4, -17), (75, -19), (120, -18), (170, -19), (196, -26), (212.6, -16), (229, -17), (231, -24), (245, OFF)])
bed('tension', [(274.8, OFF), (275.2, -17), (315, -18), (395, -17), (424, -18), (425, -14), (445.8, -14), (448, OFF)], start=3)
bed('heart', [(20.6, OFF), (21.4, -22), (23.4, -14), (27.1, -10), (27.2, OFF)])
bed('heart', [(196, OFF), (197, -24), (212.5, -16), (212.6, OFF)], start=5)
bed('heart', [(246, OFF), (247.5, -20), (258, -12), (262.5, -9), (268, -14), (272.4, -16), (273.5, OFF)], start=12)
bed('heart', [(445.8, -14), (448, -16), (452, -26), (455, OFF)], start=25)
x = loop('ending', int(40 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 4, 37, 40], [0, db(-14), db(-14), 0]).astype(np.float32); place(x * env[:, None], 455)

# ===================== 物語：トンネル =====================
place(cut('whoosh', 0, 1.2), STORY['shadow'] + 0.1, -18, 0.6)       # 頭上を何かが横切る
place(resample(cut('whoosh', 0, 1.2), 0.6), STORY['look'] + 0.5, -20, -0.5)
place(cut('wet', 0, 0.6), STORY['face'] + 0.05, -6)                  # ガラスに張りつく
place(resample(cut('growl', 0, 3.3), 0.85), STORY['face'] + 0.4, -6)
bed('crack', [(STORY['crack'], OFF), (STORY['crack'] + 0.1, -16), (STORY['burst'], -8), (STORY['burst'] + 0.05, OFF)])
place(cut('shatter', 0, 8), STORY['burst'] - 0.02, 0)               # 割れる
place(cut('bigsplash', 0, 4), STORY['burst'] + 0.1, -2)
place(resample(cut('shatter', 0, 3), 0.7), STORY['burst'], -6)
place(cut('growl', 0, 3.3), STORY['burst'] + 0.9, -4)

# ===================== 足音 =====================
def run_steps(name, t0, t1, g, rate=1.0, start=0.0):
    if t1 <= t0: return
    x = loop(name, int((t1 - t0) * SR / rate) + SR, start=start)
    if rate != 1.0: x = resample(x, rate)
    x = x[:int((t1 - t0) * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 0.3, t1 - t0 - 0.3, t1 - t0], [0, 1, 1, 0]).astype(np.float32)
    place(x * env[:, None], t0, g)
run_steps('steps', 12.8, 17.0, -24, 0.55)        # トンネルを歩く
run_steps('wade', STORY['run'] - 0.3, 50, -13)   # 浸水したトンネルを、水をかき分けて
run_steps('steps', 50, 75, -14, 1.15); run_steps('wade', 50, 75, -20, 1.15, start=2)
run_steps('steps', 75, 110, -14); run_steps('steps', 110, 119.6, -11, 1.18)
run_steps('metal', 120, 145, -14); run_steps('metal', 145, 170, -16)
for a, b in [[148, 151.5], [154.5, 158], [161, 164.5], [166, 169.5]]: run_steps('metal', a, b + 0.6, -14, 1.25)
run_steps('steps', 170, 196.5, -15, 1.0, start=3)
run_steps('wade', 230, 247, -16, 0.85)           # 干潟の浅瀬
run_steps('wade', 272.6, 275, -14)
run_steps('steps', 275, 288.6, -11, 1.18)        # スタジアム：全力ダッシュ
run_steps('steps', 310, 315, -12, 1.18)
run_steps('wood', 315, 394, -14)                 # 桟橋
run_steps('stairs', 395.4, 424.4, -12)           # 灯台のらせん階段
# 怪物の濡れた足音（すぐ後ろ）
def wet_steps(t0, t1, g, hz=3.2, pan=0.0):
    for k, t in enumerate(np.arange(t0, t1, 1 / hz)): place(resample(cut('wet', 0, 0.6), rng.uniform(0.8, 1.1)), t + rng.uniform(-0.02, 0.02), g + 6 * (k / max(1, (t1 - t0) * hz)), pan)
wet_steps(85, 95, -22); wet_steps(372, 394, -20, 3.4); wet_steps(398, 424, -24, 2.6)
wet_steps(250, 268, -26, 1.2, 0.3)               # 干潟：岩の向こうを歩く
for t in [258.6, 260.4]: place(cut('sniff', 0, 3.5), t, -9, 0.35)   # においを嗅ぐ
place(cut('bigsplash', 0, 4), 266.0, -16, 0.4)   # 海へ戻る

# ===================== アクション =====================
WH = [onset('whoosh', length=0.45, nth=k) for k in range(4)]
wh = lambda t, g=-12, pan=0.0: place(WH[int(rng.integers(0, 4))], t, g, pan)
land = lambda t, g=-10: place(resample(onset('steps', length=0.3), 0.8), t, g)
PU = [onset('punch', length=0.4, nth=k) for k in range(4)]
SPL = cut('bigsplash', 0, 4)
segs = lambda tp: [s for s in SEGS if s['type'] == tp]
for s in segs('skater') + segs('dodge'):
    for i, e in enumerate(s['ev']): wh(e - 0.2, -15, -0.5 if i % 2 == 0 else 0.5); land(e + 0.1, -15)
for e in seg('tuck')['ev']: wh(e - 0.25, -11); land(e + 0.35, -8)
ws = segs('weave')
for e in ws[0]['ev']: place(cut('shutter', 0, 3.1), e - 2.6, -10, rng.uniform(-0.2, 0.2)); wh(e - 0.2, -12)   # 防水シャッター
for k, e in enumerate(ws[1]['ev']): place(SPL, e - 1.0, -6, -0.6 if k % 2 == 0 else 0.6); wh(e - 0.1, -8); place(SPL, e + 0.7, -9, 0.6 if k % 2 == 0 else -0.6)   # 水から飛びかかる
for e in seg('hurdle')['ev']: wh(e - 0.25, -11); land(e + 0.35, -9)
for a, b in seg('interval')['bursts']: wh(a - 0.1, -11)
for e in seg('gap')['ev']:
    place(cut('wavecrash', 3.0, 7.0), e - 1.5, -6, 0.4)   # 波が打ち寄せる
    wh(e - 0.3, -9); land(e + 0.55, -6)
# ペンギンの岩場：つかまれる → サイドキックで振りほどく
place(SPL, 212.55, -3); place(PU[1], 212.7, -6)
for k, t in enumerate(np.arange(217.5, 228, 1.25)): wh(t + 0.2, -12); place(resample(PU[k % 4], 0.75), t + 0.45, -8, -0.3)
place(cut('growl', 0, 3.3), 227.9, -8); place(SPL, 228.3, -4)
# スタジアム：プールから跳び出す → 着地 → ワンツー＋ハイキック → プールへ落ちる
place(SPL, 284.6, -2); place(cut('growl', 0, 3.3), 285.4, -3); place(cut('wet', 0, 0.6), 288.3, -4); place(resample(PU[2], 0.6), 288.35, -8)
c = seg('combo')
for r in c['reps_t']:
    for j, h in enumerate([0.28, 0.72, 1.38]):
        t = r + h
        if j < 2: wh(t - 0.12, -15, -0.2 if j == 0 else 0.2); place(PU[(int(r) + j) % 4], t, -9)
        else: wh(t - 0.22, -9); place(resample(PU[3], 0.85), t, -6)
        place(cut('wet', 0, 0.6), t + 0.02, -14, rng.uniform(-0.3, 0.3))
place(cut('growl', 0, 3.3), 307.4, -6); place(SPL, 308.0, -2)
# 桟橋：海から上がってくる
place(SPL, 329.8, -5, 0.6); place(cut('growl', 0, 3.3), 330.6, -5, 0.4)
# 灯台：頂上で追いつかれる → サイドキックで蹴り落とす → 灯台の光がつく → 海へ落ちる
place(cut('growl', 0, 3.3), 425.2, -4)
for k, t in enumerate(np.arange(428, 445.5, 1.25)): wh(t + 0.2, -12); place(resample(PU[k % 4], 0.75), t + 0.45, -8, 0.3 if k % 2 else -0.3)
place(cut('lamp', 0, 6), 445.3, -4)
place(resample(cut('growl', 0, 3.3), 0.8), 445.9, -5)
place(cut('bigsplash', 0, 4), 448.3, -12)

# ===================== 怖い瞬間 =====================
for cc in CUES:
    if cc['kind'] == 'danger' and cc['t0'] > 30: place(cut('sting', 0, 6), cc['t0'] - 0.05, -9)
place(cut('sting', 0, 6), 23.35, -5)
for cc in CUES:
    if cc['kind'] == 'alarm':
        place(cut('sting', 0, 4), cc['t0'] - 0.03, -11)
        place(fade(cut('alarm', 8, 8 + min(2.6, cc['t1'] - cc['t0'])), 0.05, 0.6), cc['t0'], -12)
# 振り返ると、すぐ後ろ：迫る足音 → 前を向いて全力で
for a, d in [(43.5, 3), (91, 3), (157, 3), (330, 2.6), (385.6, 3)]:
    wet_steps(a - 0.4, a + 2.2, -16, 4.0)
    place(cut('sting', 0, 5), a + 0.85, -8)
place(cut('success', 0, 8), 461.1, -8)     # 逃走成功！

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
