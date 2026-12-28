# 効果音ミックス（巨大ひつじから逃げろ v1：牧場→ひつじの群れ→小川→風車の丘→雪原→山道→山頂の鐘→初日の出）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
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
NAMES = ['wind', 'summit', 'farm', 'flock', 'flockmany', 'bleat', 'roar', 'roar2', 'gstep', 'gstep2', 'steps', 'snowsteps', 'stream', 'splash', 'windmill', 'throw', 'snowhit',
         'deepsnow', 'bell', 'barn', 'boom', 'notify', 'tension', 'heart', 'drone', 'sting', 'success', 'ending', 'sparkle', 'whoosh', 'adventure', 'dawn']
S = {n: load(n) for n in NAMES}
S['bell_far'] = load('bell', 'lowpass=f=1200')
S['gstep_far'] = load('gstep2', 'lowpass=f=900')
S['roar_low'] = load('roar', 'asetrate=48000*0.8,aresample=48000')
for n in ['wind', 'summit', 'farm', 'flock', 'steps', 'snowsteps', 'stream', 'windmill', 'gstep2', 'gstep_far', 'tension', 'heart', 'ending', 'drone', 'adventure', 'dawn', 'deepsnow']:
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
ST = d['STORY']; GL = d['GOAL']; FLY = d['SNOW_FLY']
segs = lambda tp: [s for s in SEGS if s['type'] == tp]
setspan = lambda k: (min(s['t0'] for s in SEGS if s['set'] == k), max(s['t1'] for s in SEGS if s['set'] == k))
MT = np.array(d['METER'])
meter = lambda t: float(np.interp(t, MT[:, 0], MT[:, 1]))
L0, L1 = setspan('L'); C0, C1 = setspan('C'); W0, W1 = setspan('W'); S0, S1 = setspan('S'); M0, M1 = setspan('M')

# ===================== 環境音（場所ごとに、ゆっくり入れかえる） =====================
bed('farm', [(0, OFF), (1, -26), (L0, -26), (C0, -30), (C0 + 4, OFF)])                        # 夜明け前の牧場
bed('wind', [(0, OFF), (2, -30), (W0, -28), (S0, -22), (M0, -21), (388, -20), (GL['sun'], -24), (440, -30), (480, OFF)], start=7)   # 高原の風（上るほど強い）
bed('flock', [(12, OFF), (13, -30), (L0 - 1, -22), (L0 + 2, -14), (L1 - 2, -14), (L1 + 3, -26), (C0 + 2, OFF)])                    # ひつじの群れ
bed('stream', [(C0 - 6, OFF), (C0 + 1, -20), (C1 - 6, -20), (C1 + 2, OFF)])                     # 小川
bed('windmill', [(W0 - 6, OFF), (W0 + 1, -21), (W1 - 3, -21), (W1 + 6, OFF)])                   # 風車のきしみ
bed('summit', [(372, OFF), (380, -26), (478, -26), (480, OFF)], start=5)
bed('dawn', [(GL['sun'] - 2, OFF), (GL['sun'] + 4, -24), (478, -24), (480, OFF)])               # 初日の出の鳥

# ===================== 親分ひつじ（足音：距離に合わせて・ときどきうなる） =====================
tt = np.arange(ST['slam'], GL['calm'] + 0.1, 0.25)
bg = lambda t: float(np.clip(-4 - 0.8 * (meter(t) - 8), -26, -5))
keys = [(ST['slam'] - 0.3, OFF)] + [(float(t), bg(t)) for t in tt] + [(GL['calm'] + 1.0, OFF)]
bed('gstep2', keys, start=2)
RO = [onset('roar', length=2.4, nth=k) for k in range(3)] + [onset('roar2', length=2.6, nth=k) for k in range(3)]
BL = [onset('bleat', length=1.2)] + [onset('flockmany', length=1.4, nth=k) for k in range(4)]
for i, (a, dd) in enumerate(d['LOOKS']):                                               # ふり返ると親分ひつじがうなる
    g = float(np.clip(-2 - 0.6 * (meter(a) - 8), -16, -3))
    place(RO[i % 6], a + 0.2, g, 0.2 if i % 2 else -0.2)
for i, t in enumerate([60, 112, 160, 188, 226, 262, 310, 344, 366, 400]):              # 遠くからのうなり声
    place(RO[(i + 3) % 6], t, float(np.clip(-6 - 0.6 * (meter(t) - 8), -20, -6)), 0.35 if i % 2 else -0.35)

# ===================== 音楽 =====================
bed('drone', [(ST['noise'] - 0.5, OFF), (ST['rise'], -24), (ST['eye'], -20), (ST['run'], -24), (32, OFF)])
tk = [(ST['run'] - 0.4, OFF), (ST['run'], -19)]
for s in SEGS:
    if s['t0'] < 30 or s['t0'] >= GL['sun']: continue
    g = {'dash': -15, 'run': -19, 'slow': -25}.get(s['type'], -22)
    tk += [(s['t0'] + 0.3, g), (s['t1'] - 0.3, g)]
tk += [(GL['sun'] - 0.5, -20), (GL['sun'] + 2.5, OFF)]
bed('tension', sorted(tk))
fk = [(30, OFF), (31, -26)]                                                       # 運動中は軽い冒険の音楽を重ねる
for s in SEGS:
    if s['t0'] < 30 or s['t0'] >= GL['sun']: continue
    g = -21 if s['type'] in ('swim', 'kenken', 'windmill', 'snowball', 'shiko', 'bell') else -28
    fk += [(s['t0'] + 0.3, g), (s['t1'] - 0.3, g)]
fk += [(GL['sun'] - 0.5, -26), (GL['sun'] + 1.5, OFF)]
bed('adventure', sorted(fk))
bed('heart', [(ST['horns'], OFF), (ST['look'], -20), (ST['alarm'], -13), (ST['run'], OFF)])
bed('heart', [(128, OFF), (130, -24), (144, -24), (146, OFF)], start=4)
bed('heart', [(278, OFF), (280, -24), (294, -24), (296, OFF)], start=9)
x = loop('ending', int(64 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 4, 60, 64], [0, db(-16), db(-16), 0]).astype(np.float32); place(x * env[:, None], GL['sun'] + 1.0)

# ===================== 導入：ひつじ小屋のうしろから親分ひつじ =====================
place(onset('barn', length=2.0), ST['noise'] - 0.05, -8)                         # 小屋の中で物音
place(BL[0], ST['noise'] + 1.0, -14, -0.3)
place(cut('sting', 0, 5), ST['horns'] - 0.05, -10)                               # 屋根のうしろから角
place(onset('gstep', length=2.0), ST['rise'], -6)                                # 立ち上がる
place(fade(cut('roar_low', 0, 4.0), 0.02, 0.6), ST['look'] + 0.3, -9)
place(cut('sting', 0, 5), ST['eye'] - 0.05, -7)                                   # 目が光る
place(onset('boom', length=3.0), ST['slam'] - 0.02, -2)                          # 足をドン！
place(fade(RO[0], 0.01, 0.5), ST['arm'], -1)                                      # 「メェェェ！！」
place(fade(RO[3], 0.01, 0.5), ST['arm'] + 1.2, -4)
place(onset('flockmany', length=3.0), ST['arm'] + 0.6, -8)                       # 群れが騒ぐ
place(onset('whoosh', length=0.45), ST['back'] + 0.1, -12)

# ===================== 自分の足音（土の道 → 雪） =====================
def run_steps(name, t0, t1, g, rate=1.0, start=0.0):
    if t1 <= t0: return
    x = loop(name, int((t1 - t0) * SR * rate) + SR, start=start)
    if rate != 1.0: x = resample(x, rate)
    x = x[:int((t1 - t0) * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 0.3, t1 - t0 - 0.3, t1 - t0], [0, 1, 1, 0]).astype(np.float32)
    place(x * env[:, None], t0, g)
RATE = {'run': 1.0, 'dash': 1.25, 'slow': 0.75, 'goal': 0.7}
run_steps('steps', ST['run'], 30, -14)
for s in SEGS:
    ty, a, b = s['type'], s['t0'], s['t1']
    if ty not in RATE: continue
    if ty == 'goal': b = GL['sit']
    nm = 'snowsteps' if a >= 186 else 'steps'
    run_steps(nm, a, b, {'slow': -17, 'goal': -21}.get(ty, -14), RATE[ty], start=(a * 0.37) % 5)

# ===================== 運動ごとの音 =====================
for s in segs('swim'):                                                            # 平泳ぎで群れをかき分ける：ひつじが鳴いてよける
    for k in range(int((s['t1'] - s['t0']) / 1.6)):
        t = s['t0'] + 0.8 + k * 1.6
        place(onset('whoosh', length=0.4), t, -15)
        if k % 2 == 0: place(BL[(k // 2) % 5], t + 0.3, -12 - (k % 3) * 2, 0.4 if k % 4 else -0.4)
for s in segs('kenken'):                                                          # 飛び石：着地のたびにパシャ
    for i, e in enumerate(s['ev']):
        for j in range(3): place(onset('splash', length=0.8), e - 0.6 + j * 0.55, -12 - j * 1.5, 0.2 if (i + j) % 2 else -0.2)
for s in segs('windmill'):
    for i, e in enumerate(s['ev']): place(onset('whoosh', length=0.5), e - 0.4, -13, 0.25 if i % 2 else -0.25)
TH = [onset('throw', length=0.5, nth=k) for k in range(3)]
HI = [onset('snowhit', length=0.9, nth=k) for k in range(2)]
for s in segs('snowball'):                                                        # 雪玉：投げる → 当たる
    for i, e in enumerate(s['ev']):
        place(onset('whoosh', length=0.45), e - 0.05, -12)
        place(HI[i % 2], e + FLY, -6)
        if i % 3 == 2: place(BL[i % 5], e + FLY + 0.3, -10)
for s in segs('shiko'):                                                           # 四股ふみ：深い雪をズシン
    for i, e in enumerate(s['ev']):
        place(onset('deepsnow', length=1.0, nth=i % 4), e - 0.05, -5, 0.2 if i % 2 else -0.2)
        place(onset('boom', length=1.4), e - 0.02, -20)
BE = segs('bell')[0]['ev']
for i, e in enumerate(BE):                                                        # 山頂の鐘：綱を引くと「ゴーン」
    place(cut('bell', 0, 12), e + 0.15, -8 if i == len(BE) - 1 else -11)
place(cut('bell_far', 0, 12), GL['sun'] + 6, -20)
place(cut('bell_far', 0, 12), 452, -24)

# ===================== 家族 LINE =====================
for L in d['LINES']: place(onset('notify', length=1.2), L['t'] - 0.05, -9, 0.3)

# ===================== 初日の出：親分ひつじがおとなしくなる・成功 =====================
place(onset('sparkle', length=4.0), GL['sun'] - 0.2, -10)
place(BL[0], GL['calm'] + 0.4, -10)                                                # おとなしい「メェ」
place(onset('gstep', length=1.6), GL['sit'], -12)
place(onset('flockmany', length=2.5, nth=1), GL['flock'], -16)
for cc in CUES:
    if 30 < cc['t0'] < GL['sun'] and cc['kind'] == 'danger': place(cut('sting', 0, 5), cc['t0'] - 0.05, -10)
place(cut('success', 0, 8), 430.2, -8)

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
