# 効果音ミックス（コンビニ逃走 v7：雨の夜）：timeline（node で書き出した JSON）に合わせて効果音を配置し、1本の WAV にする。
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

# 水族館版 v1：取り込めなかった音は、この動画用に新規ダウンロードした別の音で代用する
ALIAS = {n: a for n, a in [('drone', 'street'), ('failhit', 'sting'), ('bell', 'sting'), ('clang', 'slam'), ('dawn', 'roof')] if not os.path.exists(f'{SFX}/{n}.mp3')}
def load(name, af=None):
    name = ALIAS.get(name, name)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SFX}/{name}.mp3'] + (['-af', af] if af else []) + ['-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
NAMES = ['store', 'chime', 'door', 'street', 'steps', 'stairs', 'cat', 'punch', 'box', 'freezer', 'roof', 'heart', 'rewind', 'sting',
         'drone', 'tension', 'slam', 'rattle', 'whoosh', 'failhit', 'ending', 'clerk', 'bell', 'clang', 'dawn', 'success', 'alert', 'growl', 'flicker', 'can', 'rain', 'splash', 'thunder', 'scream']
S = {n: load(n) for n in NAMES}
S['rain_in'] = load('rain', 'lowpass=f=700,lowpass=f=700')     # 店の中で聞こえる雨（こもった音）
# ループ素材は音量をそろえる（RMS -20dBFS）。単発の効果音は元の音量差を生かす
for n in ['rain', 'rain_in', 'splash', 'drone', 'tension', 'store', 'street', 'steps', 'stairs', 'freezer', 'roof', 'heart', 'ending', 'clerk', 'dawn']:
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
# 店内（入店〜足踏み〜外へ / 戻ってくる / 巻き戻し後 / 最後）
bed('store', [(0, OFF), (11.5, -36), (14.2, -21), (25.4, -21), (26.0, -27), (30.2, -26), (31.5, OFF)])
bed('street', [(0, -30), (11.5, -28), (14.5, -38), (15, OFF)], start=40)      # 冒頭：夜の外（説明の間）
bed('store', [(209.6, OFF), (210.6, -19), (224.6, -20), (225.1, OFF)], start=10)
bed('store', [(253, OFF), (253.4, -23), (254.6, -25), (255.1, OFF)], start=20)
# 雨（v7）：外は強い雨、店の中ではこもって聞こえる。屋上で夜が明けると止む
bed('rain', [(0, -24), (11.6, -22), (13.6, -24), (14.2, OFF)], start=20)
bed('rain_in', [(13.4, OFF), (14.2, -33), (29.0, -32), (29.8, OFF)], start=40)
bed('rain', [(29.0, OFF), (30.6, -17), (209.4, -17), (210.6, OFF)], start=60)
bed('rain_in', [(209.8, OFF), (210.8, -34), (224.6, -35), (225.0, -42), (248.8, -42), (249.2, -34), (254.8, -34), (255.2, OFF)], start=10)
# 遠雷
for t, g in [(23.6, -14), (26.1, -8), (210.4, -12)]: place(fade(S['thunder'][0:int(6 * SR)], 0.05, 1.0), t, g)   # ガラスのきしむ音・ひび
# 夜の街（ドアを抜けたら外の音へ。店に戻るまで）
bed('street', [(29.6, OFF), (31, -20), (209.5, -21), (210.6, OFF)])
# 倉庫（低いうなり）・冷蔵室（コンプレッサー）
bed('freezer', [(225, OFF), (225.5, -30), (248.6, -30), (249, OFF)], start=10)
bed('freezer', [(255, OFF), (255.4, -15), (282.5, -15), (285, -19), (304.6, -20), (305.1, OFF)])
# 非常階段（ビル風・遠い街）〜屋上
bed('roof', [(305, OFF), (305.6, -24), (334, -20), (336, -15), (450, -16), (456, -21), (470, -27), (493, -28), (495, OFF)])
# 夜明け：鳥の声
bed('dawn', [(452, OFF), (456, -30), (462, -21), (493, -21), (495, OFF)])

# ===================== 音楽 =====================
bed('drone', [(0, OFF), (2, -32), (11.5, -30), (19, -28), (23.5, -21), (25.9, -15), (26.0, -18), (29, -22), (31, -28), (209, -28), (210, -24), (225, -22), (247, -18), (248.9, -18), (249.05, OFF)])
bed('drone', [(253.2, OFF), (254, -26), (282, -22), (305, -26), (335, -26), (450, -26), (452, -30), (455, OFF)], start=20)
# 追われている間の脈打つ緊張
bed('tension', [(29, OFF), (29.3, -17), (33, -21), (169, -21), (170, -15), (209, -15), (210.5, OFF)])
bed('tension', [(282.6, OFF), (283, -15), (304.5, -15), (305, -17), (334, -17), (335, -20), (365, -18), (424, -18), (425, -14), (447.5, -14), (450, OFF)], start=4)
# 心臓の音（見られている・隠れている間）
bed('heart', [(23.2, OFF), (24, -22), (25.9, -12), (26.0, OFF)])
bed('heart', [(228, OFF), (229, -18), (243, -12), (247.4, -8), (248.9, OFF)], start=5)
bed('heart', [(258.5, OFF), (259.5, -20), (275, -14), (282.4, -9), (282.7, OFF)], start=15)
bed('heart', [(448, -14), (450, -16), (454, -26), (457, OFF)], start=25)   # 落ち着いていく
# エンディング
x = loop('ending', int(40 * SR), xf=1.5); env = np.interp(np.arange(len(x)) / SR, [0, 4, 37, 40], [0, db(-14), db(-14), 0]).astype(np.float32); place(x * env[:, None], 455)

# ===================== ドア・チャイム =====================
def door_in(t, g=-12): place(cut('door', 0, 2.2), t - 0.3, g - 4); place(cut('chime', 0, 3.2), t, g)
door_in(13.9, -11)      # 入店
door_in(29.8, -12)      # 外へ飛び出す
door_in(210.3, -13)     # 戻ってきてしまった
door_in(253.4, -15)
place(cut('bell', 0, 6), 25.0, -13)         # 『イ……ラッシャイ……マセ……』
# 振り向くとバケモノ：照明がチカチカ → 叫び＋衝撃 → 缶が床に落ちる
place(cut('flicker', 3.6, 8.0), 25.05, -16)
place(cut('flicker', 10, 13), 26.2, -16)
place(cut('sting', 0, 6), 25.97, -4)
place(cut('failhit', 0, 3), 25.98, -7)
place(cut('growl', 0, 3), 26.05, 0)
# 顔が目の前に迫る瞬間：ゾンビの絶叫（大音量）
_sc = cut('scream', 7.75, 10.3); _sc = fade(_sc * (db(-8) / max(float(np.sqrt(np.mean(_sc ** 2))), 1e-6)), 0.005, 0.4)
place(_sc, 26.3, 3)
place(resample(cut('scream', 8.2, 9.6), 0.8), 26.32, -2, 0.0)   # 低く重ねて太く

# ===================== 足音 =====================
def run_steps(name, t0, t1, g, rate=1.0, start=0.0):
    x = loop(name, int((t1 - t0) * SR / rate) + SR, start=start)
    if rate != 1.0: x = resample(x, rate)
    x = x[:int((t1 - t0) * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 0.3, t1 - t0 - 0.3, t1 - t0], [0, 1, 1, 0]).astype(np.float32)
    place(x * env[:, None], t0, g)
    # 雨の日：外を走る足音には水しぶきを重ねる
    if name == 'steps' and (t0 < 209 or 335 <= t0 < 448):
        w = loop('splash', int((t1 - t0) * SR / rate) + SR, start=0.5)
        if rate != 1.0: w = resample(w, rate)
        w = w[:len(env)]; place(w * env[:len(w), None], t0, g - 3)
run_steps('clerk', 13.4, 18.0, -17, 1.0)      # 店内を歩く（床の足音）
run_steps('clerk', 19.9, 23.4, -17, 1.0)
run_steps('steps', 29.4, 31.2, -12, 1.1)
run_steps('steps', 31.2, 80, -14)
run_steps('steps', 80, 100, -11, 1.18)        # 全力ダッシュ
run_steps('steps', 100, 170, -14)
for a, b in seg('interval')['bursts']: run_steps('steps', a, b + 0.6, -14, 1.25)   # 加速
run_steps('steps', 170, 188.6, -10, 1.25)     # 全力ダッシュ
run_steps('steps', 188.6, 190.3, -14)
run_steps('steps', 170.3, 181, -19, 1.4, start=3.0)   # すぐ後ろの足音
run_steps('steps', 207.6, 212, -14)
run_steps('steps', 212, 223.5, -22, 0.85)     # 分かれ道：その場ランニング
run_steps('steps', 302.8, 305, -13)
run_steps('stairs', 305.4, 334.6, -12)        # 鉄の非常階段
run_steps('steps', 335, 450, -15)
# 倉庫：店員の足音「コツ、コツ」
bed('clerk', [(234.4, OFF), (235, -22), (243, -14), (244.4, -12), (245, OFF)], start=2)
# 階段の下から「カン、カン、カン」
for k, t in enumerate([320.2, 320.95, 321.7, 322.45]): place(resample(cut('clang', 0, 1.2), 0.55), t, -22 + k * 2, -0.2)

# ===================== アクション =====================
WH = [onset('whoosh', length=0.45, nth=k) for k in range(4)]
wh = lambda t, g=-12, pan=0.0: place(WH[int(rng.integers(0, 4))], t, g, pan)
land = lambda t, g=-10: place(resample(onset('steps', length=0.3), 0.8), t, g)
for name in ('skater', 'dodge'):
    for i, e in enumerate(seg(name)['ev']): wh(e - 0.2, -15, -0.5 if i % 2 == 0 else 0.5); land(e + 0.1, -15)   # サイドステップ
for e in seg('tuck')['ev']: wh(e - 0.25, -11); land(e + 0.35, -8)
for e in seg('weave')['ev']: wh(e - 0.2, -12, rng.uniform(-0.3, 0.3))
for i, e in enumerate(seg('hurdle')['ev']):
    wh(e - 0.25, -11); land(e + 0.35, -9)
    if i in (1, 4): place(cut('cat', 0, 2.5), e - 0.6, -9, 0.3 if i == 1 else -0.3)
for e in seg('star')['ev']: wh(e - 0.25, -13); land(e + 0.35, -11)
for e in seg('gap')['ev']: wh(e - 0.3, -9); land(e + 0.55, -6)
PU = [onset('punch', length=0.4, nth=k) for k in range(4)]
wh(188.35, -8, -0.5)   # 横から飛び出してくる
for a, b in seg('interval')['bursts']: wh(a - 0.1, -11)
# つかまれる → パンチ連打で振りほどく
place(PU[1], 190.4, -5)
def mash(g0, g1, step, gain, pitch=1.0, alt=0.25):
    for k, t in enumerate(np.arange(g0, g1, step)):
        x = PU[k % 4] if pitch == 1.0 else resample(PU[k % 4], pitch)
        place(x, t + rng.uniform(-0.03, 0.03), gain + rng.uniform(-2.5, 1.0), alt if k % 2 else -alt)
mash(192.5, 207.5, 0.31, -9)
place(cut('failhit', 0, 3), 207.4, -10)
# 分かれ道：カウントダウンの刻み
for t in np.arange(214, 223.5, 1.0): place(resample(cut('clang', 0, 0.4), 2.2), t, -24)
# 巻き戻し
place(cut('rewind', 0, 4.2), 249, -6)
# 冷蔵室：外から扉がガチャガチャ → 開けられる
place(cut('rattle', 0, 3.0), 268, -11, 0.2)
place(cut('slam', 0, 2.0), 282.55, -6)
# ワンツー＋ハイキック：当たるたびに段ボールが飛ぶ
c = seg('combo')
for r in c['reps_t']:
    for j, h in enumerate([0.28, 0.72, 1.38]):
        t = r + h
        if j < 2: wh(t - 0.12, -15, -0.2 if j == 0 else 0.2); place(PU[(int(r) + j) % 4], t, -10)
        else: wh(t - 0.22, -9); place(resample(PU[3], 0.85), t, -7)
        place(cut('box', 0, 0.9), t + 0.02, -7, rng.uniform(-0.4, 0.4))                   # 蹴られた箱
        place(resample(cut('box', 0, 0.9), 0.9), t + rng.uniform(0.55, 0.8), -11, rng.uniform(-0.6, 0.6))  # 箱が落ちる
place(cut('slam', 0, 2.0), 304.5, -10)      # 裏口
# サイドキックで扉を蹴り閉める
for k, t in enumerate(np.arange(428, 447.5, 1.25)):
    wh(t + 0.2, -12); place(resample(PU[k % 4], 0.75), t + 0.45, -8, 0.3 if k % 2 else -0.3)
    if k % 3 == 0: place(resample(cut('clang', 0, 0.8), 0.8), t + 0.47, -16)
place(cut('slam', 0, 2.0), 447.5, -4)
# 閉まった扉を叩く音 → 止む
for k, t in enumerate([448.3, 449.0, 449.9, 450.9]): place(resample(cut('slam', 0, 1.0), 0.9), t, -12 - 3 * k, 0.4)

# ===================== 怖い瞬間（スティンガー） =====================
STING_SKIP = {'猫！？', 'バケモノ！？'}
for cc in CUES:
    if cc['kind'] == 'danger' and cc['big'] not in STING_SKIP: place(cut('sting', 0, 6), cc['t0'] - 0.05, -9)
# DANGER 画面：警報（巨大生物版と同じ）＋低い衝撃
alert = fade(cut('alert', 0.0, 0.9), 0.005, 0.3)
for cc in CUES:
    if cc['kind'] == 'alarm':
        for k, tt in enumerate(np.arange(cc['t0'], cc['t1'] - 0.3, 0.95)): place(alert, tt, -9 - 1.5 * k)
        place(cut('failhit', 0, 3), cc['t0'] - 0.03, -11)
# 振り返ると、すぐ後ろ：迫る足音（だんだん大きく）＋スティンガー → 前を向いて全力で
for a, d in [(51.4, 3), (91, 3), (175, 3), (410, 3)]:
    x = resample(loop('steps', int(4 * SR), start=5.0), 1.5)[:int(2.8 * SR)]
    env = np.interp(np.arange(len(x)) / SR, [0, 1.3, 2.2, 2.8], [db(-14), db(-4), db(-3), 0]).astype(np.float32)
    place(x * env[:, None], a + 0.1)
    place(cut('sting', 0, 5), a + 0.85, -7)
    run_steps('steps', a + d - 0.5, a + d + 2.6, -11, 1.3)
place(cut('bell', 0, 6), 244.6, -12)        # 倉庫『いらっしゃいませ』
place(cut('sting', 0, 5), 246.6, -8)        # つかまれる
place(cut('success', 0, 6), 461.1, -8)     # 逃走成功！
place(cut('can', 0, 1.2), 26.75, -10, 0.2)  # 落とした缶

# ===================== 仕上げ =====================
out = np.tanh(out * 1.1) / 1.1
peak = float(np.abs(out).max()); out *= 0.95 / max(peak, 1e-6)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, f'peak={peak:.2f}')
