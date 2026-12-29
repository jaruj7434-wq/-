"""台本(script.json) → ナレーション音声 + timeline.json
使い方: python3 voice.py <エピソードdir> <出力dir>
Qwen3-TTS (Apache-2.0) を MODEL_DIR から読む。声は VoiceDesign で1度だけ設計し(ref.wav)、Base で全行をその声に読ませる。
各行 TAKES 回(行ごとに takes で増やせる)録り、聞き取り(Whisper)と標準語アクセント(OpenJTalkの抑揚)に一番近いテイクを選ぶ。
テイクは <出力dir>/takes に残り、台本を変えた行だけ録り直す。"""
import sys, os, json, hashlib, gc, difflib, subprocess
import numpy as np, soundfile as sf, librosa, pyopenjtalk
ep, out = sys.argv[1:3]; MD = os.environ["MODEL_DIR"]; SR = 24000; TAKES = int(os.environ.get("TAKES", 3)); TEMPO = float(os.environ.get("TEMPO", 1.15))
REF_TEXT = "水の事故は、ある日突然起こります。大切なのは、慌てずに、正しい順番で動くことです。"
REF_VOICE = "30代の日本人男性。テレビのドキュメンタリーを担当するプロのナレーター。低めで芯のある、よく通る声。標準語の正確なアクセントで、一語ずつはっきり、自然な抑揚をつけて、テンポよく真剣に語りかける。近いマイクで録音したスタジオ音質、雑音なし。"
S = json.load(open(f"{ep}/script.json")); os.makedirs(f"{out}/takes", exist_ok=True)
say = lambda l: l.get("read", l["say"])  # 読み間違える語は read にひらがなで書く
path = lambda l, k: f"{out}/takes/{hashlib.md5((say(l) + REF_VOICE).encode()).hexdigest()[:10]}_{k}.wav"

def load(name):
    import torch
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(os.cpu_count()); torch.manual_seed(7)
    return Qwen3TTSModel.from_pretrained(f"{MD}/{name}", device_map="cpu", dtype=torch.bfloat16)
ref = f"{MD}/ref.wav"
if not os.path.exists(ref):
    m = load("VoiceDesign"); w, sr = m.generate_voice_design(text=[REF_TEXT] * 2, language=["Japanese"] * 2, instruct=[REF_VOICE] * 2)
    sf.write(ref, w[1], sr); del m; gc.collect()
todo = sorted([(say(l), path(l, k)) for l in S["lines"] for k in range(l.get("takes", TAKES)) if not os.path.exists(path(l, k))], key=lambda x: len(x[0]))
if todo:
    m = load("Base"); p = m.create_voice_clone_prompt(ref_audio=ref, ref_text=REF_TEXT)
    for i in range(0, len(todo), 6):
        b = todo[i:i + 6]; w, sr = m.generate_voice_clone(text=[x[0] for x in b], language=["Japanese"] * len(b), voice_clone_prompt=p)
        for (_, f), a in zip(b, w): sf.write(f, a, sr)
        print(f"{i + len(b)}/{len(todo)}", flush=True)
    del m; gc.collect()

from faster_whisper import WhisperModel
W = WhisperModel("small", compute_type="int8"); kana = lambda s: "".join(c for c in pyopenjtalk.g2p(s, kana=True) if c not in "、。？！?!・ ’")
f0 = lambda a: librosa.pyin(a, fmin=90, fmax=450, sr=16000, hop_length=256)[0]
mf = lambda a: librosa.feature.mfcc(y=a, sr=16000, n_mfcc=20, hop_length=256)[1:]
def trim(a):
    e = librosa.feature.rms(y=a, frame_length=720, hop_length=240)[0]; v = np.where(e > e.max() * .03)[0]
    a = a[max(0, v[0] * 240 - 480): (v[-1] + 1) * 240 + 1200].copy(); a[:120] *= np.linspace(0, 1, 120); a[-720:] *= np.linspace(1, 0, 720); return a
def tight(a, keep=.09):  # 文中の間が長ければ keep 秒まで詰める
    e = librosa.feature.rms(y=a, frame_length=480, hop_length=120)[0]; q = e < e.max() * .035; o = []; i = 0; n = int(keep * SR / 120)
    while i < len(q):
        j = i
        while j < len(q) and q[j] == q[i]: j += 1
        if q[i] and j - i > n and 0 < i and j < len(q): o += [a[i * 120:(i + n // 2) * 120], a[(j - n + n // 2) * 120:j * 120]]
        else: o.append(a[i * 120:j * 120])
        i = j
    return np.concatenate(o)
def faster(a, r):  # 声の高さを変えずに速くする
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", f"rubberband=tempo={r}:pitchq=quality:formant=preserved:transients=crisp", "-f", "f32le", "-"], input=a.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float32).astype(float).copy()
def judge(text, a):
    x = librosa.resample(a, orig_sr=SR, target_sr=16000).astype(np.float32); s = list(W.transcribe(x, language="ja")[0]); hear = "".join(z.text for z in s)
    ok = difflib.SequenceMatcher(None, kana(text), kana(hear)).ratio()
    r, sr = pyopenjtalk.tts(text); r = librosa.resample(r / 32768, orig_sr=sr, target_sr=16000).astype(np.float32)
    A, B = mf(x), mf(r); n = lambda m: (m - m.mean(1, keepdims=True)) / (m.std(1, keepdims=True) + 1e-6)
    wp = librosa.sequence.dtw(n(A), n(B), metric="cosine")[1]; fa, fb = np.log(f0(x)), np.log(f0(r))
    q = np.array([(fa[i], fb[j]) for i, j in wp if i < len(fa) and j < len(fb)]); q = q[~np.isnan(q).any(1)]
    return ok, float(np.nan_to_num(np.corrcoef(q.T)[0, 1])), hear
t = S["lead"]; clips = []
for l in S["lines"]:
    best = None
    for k in range(l.get("takes", TAKES)):
        a = tight(trim(sf.read(path(l, k))[0])); ok, acc, hear = judge(say(l), a); sec = len(a) / SR; rate = len(kana(say(l))) / sec
        score = ok * 2 + acc - .1 * abs(rate - 9); print(f"  {l['id']} {k} 聞取{ok:.2f} 抑揚{acc:.2f} {sec:.2f}s {rate:.1f}字/s {hear}", flush=True)
        if best is None or score > best[0]: best = (score, a, k)
    a = best[1]; print(f"→ {l['id']} take{best[2]}")
    if TEMPO != 1: a = trim(faster(a, TEMPO))
    a = a * (.1 / np.sqrt(np.mean(a[np.abs(a) > .01] ** 2)))
    l["t0"] = round(t, 3); l["t1"] = round(t + len(a) / SR, 3); clips.append((t, a)); t = l["t1"] + l.get("gap", S["gap"])
S["duration"] = round(t + S["tail"], 2); mix = np.zeros(int(S["duration"] * SR) + SR)
for s, a in clips: i = int(s * SR); mix[i:i + len(a)] += a
sf.write(f"{out}/voice.wav", mix[:int(S["duration"] * SR)], SR, subtype="FLOAT")
json.dump(S, open(f"{out}/timeline.json", "w"), ensure_ascii=False, indent=1); print(S["duration"], "s")
