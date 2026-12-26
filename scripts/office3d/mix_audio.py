# 効果音ミックス（部長から逃げろ v3：執務室→廊下→止まったエスカレーター→ロビーのゲート→シャッター→地下駐車場→夜の街→タクシー）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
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
NAMES = ['office', 'city', 'alarm', 'steps', 'stepsmetal', 'boots', 'bootsfar', 'shout', 'grunt', 'notify', 'shutter', 'lobby', 'gatebuzz', 'splash', 'cardoor',
         'garage', 'carstop', 'drive', 'heavy', 'beep', 'whoosh', 'sting', 'tension', 'heart', 'drone', 'ending', 'success',
         'papers', 'slam', 'pushbar', 'slide', 'fireexit', 'wooddoor']
S = {n: load(n) for n in NAMES}
S['office_far'] = load('office', 'lowpass=f=600')
S['alarm_far'] = load('alarm', 'lowpass=f=1200')
S['boots_far'] = load('bootsfar', 'lowpass=f=1500')
S['city_in'] = load('city', 'lowpass=f=450')
S['boots_echo'] = load('boots', 'aecho=0.8:0.7:60|120:0.4|0.25')
for n in ['office', 'office_far', 'city', 'city_in', 'alarm', 'alarm_far', 'steps', 'stepsmetal', 'boots', 'boots_far', 'boots_echo', 'lobby', 'garage', 'tension', 'heart', 'ending', 'drone', 'shutter']:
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
ST = d['STORY']; TX = d['TAXI']; SH_ = d['SHUT']
segs = lambda tp: [s for s in SEGS if s['type'] == tp]
setspan = lambda k: (min(s['t0'] for s in SEGS if s['set'] == k), max(s['t1'] for s in SEGS if s['set'] == k))
MT = np.array(d['METER'])
meter = lambda t: float(np.interp(t, MT[:, 0], MT[:, 1]))

# ===================== 環境音（場所ごと） =====================
a, b = setspan('A'); bed('office', [(0, OFF), (0.8, -26), (b - 0.5, -26), (b, OFF)])
a, b = setspan('E'); bed('office', [(a, OFF), (a + 0.6, -27), (b - 0.5, -27), (b, OFF)], start=13)
a, b = setspan('C'); bed('office_far', [(a, OFF), (a + 0.6, -25), (b - 0.5, -25), (b, OFF)]); bed('lobby', [(a, OFF), (a + 2, -32), (b, -28), (b + 0.5, OFF)], start=20)
a, b = setspan('B'); bed('city_in', [(a, OFF), (a + 0.6, -28), (205, -30), (212, OFF)]); bed('lobby', [(205, OFF), (212, -24), (b - 0.5, -26), (b, OFF)], start=40)
a, b = setspan('G'); bed('garage', [(a, OFF), (a + 0.8, -22), (b - 0.5, -22), (b, OFF)])
a, b = setspan('H'); bed('city', [(a, OFF), (a + 1, -19), (TX['go'], -19), (TX['go'] + 1.5, OFF)]); bed('city_in', [(TX['stop'] + 1.5, OFF), (TX['stop'] + 2.5, -24), (493, -27), (495, OFF)])
# 非常ベル（執務室で鳴りだし、離れるほど遠く）／シャッターの警報
bed('alarm', [(ST['alarm'], OFF), (ST['alarm'] + 0.3, -21), (60, -26), (110, -28), (111, OFF)], start=2)
bed('alarm_far', [(110, OFF), (111, -32), (255, -34), (256, OFF)], start=5)
bed('alarm', [(SH_['t0'] + 7.5, OFF), (SH_['t0'] + 8, -22), (SH_['close'], -20), (SH_['close'] + 0.4, OFF)], start=4)

# ===================== 部長の足音（距離メーターに合わせて近づく・遠のく） =====================
tt = np.arange(ST['alarm'], TX['go'] + 1.0, 0.25)
def bg(t):
    if SH_['close'] < t < 286: return OFF                  # シャッターの向こう
    if 57.0 < t < 83.4: return OFF                          # かくれている間は、別の足音（歩く）
    return float(np.clip(-6 - 0.75 * (meter(t) - 6), -34, -7))
keys = [(ST['alarm'] - 0.5, OFF)] + [(float(t), bg(t)) for t in tt] + [(TX['go'] + 1.5, OFF)]
for (t0, t1, nm) in [(28, 150, 'boots'), (150, 180, 'boots_echo'), (180, 270.5, 'boots'), (286, 340, 'boots_echo'), (340, TX['go'] + 1.5, 'boots')]:
    kk = [(t0, OFF)] + [k for k in keys if t0 + 0.3 < k[0] < t1 - 0.3] + [(t1, OFF)]
    if len(kk) > 2: bed(nm, kk, start=t0 % 5)
SH = [onset('shout', length=1.6, nth=k) for k in range(4)]; GR = [onset('grunt', length=1.3, nth=k) for k in range(4)]
for i, (a, dd) in enumerate(d['LOOKS']):                     # 振り返ると部長がいる
    bed('boots_far', [(a - 0.5, OFF), (a + 0.3, -9), (a + dd, -11), (a + dd + 1.5, OFF)], start=a % 6)
    place(cut('sting', 0, 5), a + 0.85, -13)
    place(SH[i % 4] if i % 2 == 0 else GR[i % 4], a + 0.45, -8, 0.2)

# ===================== 音楽 =====================
bed('drone', [(0, OFF), (2, -30), (12, -30), (ST['look'], -24), (ST['eye'], -18), (ST['run'], -22), (30, -29), (TX['go'], -28), (TX['go'] + 4, OFF)])
tk = [(ST['run'] - 0.4, OFF), (ST['run'], -18)]
for s in SEGS:
    if s['t0'] < 30 or s['t0'] >= 420: continue
    g = {'dash': -14, 'run': -19, 'slow': -25, 'knee': -18, 'squat': -20, 'jump': -18, 'wallsit': -32}.get(s['type'], -20)
    tk += [(s['t0'] + 0.3, g), (s['t1'] - 0.3, g)]
tk += [(420.5, -20), (TX['go'] + 3, -24), (TX['go'] + 8, OFF)]
bed('tension', sorted(tk))
bed('heart', [(ST['look'], OFF), (ST['eye'], -20), (ST['alarm'] - 0.1, -12), (ST['alarm'], OFF)])
bed('heart', [(110, OFF), (112, -22), (148, -22), (150, OFF)], start=4)          # 廊下：息を整える
bed('heart', [(255, OFF), (256, -18), (SH_['close'], -14), (SH_['close'] + 0.3, OFF)], start=8)
x = loop('ending', int(42 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 4, 39, 42], [0, db(-17), db(-17), 0]).astype(np.float32); place(x * env[:, None], 453)

# ===================== 空気椅子：棚の陰にかくれる（部長が歩いてくる → 真横 → 戻る → 見つかる） =====================
bed('boots_far', [(57.0, OFF), (58.5, -18), (64, -12), (68.8, -8), (69.0, OFF)], start=1)     # 近づく足音（ゆっくり）
bed('boots_far', [(75.5, OFF), (76.0, -10), (81, -16), (82.6, -22), (83.0, OFF)], start=3)   # 戻っていく
bed('heart', [(57.5, OFF), (59.5, -16), (68.8, -11), (75.5, -11), (81.5, -16), (83.3, -13), (83.5, OFF)], start=2)
place(GR[1], 69.6, -13, -0.3); place(GR[3], 73.0, -16, -0.3)                                  # 「……どこ行った」
place(cut('sting', 0, 6), 83.35, -6); place(fade(cut('shout', 0, 2.6), 0.02, 0.3), 83.5, -4, -0.2)   # 「いたぞーー！」
bed('boots', [(84.0, OFF), (84.6, -12), (86.5, -10), (87.0, OFF)], start=2)

# ===================== v7：部長の怒鳴り声（吹き出しごと） =====================
for i, b in enumerate(d.get('SHOUTS', [])):
    far = 0.0
    if b['t'] > TX['go']: far = 9 * min(1, max(0, (b['t'] - TX['go'] - 2) / 7))       # タクシーが離れるほど小さく
    g = -6 - (8 if b.get('quiet') else 0) - 6 * (1 - b['sz']) - far
    clip = fade(cut('shout', 0, min(2.4, b['d'] + 0.5)), 0.02, 0.35) if b['sz'] >= 0.95 and i % 3 == 0 else SH[(i + 1) % 4]
    place(clip, b['t'] - 0.05, g, 0.3 if b['x'] > 0.5 else -0.3)
bed('boots', [(TX['stop'], OFF), (TX['stop'] + 0.6, -9), (TX['giveup'] - 1, -11), (TX['giveup'] + 1.4, OFF)], start=1)   # タクシーを追いかける足音

# ===================== 導入：部長がキレる =====================
place(onset('beep', length=0.4), ST['walk'] - 0.5, -20)
place(onset('grunt', length=1.2, nth=1), ST['look'] + 0.2, -12, -0.2)
place(cut('sting', 0, 6), ST['eye'] - 0.05, -7)
place(GR[0], ST['eye'] + 0.4, -9)
place(onset('papers', length=1.0), ST['land'] - 0.03, -6)                     # 書類の山を、机にドサッ
place(onset('slam', length=1.4), ST['slam'] - 0.01, -1); place(cut('heavy', 0, 2.5), ST['slam'], -14)   # 机をバン！
place(onset('papers', length=1.0), ST['slam'] + 0.08, -12, 0.3)               # 書類が舞い上がる
place(fade(cut('shout', 0, 3.2), 0.02, 0.4), ST['arm'], -3)                   # 「残業してけーーー！！」
place(onset('whoosh', length=0.45), ST['back'] + 0.1, -12)                    # ふり向く

# ===================== v6：丸めた書類をよける（12階）／差し入れをキャッチ（1階） =====================
MV = d['MOVES']
for tt, e in [(40.9, 41.9)] + [(e - 1.0, e + 0.05) for e in MV[0]['ev']]:
    place(onset('grunt', length=0.7, nth=int(tt * 7) % 3), tt - 0.1, -17, -0.2)          # 部長：「うりゃ！」
    place(resample(onset('whoosh', length=0.45), 1.15), e - 0.18, -9, 0.25 if tt != 40.9 else -0.3)   # 横をかすめる
    place(resample(onset('papers', length=0.5), 1.3), e + 0.55, -18)                     # 前の床に落ちる
for e in MV[1]['ev']:
    place(resample(onset('whoosh', length=0.45), 0.85), e - 1.0, -16, 0.3)               # 2 階から放る
    place(resample(onset('steps', length=0.25), 1.6), e, -9)                             # パシッ（両手でキャッチ）
    place(onset('beep', length=0.3), e + 0.12, -22)

# ===================== 扉を開けて、次の場所へ =====================
DR = d['DOORS']
place(onset('pushbar', length=1.6), DR['A'] - 0.82, -6)                       # 非常口の扉
place(onset('slide', length=1.5), DR['E'] - 0.9, -7)                          # エスカレーターへの自動ドア
place(onset('wooddoor', length=1.6), DR['C'] - 0.82, -7)                      # 1階の連絡通路への扉
place(onset('fireexit', length=1.8), DR['B'] - 0.82, -6)                      # 地下駐車場への扉
place(onset('pushbar', length=1.6), DR['G'] - 0.82, -6)                       # 駐車場の出口の扉

# ===================== 自分の足音 =====================
def run_steps(name, t0, t1, g, rate=1.0, start=0.0):
    if t1 <= t0: return
    x = loop(name, int((t1 - t0) * SR * rate) + SR, start=start)
    if rate != 1.0: x = resample(x, rate)
    x = x[:int((t1 - t0) * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 0.3, t1 - t0 - 0.3, t1 - t0], [0, 1, 1, 0]).astype(np.float32)
    place(x * env[:, None], t0, g)
run_steps('steps', ST['walk'], ST['arrive'] + 0.1, -22, 0.6)
run_steps('steps', ST['run'], 30, -14)
run_steps('steps', 56, 58.0, -16, 0.8)
RATE = {'run': 1.0, 'dash': 1.25, 'slow': 0.75, 'squat': 0.7, 'jump': 0.85}
for s in SEGS:
    ty, a, b = s['type'], s['t0'], s['t1']
    if ty == 'knee': run_steps('stepsmetal', a, b, -13, 1.1, start=1); continue
    if ty not in RATE: continue
    if ty == 'dash' and s['set'] == 'H': b = TX['stop'] + 0.3
    run_steps('steps', a, b, -14 if ty != 'slow' else -17, RATE[ty], start=(a * 0.37) % 5)

# ===================== 体の動き：スクワットでバーをくぐる／ジャンプで水たまりを越える =====================
WH = [onset('whoosh', length=0.45, nth=k) for k in range(4)]
wh = lambda t, g=-12, pan=0.0: place(WH[int(rng.integers(0, 4))], t, g, pan)
land = lambda t, g=-10: place(resample(onset('steps', length=0.3), 0.8), t, g)
place(onset('gatebuzz', length=0.6), 226.0, -12); place(onset('gatebuzz', length=0.6), 226.7, -14)
for s in segs('squat'):
    for e in s['ev']: wh(e - 0.5, -15); place(onset('beep', length=0.3), e + 0.2, -24, 0.4)
for s in segs('jump'):
    for i, e in enumerate(s['ev']):
        wh(e - 0.15, -14)
        if i % 2 == 0: place(onset('splash', length=0.8), e + 0.35, -9); land(e + 0.4, -14)
        else: land(e + 0.35, -9)

# ===================== メッセージ通知 =====================
for L in d['LINES']: place(onset('notify', length=1.2), L['t'] - 0.05, -9, 0.3)

# ===================== シャッター =====================
bed('shutter', [(SH_['t0'], OFF), (SH_['t0'] + 0.5, -20), (SH_['pass'] - 1, -14), (SH_['close'] - 0.1, -11), (SH_['close'], OFF)])
place(cut('heavy', 0, 4), SH_['close'], -4)
place(cut('sting', 0, 5), SH_['close'] + 0.05, -12)
place(SH[1], SH_['close'] + 0.9, -12, -0.2)                                  # シャッターの向こうで「待てーー！」
for i in range(4): place(onset('heavy', length=0.5, nth=i % 3), SH_['close'] + 1.8 + i * 0.55, -16 - i)

# ===================== タクシー =====================
place(cut('carstop', 2, 12), TX['stop'] - 2.0, -6, 0.4)
place(onset('cardoor', length=0.6), TX['stop'] + 2.4, -8)
place(fade(cut('drive', 0, 14), 0.1, 3), TX['go'] - 0.2, -11)
place(SH[2], TX['go'] + 1.4, -11, -0.4); place(SH[3], TX['go'] + 4.0, -18, -0.4)       # 遠ざかる部長の叫び

# ===================== 危険・成功 =====================
for cc in CUES:
    if cc['t0'] < 30: continue
    if cc['kind'] == 'danger': place(cut('sting', 0, 6), cc['t0'] - 0.05, -9)
place(cut('success', 0, 8), 461.1, -8)

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
