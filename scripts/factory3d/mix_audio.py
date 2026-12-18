# 効果音ミックス（ブチギレ工場長から逃げろ v2：組立ライン→倉庫→溶鉱炉の上→搬出通路→制御室→貨物ヤード）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
# 使い方: python3 mix_audio.py <timeline.json> <効果音フォルダ> <出力.wav>
# 効果音は Epidemic Sound（Higgsfield 経由で取得、sfx_ids.txt 参照）。音源ファイル自体はリポジトリに入れない。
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
NAMES = ['machine', 'alarm', 'steps', 'metal', 'stairs', 'boots', 'bootsfar', 'shout', 'growl', 'pump', 'cage', 'zap', 'shatter', 'crack', 'drums', 'clang', 'heavy', 'fire',
         'steam', 'sparks', 'explosion', 'powerdown', 'gate', 'shutter', 'lever', 'clear', 'birds', 'punch', 'whoosh', 'sting', 'tension',
         'heart', 'drone', 'ending', 'success']
S = {n: load(n) for n in NAMES}
S['machine_far'] = load('machine', 'lowpass=f=700')
S['alarm_far'] = load('alarm', 'lowpass=f=1500')
S['boots_far'] = load('bootsfar', 'lowpass=f=1200')
for n in ['machine', 'machine_far', 'alarm', 'alarm_far', 'steps', 'metal', 'stairs', 'boots', 'boots_far', 'cage', 'fire', 'tension', 'heart', 'ending', 'birds', 'drone']:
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
ST = d['STORY']; BO = d['BLACKOUT']; PT = d['PRESS']['t']
A = {s['type']: s for s in SEGS if s['type'].startswith('a_')}
segs = lambda tp: [s for s in SEGS if s['type'] == tp]

# ===================== 環境音 =====================
aP, aK, aC, aR, aH, aU = A['a_punch'], A['a_kick'], A['a_crank'], A['a_row'], A['a_chop'], A['a_rush']
bed('machine', [(0, OFF), (1.5, -30), (11.5, -26), (13, -20), (ST['alarm'], -20), (ST['run'], -24), (aP['t1'], -26), (aK['t1'], -28), (aC['t1'], -26), (aH['t0'], -26), (BO['boom'], -24), (BO['boom'] + 0.8, OFF)])   # 工場の機械音
bed('machine_far', [(BO['boom'] + 0.5, OFF), (362, OFF), (363, -36), (446, -36), (450, OFF)])
bed('alarm', [(ST['alarm'], OFF), (ST['alarm'] + 0.4, -24), (aP['t0'] + 4, -27), (aP['t1'], -29), (aK['t1'], -30), (aR['t1'], -30), (BO['boom'], -28), (BO['boom'] + 0.6, OFF)], start=3)
bed('alarm_far', [(362, OFF), (363, -36), (440, -36), (442, OFF)], start=20)
bed('fire', [(aK['t1'], OFF), (aK['t1'] + 1, -22), (aC['t1'], -24), (aC['t1'] + 0.6, OFF)])                       # 溶鉱炉
bed('fire', [(BO['boom'] + 0.2, OFF), (BO['boom'] + 0.6, -22), (362, -26), (362.4, OFF)], start=30)   # 配電盤の火
bed('birds', [(449, OFF), (455, -30), (462, -22), (493, -23), (495, OFF)])            # 夜明け

# ===================== 工場長の足音（重い安全靴でドスドス） =====================
keys = [(ST['alarm'], OFF), (ST['alarm'] + 1, -18)]
for a in (aP, aK, aC, aR, aH):
    keys += [(a['t0'] + 4, -16), (a['t0'] + 8, -22), (a['brk'] - 5, -22), (a['brk'], -13), (a['t1'], -16)]
keys[-1] = (BO['boom'], -13); keys.append((BO['boom'] + 1.2, OFF))
bed('boots', keys)
bed('boots', [(BO['wake'] + 0.8, OFF), (BO['wake'] + 1.5, -16), (aU['t0'] + 4, -16), (aU['t0'] + 8, -21), (PT - 4, -18), (PT - 0.3, -12), (PT, OFF)], start=3)
SH = [onset('shout', length=1.6, nth=k) for k in range(4)]; GR = [onset('growl', length=1.4, nth=k) for k in range(3)]
for i, (a, dd) in enumerate(d['LOOKS']):
    bed('boots_far', [(a - 0.5, OFF), (a + 0.3, -8), (a + dd, -10), (a + dd + 1.5, OFF)], start=a % 6)
    place(cut('sting', 0, 5), a + 0.85, -11)
    place(SH[i % 4] if i % 2 == 0 else GR[i % 3], a + 0.45, -7, 0.2)       # 「待てーー！」

# ===================== 音楽 =====================
bed('drone', [(0, OFF), (2, -30), (12, -28), (ST['look'], -24), (ST['eye'], -18), (ST['run'], -22), (30, -27), (446, -25), (452, -32), (455, OFF)])
bed('tension', [(ST['run'] - 0.4, OFF), (ST['run'], -17), (74, -18), (76, -25), (96, -25), (97, -17), (148, -18), (150, -25), (170.5, -25), (171.5, -17),
                (222, -18), (224, -25), (245, -25), (246, -17), (268, -18), (270, -25), (290, -25), (291, -17), (336, -18), (338, -24), (BO['boom'], -24), (BO['boom'] + 0.3, OFF)])
bed('tension', [(BO['wake'] - 0.3, OFF), (BO['wake'], -16), (418, -17), (420, -22), (PT, -20), (PT + 0.3, OFF)], start=5)
bed('heart', [(ST['look'], OFF), (ST['eye'], -20), (ST['alarm'] - 0.1, -12), (ST['alarm'], OFF)])
bed('heart', [(BO['boom'] + 2, OFF), (BO['boom'] + 3, -20), (BO['wake'] - 0.1, -12), (BO['wake'], OFF)], start=10)
x = loop('ending', int(40 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 4, 37, 40], [0, db(-14), db(-14), 0]).astype(np.float32); place(x * env[:, None], 455)

# ===================== 導入：ロボが起きる =====================
place(cut('clang', 0, 1.6), ST['look'] - 0.4, -14, -0.3)        # 後ろで物音
place(fade(cut('steam', 0, 3), 0.05, 1.0), ST['eye'] - 0.2, -10)  # 頭から湯気
place(cut('sting', 0, 6), ST['eye'] - 0.05, -7)
place(GR[0], ST['eye'] + 0.3, -9)                               # うなり声
place(fade(cut('shout', 0, 3.2), 0.02, 0.4), 23.8, -3)           # 「残業してけーーー！！」
place(cut('heavy', 0, 4), ST['alarm'] - 0.05, -6)

# ===================== 足音 =====================
def run_steps(name, t0, t1, g, rate=1.0, start=0.0):
    if t1 <= t0: return
    x = loop(name, int((t1 - t0) * SR / rate) + SR, start=start)
    if rate != 1.0: x = resample(x, rate)
    x = x[:int((t1 - t0) * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 0.3, t1 - t0 - 0.3, t1 - t0], [0, 1, 1, 0]).astype(np.float32)
    place(x * env[:, None], t0, g)
run_steps('steps', 12.8, 16.2, -24, 0.55)
for s in SEGS:
    ty, a, b = s['type'], s['t0'], s['t1']
    if ty in ('guide', 'intro', 'success', 'cooldown') or s['set'] == 'Z': continue
    if ty.startswith('a_'): b = a + 1.2; a2 = s['brk'] + 1.25
    if ty == 'safe': b = 451.5
    nm = 'metal' if s['set'] == 'C' else 'stairs' if (s['set'] == 'E' and ty == 'highknee') else 'steps'
    rate = 1.15 if ty in ('dash', 'interval') else 1.0
    if ty == 'intro': a = ST['run']
    run_steps(nm, a, b, -13 if ty == 'dash' else -14, rate, start=(a * 0.37) % 5)
    if ty.startswith('a_') and ty not in ('a_chop', 'a_rush'): run_steps(nm, a2, s['t1'], -14, 1.0, start=1)
run_steps('steps', ST['run'], 30, -14)

# ===================== 体の動き =====================
WH = [onset('whoosh', length=0.45, nth=k) for k in range(4)]
wh = lambda t, g=-12, pan=0.0: place(WH[int(rng.integers(0, 4))], t, g, pan)
land = lambda t, g=-10: place(resample(onset('steps', length=0.3), 0.8), t, g)
PU = [onset('punch', length=0.4, nth=k) for k in range(4)]
CL = [onset('clang', length=0.9, nth=k) for k in range(4)]
for s in segs('skater'):
    for i, e in enumerate(s['ev']): wh(e - 0.2, -15, -0.5 if i % 2 == 0 else 0.5); land(e + 0.1, -15)
    if s['set'] == 'D':
        for e in s['ev']: place(onset('drums', length=0.8, nth=1), e - 0.25, -12, 0.4 if s['ev'].index(e) % 2 == 0 else -0.4)
for s in segs('hurdle'):
    for e in s['ev']: wh(e - 0.25, -11); land(e + 0.35, -9)
for s in segs('weave'):
    for e in s['ev']:
        if s['set'] == 'A': place(GR[1], e - 1.2, -10, 0.4); wh(e - 0.1, -6)
        if s['set'] == 'C': wh(e - 0.4, -6, 0.5); place(CL[1], e + 0.9, -18, -0.4)
        if s['set'] == 'E': place(fade(cut('steam', 0.2, 2.4), 0.03, 0.5), e - 1.0, -8, -0.5)
for s in segs('interval'):
    for a, b in s['bursts']: wh(a - 0.1, -11)

# ===================== アクション（壊す） =====================
def act(ty, hit, brk):
    s = A[ty]
    for k, h in enumerate(s['hits'][:-1]):
        hit(h, k)
    brk(s['brk'])
    place(cut('clear', 0, 4), s['brk'] + 0.12, -8)             # CLEAR!
    place(cut('sting', 0, 3), s['brk'], -14)
# 1 パンチ：ガラスにひびが増える → 粉々
act('a_punch', lambda h, k: (wh(h - 0.12, -16, 0.2 if k % 2 else -0.2), place(PU[k % 4], h, -9), place(fade(cut('crack', 0.3 + 0.4 * (k % 5), 1.1 + 0.4 * (k % 5))), h + 0.01, -10 + k * 0.5)),
    lambda b: (place(PU[0], b, -6), place(cut('shatter', 0, 8), b - 0.01, 0), place(resample(cut('shatter', 0, 4), 0.6), b + 0.05, -6)))
# 2 キック：ドラム缶が揺れる → 崩れて転がる
act('a_kick', lambda h, k: (wh(h - 0.2, -13), place(PU[(k + 1) % 4], h, -9), place(CL[k % 4], h + 0.02, -12)),
    lambda b: (place(PU[3], b, -6), place(cut('drums', 0, 8), b + 0.05, -2), place(resample(cut('drums', 0, 8), 0.8), b + 0.35, -5, 0.3), place(cut('heavy', 0, 4), b + 0.3, -8)))
# 3 もも上げ連打：ペダルを踏む（ポンプ）→ 橋が下りて、ドン
PM = [onset('pump', length=0.5, nth=k) for k in range(4)]
act('a_crank', lambda h, k: (place(PM[k % 4], h, -9, 0.25 if k % 2 else -0.25), place(onset('steps', length=0.3), h - 0.02, -14)),
    lambda b: (place(cut('heavy', 0, 6), b + 0.28, 0), place(cut('clang', 0, 3), b + 0.3, -6)))
# 4 スクワット持ち上げ：シャッターを押し上げる → 一気に開く
act('a_row', lambda h, k: (place(fade(cut('shutter', 0.3, 1.4)), h, -8), place(CL[k % 4], h + 0.05, -16)),
    lambda b: (place(cut('shutter', 0, 4), b, -3), place(cut('clang', 0, 2), b + 0.5, -10)))
# 5 ウッドチョップ：配電盤がへこむ・火花 → 爆発 → 停電
LV = onset('lever', length=1.0)
act('a_chop', lambda h, k: (wh(h - 0.4, -12), place(LV, h - 0.05, -8), place(fade(cut('zap', 0, 1.2)), h + 0.05, -12), place(fade(cut('sparks', 0.1 * k, 1.2 + 0.1 * k)), h + 0.02, -12)),
    lambda b: (place(cut('explosion', 0, 8), b - 0.02, 0), place(cut('sparks', 0, 9), b + 0.2, -8), place(cut('powerdown', 0, 8), b + 0.4, -4)))
place(cut('zap', 0, 3), BO['boom'] + 0.1, -4)      # 工場長がしびれる
place(cut('sting', 0, 6), BO['wake'] - 0.05, -5); place(SH[1], BO['wake'] + 0.2, -4)       # 工場長、復活！
# 6 パンチ連打：非常ボタン → ゲートが開く・プレス機が落ちる
act('a_rush', lambda h, k: (place(PU[k % 4], h, -11, 0.15 if k % 2 else -0.15), place(onset('lever', length=0.25), h + 0.01, -16)),
    lambda b: (place(PU[2], b, -7), place(cut('gate', 0, 6), b + 0.6, -10)))
# おりが落ちる → 工場長が閉じこめられて、柵をガタガタ揺らす
place(cut('gate', 0, 3), PT - 0.6, -8); place(cut('heavy', 0, 6), PT - 0.02, 2); place(CL[0], PT + 0.02, -4)
place(GR[2], PT + 0.5, -6)
bed('cage', [(PT + 0.8, OFF), (PT + 1.4, -14), (450, -18), (453, OFF)])
place(fade(cut('steam', 0, 6), 0.1, 2), PT + 1.0, -14)

# ===================== 危険・警報 =====================
for cc in CUES:
    if cc['kind'] == 'danger' and cc['t0'] > 30: place(cut('sting', 0, 6), cc['t0'] - 0.05, -9)
    if cc['kind'] == 'alarm' and cc['t0'] > 30: place(cut('sting', 0, 4), cc['t0'] - 0.03, -11)
place(cut('success', 0, 8), 461.1, -8)     # 逃走成功！

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
