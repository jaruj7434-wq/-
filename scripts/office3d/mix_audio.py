# 効果音ミックス（ブチギレ部長から逃げろ：執務室→会議室→天井裏→休憩スペース→廊下→エレベーター→駐車場→夜の街→タクシー）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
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
NAMES = ['office', 'city', 'alarm', 'steps', 'boots', 'bootsfar', 'shout', 'grunt', 'paper', 'bang', 'panel', 'vent', 'duct', 'vending', 'can', 'fall',
         'ding', 'screech', 'ladder', 'garage', 'click', 'carstop', 'drive', 'hatch', 'heavy', 'beep', 'whoosh', 'sting', 'tension', 'heart', 'drone',
         'ending', 'clear', 'punch', 'success']
S = {n: load(n) for n in NAMES}
S['office_far'] = load('office', 'lowpass=f=600')
S['alarm_far'] = load('alarm', 'lowpass=f=1200')
S['boots_far'] = load('bootsfar', 'lowpass=f=1500')
S['city_in'] = load('city', 'lowpass=f=500')
S['steps_metal'] = load('steps', 'highpass=f=300,aecho=0.8:0.6:40:0.4')
for n in ['office', 'office_far', 'city', 'city_in', 'alarm', 'alarm_far', 'steps', 'steps_metal', 'boots', 'boots_far', 'duct', 'ladder', 'garage', 'tension', 'heart', 'ending', 'drone']:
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
ST = d['STORY']; EL = d['ELEV']; SL = d['SLIP']['t']; TX = d['TAXI']['t']
A = {s['type']: s for s in SEGS if s['type'].startswith('a_')}
segs = lambda tp: [s for s in SEGS if s['type'] == tp]
setspan = lambda k: (min(s['t0'] for s in SEGS if s['set'] == k), max(s['t1'] for s in SEGS if s['set'] == k))
aJ, aP, aK, aX, aU, aW = A['a_jj'], A['a_press'], A['a_knee'], A['a_cross'], A['a_upper'], A['a_wave']

# ===================== 環境音（場所ごと） =====================
for k, g in [('A', -26), ('B', -28), ('D', -27), ('E', -27)]:
    a, b = setspan(k); bed('office', [(max(0, a), OFF), (a + 0.6, g), (b - 0.5, g), (b, OFF)], start=a % 40)
a, b = setspan('C'); bed('office_far', [(a, OFF), (a + 0.6, -24), (b - 0.5, -24), (b, OFF)])
bed('duct', [(a, OFF), (a + 0.6, -24), (b - 0.5, -26), (b, OFF)], start=10)
a, b = setspan('F'); bed('office_far', [(a, OFF), (a + 0.6, -28), (EL['close'] + 0.6, -28), (EL['close'] + 1, OFF)])
a, b = setspan('G'); bed('garage', [(a, OFF), (a + 0.8, -22), (b - 0.5, -22), (b, OFF)])
a, b = setspan('H'); bed('city', [(a, OFF), (a + 1, -20), (446.5, -20), (448.5, OFF)])
bed('city_in', [(448, OFF), (449, -24), (493, -26), (495, OFF)])
# 非常ベル（建物の中だけ）
bed('alarm', [(ST['alarm'], OFF), (ST['alarm'] + 0.3, -22), (aJ['t0'] + 4, -27), (aJ['t1'], -28), (aJ['t1'] + 0.5, OFF)], start=2)
for k in ('B', 'C', 'D', 'E'):
    a, b = setspan(k); bed('alarm_far', [(a, OFF), (a + 0.6, -34), (b - 0.5, -34), (b, OFF)], start=a % 20)
bed('alarm_far', [(EL['drop'], OFF), (EL['drop'] + 0.3, -30), (328, -32), (328.5, OFF)], start=7)

# ===================== 部長の足音（革靴でドタドタ） =====================
keys = [(ST['alarm'], OFF), (ST['alarm'] + 1, -17)]
for a in (aJ, aP, aX, aW):
    keys += [(a['t0'] + 4, -16), (a['t0'] + 8, -22), (a['brk'] - 5, -22), (a['brk'], -13), (a['t1'], -16)]
keys.append((448.5, -16)); keys.append((449.5, OFF))
bed('boots', keys)
bed('boots', [(EL['close'] - 3, OFF), (EL['close'] - 2.5, -12), (EL['close'] + 0.8, -10), (EL['close'] + 1.2, OFF)], start=2)
SH = [onset('shout', length=1.6, nth=k) for k in range(4)]; GR = [onset('grunt', length=1.3, nth=k) for k in range(4)]
for i, (a, dd) in enumerate(d['LOOKS']):
    if abs(a - (SL - 1.2)) < 0.5: continue
    bed('boots_far', [(a - 0.5, OFF), (a + 0.3, -8), (a + dd, -10), (a + dd + 1.5, OFF)], start=a % 6)
    place(cut('sting', 0, 5), a + 0.85, -12)
    place(SH[i % 4] if i % 2 == 0 else GR[i % 4], a + 0.45, -7, 0.2)       # 「待てーー！」

# ===================== 音楽 =====================
bed('drone', [(0, OFF), (2, -30), (12, -30), (ST['look'], -24), (ST['eye'], -18), (ST['run'], -22), (30, -28), (446, -26), (452, -34), (455, OFF)])
tk = [(ST['run'] - 0.4, OFF), (ST['run'], -17)]
for a in (aJ, aP, aK, aX, aU, aW):
    tk += [(a['t0'] - 0.5, -17), (a['t0'] + 1, -24), (a['brk'] - 0.5, -24), (a['brk'] + 1, -17)]
tk += [(445, -17), (448, -24), (452, OFF)]
bed('tension', sorted(tk))
bed('heart', [(ST['look'], OFF), (ST['eye'], -20), (ST['alarm'] - 0.1, -12), (ST['alarm'], OFF)])
bed('heart', [(338, OFF), (340, -18), (368, -18), (370, OFF)], start=6)                # 駐車場でかくれる
x = loop('ending', int(42 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 4, 39, 42], [0, db(-17), db(-17), 0]).astype(np.float32); place(x * env[:, None], 453)

# ===================== 導入：部長がキレる =====================
place(onset('beep', length=0.4), ST['walk'] - 0.5, -20)                       # PC を閉じる
place(onset('grunt', length=1.2, nth=1), ST['look'] + 0.2, -12, -0.2)            # 後ろで「ん？」
place(cut('sting', 0, 6), ST['eye'] - 0.05, -7)
place(GR[0], ST['eye'] + 0.4, -9)
place(fade(cut('shout', 0, 3.2), 0.02, 0.4), 23.8, -3)                        # 「残業してけーーー！！」
place(cut('heavy', 0, 4), ST['alarm'] - 0.05, -10)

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
    if ty in ('guide', 'intro', 'success', 'cooldown', 'safe', 'ladder') or s['set'] == 'Z': continue
    if ty.startswith('a_'):
        if ty == 'a_upper': continue
        b = a + 1.2; a2 = s['brk'] + 1.25
    nm = 'steps_metal' if s['set'] == 'C' else 'steps'
    run_steps(nm, a, b, -14, 1.0, start=(a * 0.37) % 5)
    if ty.startswith('a_') and ty != 'a_wave': run_steps(nm, a2, s['t1'], -14, 1.0, start=1)
run_steps('steps', ST['run'], 30, -14)
run_steps('steps', 446, 447.6, -15)
L = segs('ladder')[0]
bed('ladder', [(L['t0'], OFF), (L['t0'] + 0.5, -12), (L['t1'] - 1, -12), (L['t1'], OFF)])
bed('ladder', [(312, OFF), (314, -24), (326, -20), (328, OFF)], start=7)        # 下から部長も

# ===================== 体の動き =====================
WH = [onset('whoosh', length=0.45, nth=k) for k in range(4)]
wh = lambda t, g=-12, pan=0.0: place(WH[int(rng.integers(0, 4))], t, g, pan)
land = lambda t, g=-10: place(resample(onset('steps', length=0.3), 0.8), t, g)
PU = [onset('punch', length=0.4, nth=k) for k in range(4)]
HT = [onset('hatch', length=0.8, nth=k) for k in range(4)]
for s in segs('sidelunge'):
    for i, e in enumerate(s['ev']): wh(e - 0.2, -15, -0.5 if i % 2 == 0 else 0.5); place(resample(onset('steps_metal', length=0.3), 0.8), e + 0.1, -13)
for s in segs('lunge'):
    for e in s['ev']: wh(e - 0.25, -13); land(e + 0.3, -11)
for s in segs('wsquat'):
    for e in s['ev']: place(S['click'], e - 1.0, -12, 0.3); wh(e - 0.6, -16)
for s in segs('boxer'):
    a, b = s['t0'], s['t1']; t = a + 0.4
    while t < b - 0.3: place(resample(onset('steps', length=0.25), 1.2), t, -20, 0.3 if int((t - a) * 3) % 2 else -0.3); t += 0.33

# ===================== アクション =====================
def act(ty, hit, brk):
    s = A[ty]
    for k, h in enumerate(s['hits'][:-1]):
        hit(h, k)
    brk(s['brk'])
    place(cut('clear', 0, 4), s['brk'] + 0.12, -9)             # CLEAR!
PA = [onset('paper', length=0.9, nth=k) for k in range(3)]
# 1 ジャンピングジャック：書類を払う → 一気に吹き飛ぶ
act('a_jj', lambda h, k: (wh(h - 0.15, -13), place(PA[k % 3], h, -10, 0.3 if k % 2 else -0.3)),
    lambda b: (place(cut('paper', 0, 5), b, -3), place(resample(cut('paper', 0, 5), 0.8), b + 0.1, -5, 0.4), place(cut('heavy', 0, 3), b + 0.5, -10)))
# 2 オーバーヘッドプレス：天井パネルを押し上げる（ドアの外で部長がガラスを叩く）
PN = [onset('panel', length=0.6, nth=k) for k in range(3)]; BG = [onset('bang', length=0.5, nth=k) for k in range(4)]
for i, t in enumerate(np.arange(102, 124, 0.62)): place(BG[i % 4], float(t), -14, -0.2)
act('a_press', lambda h, k: (place(PN[k % 3], h, -8), place(PU[k % 4], h, -18)),
    lambda b: (place(cut('panel', 0, 3), b, -4), place(HT[0], b + 0.05, -10), wh(b + 0.3, -10)))
# 3 膝蹴り：ダクトの格子を蹴る → 外れて落ちる
VT = [onset('vent', length=0.8, nth=k) for k in range(3)]
act('a_knee', lambda h, k: (place(VT[k % 3], h, -8, 0.2 if k % 2 else -0.2), place(PU[k % 4], h, -14)),
    lambda b: (place(cut('vent', 0, 3), b, -3), place(cut('heavy', 0, 4), b + 0.9, -6)))
# 4 クロスタッチ：自販機のボタン → 缶が出る → 大量に転がる → 部長が滑ってころぶ
act('a_cross', lambda h, k: (place(onset('beep', length=0.4), h, -12, 0.3), place(onset('vending', length=1.2, nth=k % 3), h + 0.25, -10, 0.4), place(onset('can', length=1.5), h + 0.5, -15, 0.2)),
    lambda b: (place(cut('vending', 0, 6), b + 0.05, -4, 0.3), *[place(onset('can', length=2.5), b + 0.1 + 0.18 * i, -8 - i * 0.6, float(rng.uniform(-0.6, 0.6))) for i in range(10)]))
place(GR[2], SL - 0.2, -6, -0.2); place(cut('fall', 0, 3), SL + 0.3, -3); place(onset('can', length=2), SL + 0.35, -7)
# 5 エレベーター：扉が閉まる → 落ちる → ガクン → アッパーで非常口を突き上げる
place(cut('ding', 0, 5), EL['close'] - 0.4, -8)
place(fade(cut('shout', 0, 2.4), 0.02, 0.3), 274.3, -6)                     # 「ま、て、ーーー！」
place(BG[0], EL['close'] + 0.95, -6); place(BG[1], EL['close'] + 1.2, -9)
place(cut('screech', 0, 4), EL['drop'] - 0.1, -4); place(cut('heavy', 0, 5), EL['stop'], 0); place(cut('sting', 0, 5), EL['stop'], -8)
act('a_upper', lambda h, k: (wh(h - 0.15, -14), place(HT[k % 4], h, -7), place(PU[k % 4], h - 0.01, -14)),
    lambda b: (place(cut('hatch', 0, 4), b, -2), place(cut('heavy', 0, 3), b + 0.4, -8)))
# 6 両手振りジャンプ：タクシーを止める
act('a_wave', lambda h, k: (wh(h - 0.2, -14), land(h + 0.35, -13)),
    lambda b: None)
place(cut('carstop', 2, 12), TX - 2.0, -6, 0.4)
place(onset('heavy', length=0.6), 447.6, -10)                                # ドアがバタン
place(fade(cut('drive', 0, 14), 0.1, 3), 448.6, -12)
place(SH[2], 449.8, -12, -0.4); place(SH[3], 452.2, -18, -0.4)                 # 遠ざかる部長の叫び

# ===================== 危険・警報 =====================
for cc in CUES:
    if cc['t0'] < 30 or cc['big'] == 'しゃがめ！': continue
    if cc['kind'] == 'danger': place(cut('sting', 0, 6), cc['t0'] - 0.05, -9)
place(cut('success', 0, 8), 461.1, -8)     # 逃走成功！

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
