# 効果音ミックス（ブロックの世界、ゾンビの夜から逃げろ！）
# 使い方: node export_timeline.mjs > timeline.json ; python3 mix_audio.py timeline.json <効果音フォルダ> <出力.wav>
# 効果音は Epidemic Sound（Higgsfield 経由で取得、sfx_ids.txt 参照）。音源ファイル自体はリポジトリに入れない。
import json, subprocess, sys
import numpy as np

TL, SFX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.load(open(TL))
SR, DUR = 48000, float(d['DUR'])
N = int(SR * DUR)
SEGS, ST, PORTAL, PIT, CRAFT, GOAL = d['SEGS'], d['STORY'], d['PORTAL'], d['PIT'], d['CRAFT'], d['GOAL']
rng = np.random.default_rng(7)
segs = lambda tp: [s for s in SEGS if s['type'] == tp]
reps = lambda s: [s['t0r'] + k * s['period'] for k in range(s['reps'])]

def load(name, af=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SFX}/{name}.mp3'] + (['-af', af] if af else []) + ['-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
NAMES = ['night', 'groan', 'groan2', 'horde', 'growl', 'punch', 'woodbreak', 'pickup', 'craft', 'pick', 'stonebreak', 'row', 'cart', 'lava', 'portal', 'sand', 'place', 'fuse', 'boom',
         'steps', 'snowsteps', 'skate', 'ladder', 'swing', 'hit', 'poof', 'doorbang', 'doorslam', 'rooster', 'sizzle', 'heart', 'success', 'dawn', 'cave', 'blizzard', 'drone', 'pulse', 'river', 'desert']
S = {n: load(n) for n in NAMES}
S['groan_low'] = load('groan', 'asetrate=48000*0.85,aresample=48000')
S['groan_hi'] = load('groan2', 'asetrate=48000*1.12,aresample=48000')
S['boom_far'] = load('boom', 'lowpass=f=700')
for n in ['night', 'horde', 'row', 'cart', 'lava', 'steps', 'snowsteps', 'skate', 'ladder', 'heart', 'dawn', 'cave', 'blizzard', 'drone', 'pulse', 'river', 'desert', 'sizzle']:
    x = S[n]; r = float(np.sqrt(np.mean(x[np.abs(x).max(1) > 1e-4] ** 2))); S[n] = (x * (0.1 / max(r, 1e-6))).astype(np.float32)
out = np.zeros((N, 2), np.float32)
db = lambda x: 10 ** (x / 20)
def fade(x, fi=0.02, fo=0.05):
    x = x.copy(); n = len(x); a, b = min(n, int(fi * SR)), min(n, int(fo * SR))
    if a: x[:a] *= np.linspace(0, 1, a)[:, None]
    if b: x[n - b:] *= np.linspace(1, 0, b)[:, None]
    return x
def trim(x):   # 頭の無音を落とす
    i = np.argmax(np.abs(x).max(1) > 0.02); return x[i:]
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
        w = np.linspace(0, 1, k)[:, None]; res = np.concatenate([res[:-k], res[-k:] * (1 - w) + s[:k] * w, s[k:]])
    return res[:n]
def bed(name, t0, t1, g, fi=1.5, fo=1.5, start=0.0):
    if t1 <= t0: return
    x = loop(name, int((t1 - t0) * SR), start=start); place(fade(x, fi, fo), t0, g)
def short(name, dur, g=0.0): x = trim(S[name])[:int(dur * SR)]; return fade(x, 0.005, min(0.08, dur * 0.3)) * db(g)

sets = {}
for s in SEGS: sets.setdefault(s['set'], [s['t0'], s['t1']]); sets[s['set']][1] = s['t1']
# ---- 環境音 ----
bed('night', 0, sets['R'][1] + 2, -14, 1.0, 3)
bed('river', sets['R'][0] - 6, sets['R'][1] + 1, -14, 3, 2)
bed('cave', sets['C'][0] - 1, PORTAL['in'] + 0.5, -12, 2, 0.5)
bed('lava', PORTAL['in'] + 0.8, PORTAL['out'] + 0.3, -10, 0.8, 0.5)
bed('desert', PORTAL['out'] + 0.5, sets['D'][1] + 2, -14, 1, 3)
bed('blizzard', sets['S'][0] - 2, sets['V'][1], -17, 3, 3)
bed('night', sets['V'][0], GOAL['sun'] + 8, -16, 3, 6, start=40)
bed('dawn', GOAL['sun'] - 2, DUR, -15, 8, 6)
bed('dawn', segs('success')[0]['t0'], DUR, -10, 4, 6, start=10)
bed('drone', ST['rumble'], GOAL['sun'] + 4, -22, 4, 8)
# 危ないとき：低い脈と心臓
dg = np.array(d['danger']); env = np.interp(np.arange(N) / SR, dg[:, 0], dg[:, 1]).astype(np.float32)[:, None]
out += loop('pulse', N) * env * db(-10)
out += loop('heart', N) * env * db(-12)
# ---- 足音（走る区間） ----
for s in SEGS:
    if s['type'] in ('run', 'dash', 'goal') and s['t0'] >= ST['run'] - 2:
        nm = 'snowsteps' if s['set'] in ('S', 'V', 'H') else 'steps'
        bed(nm, s['t0'] + 0.2, s['t1'] - 0.1, -12 if s['type'] == 'run' else -9, 0.4, 0.4, start=rng.uniform(0, 3))
bed('steps', ST['run'] - 1.5, ST['run'] + 2, -12, 0.5, 0.1)
# ---- はじまり：地面からゾンビ ----
place(S['sand'], ST['rumble'], -6); place(S['boom_far'], ST['rumble'] + 0.3, -8)
place(S['groan_low'], ST['rise'], -4, 0.3); place(S['groan'], ST['look'], -3); place(S['horde'], ST['horde'], -5); place(S['growl'], ST['turn'] - 0.5, -4, -0.3)
# ゾンビの声（追われているあいだ、ときどき）
t = ST['run'] + 4
while t < GOAL['crumble']:
    s = next(q for q in SEGS if q['t0'] <= t < q['t1'])
    if s['set'] != 'N' and s['type'] not in ('sword',):
        nm = ['groan', 'groan2', 'groan_low', 'groan_hi', 'growl'][int(rng.integers(5))]
        place(fade(S[nm][:int(3.5 * SR)], 0.02, 0.6), t, -10 + 3 * float(np.interp(t, dg[:, 0], dg[:, 1])), float(rng.uniform(-0.6, 0.6)))
    t += float(rng.uniform(6, 11))
# ---- 森：木をパンチ → 原木 → 作業台 ----
pu = segs('punch')[0]
for k, tk in enumerate(reps(pu)):
    hit = tk + 0.25 * pu['period']; place(short('punch', 0.4), hit, -2 if k % 4 == 3 else -5, 0.15 * (-1) ** k)
    if k % 4 == 3: place(short('woodbreak', 1.2), hit + 0.02, -4); place(short('pickup', 0.6), hit + 0.55, -8)
for cf in CRAFT:
    place(short('craft', 0.9), cf['t'] - 0.5, -6); place(short('craft', 0.9), cf['t'] + 0.1, -7)
    place(S['success'], cf['t'] + 0.8, -10); place(short('pickup', 0.6), cf['t'] + 1.6, -6)
# ---- 川：ボート ----
ro = segs('row')[0]; bed('row', ro['t0'] + 0.5, ro['t1'], -8, 0.8, 1.2)
# ---- 洞窟：つるはしで掘る ----
mn = segs('mine')[0]
for k, tk in enumerate(reps(mn)):
    hit = tk + 0.42 * mn['period']; place(short('pick', 0.5), hit, -5, 0.1 * (-1) ** k)
    if k % 2 == 1: place(short('stonebreak', 1.0), hit + 0.03, -7)
# ---- 坑道：トロッコ ----
pm = segs('pump')[0]; bed('cart', pm['t0'] + 0.4, pm['t1'] - 0.2, -7, 0.6, 1.0)
# ---- ゲート ----
place(S['portal'], PORTAL['in'] - 1.0, -4); place(S['portal'], PORTAL['out'] - 1.0, -5)
# ---- 砂の穴：落ちる → ブロックを積む → 爆弾 ----
place(S['sand'], PIT['fall'] - 0.2, -2); place(S['boom_far'], PIT['fall'] + 0.9, -6)
pl = segs('pillar')[0]
for tk in reps(pl): place(short('place', 0.4), tk + 0.5 * pl['period'], -4)
for i, tb in enumerate(PIT['boom']):
    place(short('fuse', 1.5), tb - 1.6, -8, 0.3 * (-1) ** i); place(S['boom'], tb, -2 + i * -1.5, 0.3 * (-1) ** i)
# ---- 凍った湖：スケーター ----
sk = segs('skater')[0]
for i, e in enumerate(sk['ev']): place(fade(S['skate'][int(rng.uniform(0, 30) * SR):][:int(1.1 * SR)], 0.05, 0.4), e - 0.3, -8, 0.5 * (1 if i % 2 else -1))
# ---- 崖のはしご ----
cl = segs('climb')[0]; bed('ladder', cl['t0'] + 1.0, cl['t1'] - 0.5, -8, 0.4, 0.6)
# ---- 囲まれて剣で戦う ----
for f in segs('sword'):
    place(S['horde'], f['t0'] - 0.8, -6); place(S['growl'], f['t0'] + 0.5, -8, 0.4)
    for j, e in enumerate(f['ev']):
        pan = 0.5 * (1 if j % 2 else -1)
        place(short('swing', 0.5), e - 0.18, -6, pan); place(short('hit', 0.6), e, -4, pan)
        place(fade(S['groan_hi'][:int(1.2 * SR)], 0.01, 0.4), e + 0.05, -10, pan); place(short('poof', 0.8), e + 0.5, -7, pan)
# ---- 扉を押さえる ----
ps = segs('push')[0]; place(short('doorslam', 1.2), ps['t0'] + 1.3, -3)
for k, tk in enumerate(reps(ps)): place(short('doorbang', 0.7), tk + 0.15 * ps['period'], -5 - (k % 3), 0.2)
# ---- 朝：ゾンビが燃えてくずれる ----
place(S['rooster'], GOAL['burn'] - 1.0, -8); bed('sizzle', GOAL['burn'], GOAL['crumble'] + 3, -9, 0.5, 2)
for i in range(6): place(short('poof', 0.8), GOAL['crumble'] + i * 0.45, -8, float(rng.uniform(-0.6, 0.6)))
place(S['success'], T_succ := segs('success')[0]['t0'], -4)
# ---- 仕上げ ----
pk = float(np.abs(out).max())
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', 'volume=9dB,alimiter=limit=0.7:attack=3:release=80,loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', str(SR), OUT], input=out.astype(np.float32).tobytes(), check=True)
print('mixed', OUT, round(DUR, 1), 'peak', round(pk, 2))
