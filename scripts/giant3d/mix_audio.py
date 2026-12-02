# 効果音ミックス：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
# 使い方: python3 mix_audio.py <timeline.json> <効果音フォルダ> <出力.wav>
# 効果音は Epidemic Sound（Higgsfield 経由で取得）。音源ファイル自体はリポジトリに入れない。
import json, subprocess, sys
import numpy as np

TL, SFX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SR, DUR = 48000, 388.0
N = int(SR * DUR)
d = json.load(open(TL))
rows = d['rows']                     # 20Hz: [speed, type, look, gap, camY]
tt = np.arange(len(rows)) / 20.0
speed = np.array([r[0] for r in rows]); typ = [r[1] for r in rows]; gap = np.array([r[3] for r in rows])
rng = np.random.default_rng(7)

def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SFX}/{name}.mp3', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
S = {n: load(n) for n in ['run_dirt', 'run_conc', 'breath_run', 'pant', 'breath_calm', 'jungle', 'river', 'waterfall', 'splash', 'underwater',
                         'chest', 'gorilla', 'giantsteps', 'trex', 'monster', 'volcano', 'lava', 'tunnel', 'city', 'octo', 'debris', 'wind',
                         'birds', 'drink', 'whoosh', 'rumble',
                         'roar_deep', 'roar_screech', 'roar_yell', 'scream_deep', 'growl', 'heavysteps', 'bigstep', 'crash', 'collapse', 'slimy', 'rain',
                         'bgm1', 'bgm2', 'bgm3', 'bgm_end', 'pop', 'alert', 'jingle', 'fanfare']}
# ループ素材（環境音・足音・息）は音量をそろえる（RMS -20dBFS）。単発の効果音は元の音量差を生かす
for n in ['run_dirt', 'run_conc', 'breath_run', 'breath_calm', 'jungle', 'river', 'waterfall', 'volcano', 'lava', 'tunnel', 'city', 'birds', 'rain', 'bgm1', 'bgm2', 'bgm3', 'bgm_end']:
    x = S[n]; r = float(np.sqrt(np.mean(x[np.abs(x).max(1) > 1e-4] ** 2))); S[n] = (x * (0.1 / max(r, 1e-6))).astype(np.float32)
out = np.zeros((N, 2), np.float32)
db = lambda x: 10 ** (x / 20)
def cut(name, a, b): s = S[name]; return s[int(a * SR):int(b * SR)]
def fade(x, fi=0.02, fo=0.05):
    x = x.copy(); n = len(x); a, b = min(n, int(fi * SR)), min(n, int(fo * SR))
    if a: x[:a] *= np.linspace(0, 1, a)[:, None]
    if b: x[n - b:] *= np.linspace(1, 0, b)[:, None]
    return x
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
def env_bed(name, gain_fn, t0, t1, start=0.0):
    """gain_fn(20Hzの時刻配列) -> 線形ゲイン"""
    x = loop(name, int((t1 - t0) * SR), start=start)
    ts = np.arange(t0, t1, 0.05); g = gain_fn(ts)
    env = np.interp(t0 + np.arange(len(x)) / SR, ts, g).astype(np.float32)
    place(x * env[:, None], t0)
at = lambda arr, ts: np.interp(ts, tt, arr)
def smooth(g, sec=0.3):
    k = max(1, int(sec * 20)); return np.convolve(g, np.ones(k) / k, mode='same')

SEGS = d['SEGS']
evs = lambda tp: [e for s in SEGS if s['type'] == tp for e in s.get('ev', [])]
JUMPS = [(e, 0.8) for e in evs('jump')] + [(e, 1.1) for e in evs('roofjump')]
FOOT = {'intro', 'run', 'jump', 'duck', 'side', 'eruption', 'cave', 'subway', 'stairs', 'ramp', 'roofjump', 'sprint', 'finale', 'highknees', 'cliff'}
EXER = {'squat', 'highknees', 'airchair', 'plank', 'burpee', 'usagi', 'side', 'jump', 'duck', 'roofjump', 'sprint'}
type_at = lambda ts: [typ[min(len(typ) - 1, int(round(t * 20)))] for t in ts]

# ===================== 環境音 =====================
bed('jungle', [(0, -40), (2, -13), (112, -13), (116.6, -15), (119, -26), (128, -28), (133, -95)])
bed('river', [(118.6, -95), (119.3, -15), (130, -15), (134, -7), (135.6, -9), (138.5, -95)])
bed('waterfall', [(124, -95), (128, -30), (133, -14), (135.5, -5), (138.3, -4), (139.5, -8), (145, -15), (150, -24), (156, -95)])
bed('volcano', [(137, -95), (141, -22), (241, -20), (242.3, -8), (250, -9), (253, -20), (256.5, -95)], start=3)
bed('lava', [(143, -95), (148, -26), (250, -24), (251.5, -12), (255.5, -12), (257.5, -95)])
bed('tunnel', [(255, -95), (256.5, -12), (266, -13), (269.5, -18), (271.5, -95)])
bed('city', [(268.5, -95), (271.5, -13), (355, -14), (364, -17), (372, -26), (378, -95)])
bed('rain', [(270.5, -95), (272.5, -16), (356, -17), (362, -30), (364, -95)])
bed('birds', [(362, -95), (368, -20), (376, -14), (388, -16)])
# 落下の風切り音（崖ダイブ・滝）
place(fade(cut('wind', 2.0, 2.0 + d['T_SPLASH1'] - d['T_CLIFF'] + 0.2), 0.05, 0.15), d['T_CLIFF'], -6)
place(fade(cut('wind', 1.5, 1.5 + d['T_SPLASH2'] - d['T_FALL'] + 0.2), 0.05, 0.15), d['T_FALL'], -4)
for e in evs('roofjump'): place(fade(cut('wind', 3.0, 4.4), 0.2, 0.4), e - 0.1, -16)
# 着水
for ts in (d['T_SPLASH1'], d['T_SPLASH2']):
    place(fade(cut('splash', 0.1, 3.0)), ts - 0.12, 0)
    place(fade(cut('underwater', 0.1, 1.7), 0.05, 0.3), ts + 0.15, -6)

# ===================== 足音（走る・歩く・階段） =====================
def foot_gain(ts):
    sp = at(speed, ts); tp = type_at(ts)
    g = np.clip((sp - 1.4) / 5, 0, 1) * np.array([1.0 if x in FOOT else 0.0 for x in tp])
    for e, L in JUMPS: g[(ts > e - 0.05) & (ts < e + L - 0.05)] = 0      # 空中は無音
    g[(ts > d['T_CLIFF'] - 0.1)] *= (ts[(ts > d['T_CLIFF'] - 0.1)] > 145.5)  # 水中〜上陸まで無音
    return smooth(g, 0.25) * db(-11)
env_bed('run_dirt', foot_gain, 0, 256.2)
env_bed('run_conc', foot_gain, 256.2, 372)
# ジャンプの着地：足音1歩ぶんを強めに
for e, L in JUMPS:
    src = 'run_dirt' if e < 256 else 'run_conc'; place(fade(cut(src, 1.0, 1.35), 0.005, 0.1), e + L - 0.03, -6)

# ===================== 息（走ると荒く、休むと深呼吸） =====================
def breath_gain(ts):
    tp = type_at(ts); sp = at(speed, ts)
    effort = np.array([1.0 if x in EXER else 0.0 for x in tp]) + np.clip((sp - 3) / 5, 0, 1) * np.array([1.0 if x in FOOT else 0.0 for x in tp])
    effort = np.clip(effort, 0, 1)
    tired = np.clip((ts % 1000) / 388 * 1.5, 0, 1) * 0.6 + 0.4           # 後半ほど疲れて大きく
    g = effort * tired
    g[(ts < 15)] = 0; g[(ts > d['T_CLIFF']) & (ts < 146.5)] = 0; g[(ts > 258.4) & (ts < 265)] = 0; g[ts > 369.5] = 0
    return smooth(g, 1.0) * db(-15)
env_bed('breath_run', breath_gain, 0, 372)
# 休憩：まず荒い息 → 落ち着いた深呼吸
place(fade(cut('pant', 0.0, 6.5), 0.3, 1.2), d['T_SPLASH1'] + 1.2, -12)
place(fade(loop('breath_calm', int(9.5 * SR)), 1.0, 1.5), 122.5, -10)
place(fade(cut('pant', 0.0, 3.0), 0.2, 1.0), 258.4, -11)
place(fade(cut('drink', 0.0, 3.25), 0.02, 0.2), 260.9, -5)
place(fade(cut('breath_calm', 0.0, 3.6), 0.3, 0.8), 262.8, -9)
place(fade(cut('pant', 0.0, 11.6), 0.3, 1.5), 370.2, -10)
place(fade(loop('breath_calm', int(8.5 * SR)), 1.0, 2.5), 379.0, -9)
place(fade(cut('pant', 6.5, 11.6), 0.2, 1.0), 155.0, -16)   # もも上げ前に息切れ

# ===================== 怪獣：地響き・足音・咆哮 =====================
for t0 in (5.6, 146.6, 272.0): place(fade(cut('rumble', 0.5, 11.0), 0.8, 2.0), t0, -4)
STOMP = fade(cut('giantsteps', 1.95, 4.6), 0.005, 0.6)
def stomps(t0, t1, period, gmin=-30):
    t = t0
    while t < t1:
        gp = float(np.interp(t, tt, gap)); g = max(gmin, -4 - 22 * np.log10(max(gp, 12) / 15))
        place(resample(STOMP, rng.uniform(0.9, 1.1)), t, g + rng.uniform(-1.5, 1.5), pan=rng.uniform(-0.15, 0.15)); t += period * rng.uniform(0.92, 1.08)
stomps(8.6, 111.8, 0.85)           # ゴリラ（追いかけてくる）
stomps(115.3, 116.6, 0.45, -8)     # 崖のふちへ突進
stomps(148.0, 176.0, 0.95)         # ティラノ
stomps(176.0, 190.0, 1.9, -14)     # 空気椅子中：ゆっくり嗅ぎまわる
for e in (193.5, 194.2): place(STOMP, e, 3); place(fade(cut('debris', 0.2, 1.6), 0.01, 0.4), e + 0.05, -6)   # 見つかって岩の前へ踏みこむ
stomps(197.2, 242.0, 0.95)
for e in d['STOMPS']: place(STOMP, e - 0.05, 2); place(fade(cut('debris', 0.2, 1.6), 0.01, 0.4), e, -10)
# ゴリラ
place(fade(cut('gorilla', 12.8, 15.6), 0.02, 0.4), 10.6, 0)        # 現れた！
place(fade(cut('gorilla', 9.4, 11.2), 0.02, 0.3), 14.4, -2)
place(fade(cut('gorilla', 2.9, 4.2), 0.02, 0.3), 49.0, -6)
for i, e in enumerate(evs('duck')):
    place(fade(cut('gorilla', [0.05, 1.45, 4.4, 5.85, 7.95][i % 5], [1.05, 2.15, 5.35, 7.05, 8.8][i % 5]), 0.02, 0.2), e - 0.95, -8)
    place(fade(cut('whoosh', 0.3, 2.6), 0.02, 0.3), e - 1.3, -3)   # 腕が頭上をかすめる
place(fade(cut('chest', 0.5, 3.3), 0.02, 0.3), 112.1, 0); place(fade(cut('chest', 0.5, 3.3), 0.02, 0.3), 113.6, 0)
place(fade(cut('gorilla', 9.4, 12.2), 0.02, 0.5), 115.0, 0)
place(fade(cut('gorilla', 12.8, 15.6), 0.02, 0.6), 120.5, -10)    # 川に落ちたあと崖の上で吠える
# ティラノ
place(fade(cut('trex', 0.0, 5.7), 0.02, 0.6), 149.2, 2)          # 現れた！
place(fade(cut('monster', 1.6, 5.0), 0.02, 0.5), 151.0, -8)
for e in evs('side'): place(fade(cut('whoosh', 0.6, 2.6), 0.02, 0.3), e - 1.1, -6); place(fade(cut('monster', 10.3, 11.3), 0.01, 0.2), e - 0.35, -10)
place(fade(cut('monster', 10.3, 12.8), 0.02, 0.5), 229.3, -4)
place(fade(cut('monster', 1.6, 5.0), 0.02, 0.6), 242.5, 0)       # 噴火と同時に咆哮
place(fade(cut('rumble', 1.0, 9.0), 0.2, 2.0), 242.0, -2)
for t in (243.2, 245.0, 247.1, 249.3): place(fade(cut('debris', 3.8, 6.2), 0.01, 0.5), t, -9)
# タコ怪獣
place(fade(cut('octo', 0.0, 3.3), 0.02, 0.6), 275.7, 2)          # 現れた！
place(fade(cut('monster', 10.3, 12.8), 0.02, 0.6), 276.4, -6)
place(fade(cut('splash', 0.1, 3.0), 0.05, 1.0), 274.0, -12)
place(fade(cut('octo', 0.0, 3.3), 0.02, 0.6), 279.0, -6)
# 触手の攻撃：なぎ払い（ブンッ＋ぬめった音）→ ビルの1階に激突（ガラスと破片）
BUR = [sg for sg in SEGS if sg['type'] == 'burpee'][0]; PU = [sg for sg in SEGS if sg['type'] == 'usagi'][0]
for k in range(BUR['reps']):
    r0 = BUR['t0'] + k * BUR['period']
    place(fade(cut('whoosh', 0.0, 3.0), 0.02, 0.3), r0 + 0.5, 0)                       # 頭上をなぎ払う
    place(fade(cut('slimy', 2.0 + k * 2.5, 3.6 + k * 2.5), 0.05, 0.3), r0 + 0.8, -4)
    place(fade(cut('crash', 0.5, 3.5), 0.005, 0.6), r0 + 1.55, -3, pan=0.5 if k % 2 else -0.5)
    place(fade(cut('debris', 3.8, 6.4), 0.005, 0.5), r0 + 2.0, -6)                    # 足元をはらう：道路をこする音
    place(fade(cut('whoosh', 0.3, 2.6), 0.02, 0.3), r0 + 1.8, -2)
    place(fade(cut('bigstep', 0.1, 1.3), 0.005, 0.3), r0 + 2.15, -4)
for k in range(PU['reps']):
    r0 = PU['t0'] + k * PU['period']                                                   # 兎跳び：足もとをはらう触手を跳んでかわす
    place(fade(cut('whoosh', 0.3, 2.6), 0.02, 0.3), r0 + 0.85, -1)
    place(fade(cut('debris', 3.8, 6.4), 0.005, 0.5), r0 + 1.0, -5, pan=0.4 if k % 2 else -0.4)
    place(fade(cut('slimy', 9.0 + k * 1.2, 10.4 + k * 1.2), 0.05, 0.3), r0 + 1.1, -7)
    place(fade(cut('bigstep', 0.1, 1.3), 0.005, 0.3), r0 + 1.62, -9)                  # 着地
# タコがはって追ってくる：腕が道路を叩くドスン音
t = 280.5
while t < 356:
    gp = float(np.interp(t, tt, gap)); g = max(-26, -2 - 22 * np.log10(max(gp, 12) / 15))
    place(resample(fade(cut('bigstep', 0.1, 1.3), 0.005, 0.3), rng.uniform(0.75, 0.95)), t, g, pan=rng.uniform(-0.3, 0.3)); t += rng.uniform(1.1, 1.7)
for t in (301.5, 323.5, 345.5): place(fade(cut('octo', 0.0, 3.3), 0.02, 0.6), t, -7)
place(fade(cut('octo', 0.0, 3.3), 0.02, 0.6), 358.8, 0)          # うしろ！！
place(fade(cut('whoosh', 0.0, 3.0), 0.02, 0.3), 359.4, 0)
place(fade(cut('debris', 7.3, 11.0), 0.005, 0.8), 360.45, 2)
place(fade(cut('rumble', 1.0, 6.0), 0.1, 2.0), 360.4, -4)
place(fade(cut('monster', 1.6, 5.0), 0.02, 1.0), 364.5, -10)     # 朝日で海へ帰っていく

# ===================== 追加：爆音の咆哮・ドスドス足音 =====================
HEAVY = [fade(cut('heavysteps', 0.15, 3.6), 0.005, 0.8), fade(cut('heavysteps', 3.95, 7.5), 0.005, 0.8), fade(cut('heavysteps', 7.9, 11.0), 0.005, 0.8)]
BIG = fade(cut('bigstep', 0.1, 1.3), 0.005, 0.3)
def heavy(t0, t1, period, base=-2):
    t, i = t0, 0
    while t < t1:
        gp = float(np.interp(t, tt, gap)); g = max(-24, base - 20 * np.log10(max(gp, 12) / 15))
        place(resample(HEAVY[i % 3], rng.uniform(0.85, 1.0)), t, g); place(resample(BIG, rng.uniform(0.8, 0.95)), t, g - 2)
        t += period * rng.uniform(0.9, 1.1); i += 1
heavy(8.8, 111.5, 1.7)       # ゴリラ：ドス、ドス
heavy(148.2, 176.0, 1.9)     # ティラノ
heavy(176.5, 190.0, 3.6, -8)
heavy(193.5, 194.3, 0.7, 2)
heavy(197.4, 242.0, 1.9)
ROARS = {'deep': lambda: fade(cut('roar_deep', 0.0, 2.66), 0.01, 0.4), 'screech': lambda: fade(cut('roar_screech', 0.0, 3.07), 0.01, 0.4),
         'yell1': lambda: fade(cut('roar_yell', 0.05, 2.4), 0.01, 0.4), 'yell2': lambda: fade(cut('roar_yell', 2.75, 4.7), 0.01, 0.4), 'yell3': lambda: fade(cut('roar_yell', 5.05, 6.5), 0.01, 0.4),
         'scream': lambda: fade(cut('scream_deep', 0.3, 6.5), 0.05, 1.2), 'growl': lambda: fade(cut('growl', 0.2, 5.6), 0.2, 0.8)}
def roar(name, t, g=0, pitch=1.0): place(resample(ROARS[name](), pitch), t, g)
# ゴリラ（低めに）
roar('deep', 10.7, 2, 0.8); roar('yell1', 14.5, 0, 0.75); roar('growl', 26, -8, 0.8); roar('deep', 40.5, -2, 0.8); roar('yell2', 49.1, 0, 0.75)
roar('growl', 70, -6, 0.75); roar('deep', 84, -4, 0.8); roar('yell3', 98.5, -2, 0.75); roar('scream', 114.8, -2, 0.75)
# ティラノ（高い叫び＋低い咆哮を重ねる）
roar('screech', 149.3, 2, 0.9); roar('deep', 149.6, 0, 0.7); roar('yell1', 160, -6, 0.85); roar('growl', 181, -8, 0.7)
roar('growl', 192.3, -4, 0.75); roar('screech', 193.6, 4, 0.85); roar('deep', 193.8, 3, 0.7)
for e in evs('side'): roar('yell3', e - 0.45, -2, 0.9); place(fade(cut('roar_deep', 0.0, 0.9), 0.01, 0.3), e - 0.2, 0)   # 目の前で噛みつく
roar('yell2', 212, -6, 0.85); roar('deep', 229.4, 0, 0.7); roar('scream', 242.6, 0, 0.8)
# タコ怪獣（ぬめった低い咆哮）
roar('scream', 275.6, 3, 0.65); roar('deep', 276.2, 0, 0.6); roar('growl', 281.0, -4, 0.6); roar('yell1', 301.4, -2, 0.6)
roar('deep', 312, -6, 0.6); roar('scream', 323.4, -2, 0.62); roar('yell2', 345.4, -2, 0.62); roar('screech', 358.8, 2, 0.6); roar('deep', 359.2, 2, 0.55)
place(fade(cut('slimy', 0.0, 8.0), 0.5, 1.5), 274.5, -8)
place(fade(cut('collapse', 1.0, 9.0), 0.05, 2.0), 360.4, -2)   # 屋上を叩きつけてビルが崩れる
for t0 in (275.4, 301.2): place(fade(cut('rumble', 1.0, 5.0), 0.1, 1.5), t0, -6)

# ===================== v10：画面演出の効果音（黒画面の切り替え） =====================
for t0 in (0.6, 144.2, 272.2, 370.2): place(fade(cut('whoosh', 0.0, 1.6), 0.01, 0.4), t0 - 0.1, -4)   # 黒画面＋集中線


# ===================== v12：ステージごとのBGM =====================
M = -1    # BGMの基本音量（v14：はっきり聞こえるよう +10dB）
bed('bgm1', [(0.3, -90), (2.5, M), (110, M), (119, M - 4), (139, M - 6), (144.6, -90)])
bed('bgm2', [(143.8, -90), (146.5, M), (240, M), (251, M - 2), (266, M - 5), (272.6, -90)])
bed('bgm3', [(271.8, -90), (274.5, M), (356, M + 1), (369, M + 1), (370.6, -90)])
bed('bgm_end', [(370.0, -90), (371.2, M + 1), (384, M + 1), (388, -90)])

# ===================== v12：テロップの効果音 =====================
pop = fade(S['pop'][:int(0.6 * SR)], 0.002, 0.15)
alert = fade(cut('alert', 0.0, 0.9), 0.005, 0.3)
jingle = fade(S['jingle'][:int(2.6 * SR)], 0.005, 0.4)
GAIN = {'rv': (pop, -6, 1.0), 'seg': (pop, -8, 1.0), 'ev': (pop, -8, 1.12), 'side': (pop, -8, 1.12), 'rep': (pop, -15, 1.25), 'warn': (alert, -11, 1.0), 'praise': (jingle, -7, 1.0)}
last = -9
for t0, kind in sorted(d['CUES']):
    if kind not in GAIN or t0 - last < 0.35: continue
    x, g, r = GAIN[kind]
    place(resample(x, r) if r != 1 else x, t0, g); last = t0
place(fade(S['fanfare'], 0.005, 0.5), 370.3, -3)   # FINISH!!

# ===================== マスター：簡易リミッター → 書き出し =====================
mx = np.abs(out).max(); print('peak before', mx)
out = np.tanh(out * 1.2) / np.tanh(1.2)
out *= 0.89 / max(1e-6, np.abs(out).max())
fi, fo = int(0.5 * SR), int(3 * SR); out[:fi] *= np.linspace(0, 1, fi)[:, None]; out[-fo:] *= np.linspace(1, 0, fo)[:, None]
pcm = (out * 32767).astype('<i2')
p = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', OUT], input=pcm.tobytes(), check=True)
print('wrote', OUT)
