"""効果音・BGMをすべて計算で合成し、ナレーションと混ぜる(外部素材なし)
使い方: python3 sound.py <エピソードdir> <出力dir>   ep側の cues.py が cues(at,end,dur) を返す"""
import sys, json, importlib.util
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
ep, out = sys.argv[1:3]; SR = 48000
S = json.load(open(f"{out}/timeline.json")); D = S["duration"]; N = int(D * SR); tt = np.arange(N) / SR
rnd = np.random.default_rng(1); noise = lambda n: rnd.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], "band", fs=SR, output="sos"), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, fs=SR, output="sos"), x)
mix = np.zeros(N)
def put(t, a, g=1.):
    i = int(t * SR); a = a[max(0, -i):]; i = max(0, i); n = min(len(a), N - i)
    if n > 0: mix[i:i + n] += a[:n] * g
T = lambda d: np.arange(int(d * SR)) / SR
def kick(): t = T(.35); return np.sin(2*np.pi*(48*t + 9*(1-np.exp(-t*28)))) * np.exp(-t*11)
def tick(): t = T(.05); return bp(noise(len(t)), 5000, 12000) * np.exp(-t*110)
def impact(): t = T(1.4); return np.sin(2*np.pi*(36*t+14*(1-np.exp(-t*14))))*np.exp(-t*3.2) + .25*lp(noise(len(t)), 900)*np.exp(-t*9)
def pop(): t = T(.12); return np.sin(2*np.pi*(620*t+900*t*t))*np.exp(-t*34)
def good(): t = T(.5); return sum(np.sin(2*np.pi*f*t)*np.exp(-t*8)*(t > d) for f, d in [(784, 0), (1175, .07)])*.6
def bad(): t = T(.4); return np.sign(np.sin(2*np.pi*150*t))*np.exp(-t*7)*.35
def rewind(d): t = T(d); k = t/d; return bp(noise(len(t)), 500, 7000)*np.sin(np.pi*k)**.7*(.6+.4*np.sign(np.sin(2*np.pi*(14+26*k)*t))) + .3*np.sin(2*np.pi*(300*t+900*t*t/d))*np.sin(np.pi*k)
def splash(): t = T(1.3); return bp(noise(len(t)), 250, 4500)*np.minimum(1, t*18)*np.exp(-t*3.4)
def thud(): t = T(.2); return np.sin(2*np.pi*95*t)*np.exp(-t*26)+.4*lp(noise(len(t)), 1500)*np.exp(-t*50)
def glass():
    t = T(.9); a = bp(noise(len(t)), 3000, 14000)*np.exp(-t*20)
    for _ in range(26): f, s = rnd.uniform(2500, 9500), rnd.uniform(0, .3); a += .13*np.sin(2*np.pi*f*t)*np.exp(-np.maximum(0, t-s)*rnd.uniform(18, 45))*(t > s)
    return a
def motor(d): t = T(d); e = np.minimum(1, t*30)*np.minimum(1, (d-t)*30); return lp(np.sign(np.sin(2*np.pi*(118*t+3*np.sin(9*t)))), 900)*e*.35 + bp(noise(len(t)), 700, 2600)*e*.12
def click(): t = T(.06); return bp(noise(len(t)), 1500, 6000)*np.exp(-t*90)
SFX = {k: v for k, v in globals().items() if callable(v)}
spec = importlib.util.spec_from_file_location("cues", f"{ep}/cues.py"); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
at = {l["id"]: l["t0"] for l in S["lines"]}; end = {l["id"]: l["t1"] for l in S["lines"]}
C = m.cues(at, end, D)
for t, name, g, *a in C["hits"]: put(t, SFX[name](*a), g)
env = lambda pts: np.interp(tt, *zip(*pts))
# 環境音: 雨 / エンジン / 水のうねり
mix += bp(noise(N), 900, 9000)*.03*env(C["rain"]) + lp(noise(N), 260)*.35*env(C["water"])*(1+.4*np.sin(2*np.pi*.7*tt))
rpm = env(C["rpm"]); ph = 2*np.pi*np.cumsum(rpm)/SR; mix += lp(np.sin(ph)+.6*np.sin(2*ph+.4)+.4*np.sign(np.sin(ph*.5)), 500)*.07*env(C["engine"])
# BGM: 120BPMの脈動。mute区間は音を抜いて間を作る
B = 60/C["bpm"]; mus = np.zeros(N); on = env(C["music"])
roots = [55, 55, 43.65, 49]
for i in range(int(D/B*2)):
    t0 = i*B/2; f = roots[int(t0/(B*4)) % 4]*2; t = T(B/2*.95); a = lp(2*((f*t) % 1)-1, 700)*np.exp(-t*9)*.17
    j = int(t0*SR); n = min(len(a), N-j)
    if n > 0: mus[j:j+n] += a[:n]
    for nm, gg, ok in (("kick", .5, i % 2 == 0), ("tick", .16, i % 2 == 1)):
        if ok: a = SFX[nm]()*gg; n = min(len(a), N-j); mus[j:j+max(0, n)] += a[:max(0, n)]
pad = lp(sum(np.sin(2*np.pi*f*tt+p) for f, p in [(110, 0), (110.6, 1), (164.8, 2), (220.7, .5)]), 900)*.018
v, vs = sf.read(f"{out}/voice.wav"); v = resample_poly(v, SR//vs, 1)[:N]; v = np.pad(v, (0, N-len(v)))
v = v + .25*bp(v, 2500, 7000)
duck = 1-.62*np.clip(lp(np.abs(v), 5)*9, 0, 1)
a = mix*(.55+.45*duck) + (mus+pad)*on*duck + v*1.7
a = np.tanh(a*1.1); a *= .89/np.abs(a).max(); a[-int(.25*SR):] *= np.linspace(1, 0, int(.25*SR))
sf.write(f"{out}/audio.wav", np.stack([a, a], 1), SR)
