# 効果音ミックス（大掃除から逃げろ v2：自分の家の中→2階→ベランダ→庭→夜の町内→自分の家）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
# 使い方: python3 mix_audio.py <timeline.json> <効果音フォルダ> <出力.wav>
# 効果音は Epidemic Sound（Higgsfield 経由で取得、sfx_ids.txt 参照）。音源ファイル自体はリポジトリに入れない。
import os, json, subprocess, sys
import numpy as np

TL, SFX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SR, DUR = 48000, 480.0
N = int(SR * DUR)
d = json.load(open(TL))
SEGS = d['SEGS']; CUES = d['CUES']
rng = np.random.default_rng(11)
seg = lambda tp: next(s for s in SEGS if s['type'] == tp)

ALIAS = {}
def load(name, af=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SFX}/{name}.mp3'] + (['-af', af] if af else []) + ['-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
NAMES = ['room', 'steps', 'stairs', 'mama', 'mamafar', 'shout', 'shout2', 'grunt', 'grunt2', 'swish', 'slam', 'futon', 'window', 'vacuum', 'door', 'frontdoor', 'duster', 'bag', 'laundry', 'toys',
         'slide', 'glassdoor', 'gate', 'dusk', 'night', 'bell', 'notify', 'tension', 'sting', 'heart', 'success', 'ending', 'sparkle', 'whoosh', 'drone', 'funny', 'game']
S = {n: load(n) for n in NAMES}
S['room_tv'] = load('game', 'lowpass=f=2500,highpass=f=200')
S['mama_far'] = load('mamafar', 'lowpass=f=1800')
S['dusk_in'] = load('dusk', 'lowpass=f=700')
S['bell_far'] = load('bell', 'lowpass=f=900')
for n in ['room', 'dusk', 'dusk_in', 'night', 'steps', 'stairs', 'mama', 'mama_far', 'tension', 'heart', 'ending', 'drone', 'funny', 'game', 'room_tv', 'vacuum', 'window']:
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
ST = d['STORY']; HM = d['HOME']; EV = d['EV']; GM = d['GOMI']
segs = lambda tp: [s for s in SEGS if s['type'] == tp]
setspan = lambda k: (min(s['t0'] for s in SEGS if s['set'] == k), max(s['t1'] for s in SEGS if s['set'] == k))
MT = np.array(d['METER'])
meter = lambda t: float(np.interp(t, MT[:, 0], MT[:, 1]))

# ===================== 環境音（場所ごと：ひと続きなので、ゆっくり入れかえる） =====================
bed('room', [(0, OFF), (0.8, -27), (198, -28), (200, -36), (252, -36), (254, -28), (266, -28), (268, OFF)])
bed('room_tv', [(0, OFF), (1, -30), (ST['door'], -30), (ST['say'], -40), (ST['run'], OFF)])     # テレビのゲーム音
bed('dusk_in', [(30, OFF), (32, -32), (198, -32), (200, OFF)], start=10)                      # 窓の外の夕方（こもった音）
bed('dusk', [(197, OFF), (200, -22), (252, -22), (254, -32), (266, -30), (268, -21), (318, -22), (321, OFF)])
bed('night', [(316, OFF), (320, -21), (427, -22), (429, OFF)])
bed('room', [(427.5, OFF), (429, -30), (478, -30), (480, OFF)], start=80)

# ===================== お母さんの足音（距離に合わせて） =====================
tt = np.arange(ST['run'], HM['gate'] + 0.1, 0.25)
bg = lambda t: float(np.clip(-6 - 0.7 * (meter(t) - 6), -32, -8))
keys = [(ST['run'] - 0.3, OFF)] + [(float(t), bg(t)) for t in tt] + [(HM['gate'] + 1.0, OFF)]
for (t0, t1, nm) in [(ST['run'] - 0.3, 268, 'mama'), (268, HM['gate'] + 1.0, 'mama_far')]:
    kk = [(t0, OFF)] + [k for k in keys if t0 + 0.3 < k[0] < t1 - 0.3] + [(t1, OFF)]
    bed(nm, kk, start=t0 % 5)
SH = [onset('shout', length=1.4, nth=k) for k in range(2)] + [onset('shout2', length=1.4, nth=k) for k in range(2)]
GR = [onset('grunt', length=1.3, nth=k) for k in range(4)] + [onset('grunt2', length=1.2, nth=k) for k in range(2)]
SW = [onset('swish', length=0.35, nth=k) for k in range(3)]
# 追いかけてくるお母さんの声（ときどき）。近いときほど大きい
for i, t in enumerate([34, 44, 80, 92, 118, 160, 188, 256, 262, 276, 312, 340, 362, 398, 418]):
    g = float(np.clip(-4 - 0.6 * (meter(t) - 6), -22, -6))
    place(SH[i % 4] if i % 3 == 0 else GR[i % 6], t, g, 0.25 if i % 2 else -0.25)
    for k in range(3): place(SW[(i + k) % 3], t + 0.6 + k * 0.28, g - 8)          # はたきをブンブン

# ===================== 音楽 =====================
bed('game', [(0, OFF), (0.5, -19), (11, -19), (12, -28), (ST['door'], -34), (ST['say'], OFF)])    # 冒頭：ゲームの音
bed('drone', [(ST['look'] - 0.5, OFF), (ST['eye'], -22), (ST['run'], -24), (32, OFF)])
tk = [(ST['run'] - 0.4, OFF), (ST['run'], -19)]
for s in SEGS:
    if s['t0'] < 30 or s['t0'] >= 426: continue
    g = {'dash': -15, 'run': -19, 'slow': -25}.get(s['type'], -22)
    tk += [(s['t0'] + 0.3, g), (s['t1'] - 0.3, g)]
tk += [(426.5, -22), (430, OFF)]
bed('tension', sorted(tk))
fk = [(30, OFF), (31, -24)]                                                       # コミカルなオーケストラを重ねる（運動中）
for s in SEGS:
    if s['t0'] < 30 or s['t0'] >= 426: continue
    g = -21 if s['type'] in ('sidebend', 'twist', 'tiptoe', 'futon', 'window', 'hang') else -27
    fk += [(s['t0'] + 0.3, g), (s['t1'] - 0.3, g)]
fk += [(426, -26), (428, OFF)]
bed('funny', sorted(fk))
bed('heart', [(ST['look'], OFF), (ST['eye'], -20), (ST['alarm'], -13), (ST['run'], OFF)])
bed('heart', [(128, OFF), (130, -24), (150, -24), (152, OFF)], start=4)
x = loop('ending', int(40 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 3, 37, 40], [0, db(-17), db(-17), 0]).astype(np.float32); place(x * env[:, None], HM['smile'] - 0.5)
x = loop('ending', int(34 * SR), xf=1.5, start=3); env = np.interp(np.arange(len(x)) / SR, [0, 3, 31, 34], [0, db(-18), db(-18), 0]).astype(np.float32); place(x * env[:, None], 446)

# ===================== 導入：お母さんがブチギレ =====================
run_ = None
place(onset('door', length=1.6), ST['door'] - 0.3, -8)                           # 廊下のドアがバーン
place(fade(cut('shout', 0, 3.0), 0.02, 0.4), ST['say'], -3)                       # 「大掃除、手伝いなさーい！！」
place(GR[0], ST['look'] + 0.3, -10)
place(cut('sting', 0, 5), ST['eye'] - 0.05, -7)
place(onset('slam', length=1.4), ST['slam'] - 0.01, -1)                           # 机をバン！
place(fade(cut('shout2', 0, 3.0), 0.02, 0.4), ST['arm'], -3)
for k in range(5): place(SW[k % 3], ST['arm'] + 0.3 + k * 0.3, -9)                # はたきを振り上げる
place(onset('whoosh', length=0.45), ST['back'] + 0.1, -12)

# ===================== 扉・階段・窓（通り道から求めた時刻） =====================
for t in EV['door']: place(onset('door', length=1.2), t - 0.7, -11)
for t in EV['fusuma']: place(onset('slide', length=1.5), t - 0.6, -9)
for t in EV['sash']: place(onset('glassdoor', length=1.0), t - 0.5, -11)
for t in EV['stairsUp']: place(onset('stairs', length=6.0), t, -9)
for t in EV['stairsDown']: place(onset('stairs', length=4.0, nth=1), t, -8)
for t in EV['gate']: place(onset('gate', length=2.0), t - 0.9, -8)
for t in EV['front']: place(onset('frontdoor', length=1.6), t - 0.2, -8)

# ===================== 自分の足音 =====================
def run_steps(name, t0, t1, g, rate=1.0, start=0.0):
    if t1 <= t0: return
    x = loop(name, int((t1 - t0) * SR * rate) + SR, start=start)
    if rate != 1.0: x = resample(x, rate)
    x = x[:int((t1 - t0) * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 0.3, t1 - t0 - 0.3, t1 - t0], [0, 1, 1, 0]).astype(np.float32)
    place(x * env[:, None], t0, g)
run_steps('steps', ST['run'], 30, -14)
RATE = {'run': 1.0, 'dash': 1.25, 'slow': 0.75, 'twist': 0.6, 'tiptoe': 1.35, 'home': 0.7}
for s in SEGS:
    ty, a, b = s['type'], s['t0'], s['t1']
    if ty not in RATE: continue
    if ty == 'dash' and s['set'] == 'H': b = HM['gate'] + 0.3
    if ty == 'home': a = HM['gate'] + 0.6; b = HM['look']
    run_steps('steps', a, b, {'slow': -17, 'tiptoe': -20, 'home': -22, 'twist': -22}.get(ty, -14), RATE[ty], start=(a * 0.37) % 5)

# ===================== 運動ごとの音 =====================
for s in segs('sidebend'):                                                        # はたきでパタパタ
    for i, e in enumerate(s['ev']):
        for k in range(3): place(onset('duster', length=0.5, nth=k % 3), e - 0.5 + k * 0.22, -12 - k * 2, 0.25 if i % 2 else -0.25)
for s in segs('twist'):                                                           # 掃除機
    bed('vacuum', [(s['t0'] - 0.2, OFF), (s['t0'] + 0.6, -13), (s['t1'] - 0.8, -13), (s['t1'], OFF)], start=3)
place(onset('bag', length=1.4), 314.6, -10)                                        # ゴミ袋を持つ
place(onset('bag', length=1.4, nth=1), GM['drop'] - 0.3, -9)                        # ゴミ捨て場に置く
for s in segs('tiptoe'):
    for k in range(int((s['t1'] - s['t0']) / 1.7)): place(onset('toys', length=0.6, nth=k % 3), s['t0'] + 0.8 + k * 1.7, -16 - (k % 3) * 2, 0.3 if k % 2 else -0.3)
for s in segs('futon'):
    for i, e in enumerate(s['ev']): place(onset('futon', length=0.6, nth=i % 6), e, -6, 0.2 if i % 2 else -0.2); place(SW[i % 3], e - 0.2, -14)
for s in segs('window'):
    bed('window', [(s['t0'], OFF), (s['t0'] + 0.6, -14), (s['t1'] - 0.6, -14), (s['t1'], OFF)])
for s in segs('hang'):
    for i, e in enumerate(s['ev']): place(onset('laundry', length=0.7, nth=i % 3), e - 0.15, -9, 0.25 if i % 2 else -0.25)
# きれいになった瞬間のキラッ
for t in [73, 123.4, 173, 225, 251, 307, 334.2]: place(onset('sparkle', length=1.6), t, -14)

# ===================== 除夜の鐘 =====================
for k in range(12):
    t = 368 + 7.5 * k + 1.5
    if t > 440: break
    place(cut('bell', 0, 10), t, -15 if 372 < t < 400 else -20)
for t in [456, 470]: place(cut('bell_far', 0, 10), t, -22)

# ===================== 家族 LINE =====================
for L in d['LINES']: place(onset('notify', length=1.2), L['t'] - 0.05, -9, 0.3)

# ===================== 家の前：お母さんが落ち着く・成功 =====================
place(onset('sparkle', length=2.0), HM['inside'] + 0.3, -10)                      # 家の中がピカピカ
for cc in CUES:
    if 30 < cc['t0'] < 426 and cc['kind'] == 'danger': place(cut('sting', 0, 5), cc['t0'] - 0.05, -10)
place(cut('success', 0, 8), 444.2, -8)

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
