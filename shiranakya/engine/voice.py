"""台本(script.json) → ナレーション音声 + timeline.json
使い方: python3 voice.py <エピソードdir> <出力dir> [voice] [speed]
Kokoro-82M (Apache-2.0) を MODEL_DIR から読む。読みは OpenJTalk で決める。"""
import sys, os, json, types
import numpy as np, soundfile as sf, onnxruntime as ort, pyopenjtalk
_f = types.ModuleType("fugashi"); _f.Tagger = object; sys.modules["fugashi"] = _f  # MeCab辞書は不要
from misaki import ja
import jaconv

ep, out = sys.argv[1:3]
voice = sys.argv[3] if len(sys.argv) > 3 else "jm_kumo"
speed = float(sys.argv[4]) if len(sys.argv) > 4 else 1.15
MD = os.environ["MODEL_DIR"]; SR = 24000
g = ja.JAG2P()
vocab = json.load(open(f"{MD}/tok.json"))["model"]["vocab"]
sess = ort.InferenceSession(f"{MD}/k.onnx")
style = np.fromfile(f"{MD}/{voice}.bin", np.float32).reshape(-1, 1, 256)
PUNCT = {"、": ", ", "。": ". ", "？": "? ", "！": "! "}

def phonemes(text):
    groups = []
    for w in pyopenjtalk.run_frontend(text):
        p = w["pron"].replace("’", "")
        if w["string"] in PUNCT or p in PUNCT:
            groups.append(PUNCT.get(w["string"]) or PUNCT[p]); continue
        if w["chain_flag"] == 1 and groups and groups[-1][-1] != " ": groups[-1] += p
        else: groups.append(p)
    s = ""
    for x in groups:
        s += x if x[-1] == " " else g._romaji_word(ja.Word(x, jaconv.kata2hira(x), 6)) + " "
    for c in ",.?!": s = s.replace(f" {c}", c)
    return s.strip()

def synth(text):
    ids = [vocab[c] for c in phonemes(text) if c in vocab]
    a = sess.run(None, {"input_ids": np.array([[0] + ids + [0]]), "style": style[len(ids)],
                        "speed": np.array([speed], np.float32)})[0].ravel()
    loud = np.where(np.abs(a) > 0.012)[0]
    a = a[max(0, loud[0] - 500): loud[-1] + 1800]
    a = a * (0.1 / np.sqrt(np.mean(a[np.abs(a) > 0.01] ** 2)))
    a[-600:] *= np.linspace(1, 0, 600)
    return np.clip(a, -.95, .95)

S = json.load(open(f"{ep}/script.json")); t = S["lead"]; clips = []
for l in S["lines"]:
    a = synth(l["say"]); l["t0"] = round(t, 3); l["t1"] = round(t + len(a) / SR, 3)
    clips.append((t, a)); t = l["t1"] + l.get("gap", S["gap"])
S["duration"] = round(t + S["tail"], 2)
mix = np.zeros(int(S["duration"] * SR) + SR)
for s, a in clips: i = int(s * SR); mix[i:i + len(a)] += a
os.makedirs(out, exist_ok=True)
sf.write(f"{out}/voice.wav", mix[:int(S["duration"] * SR)], SR)
json.dump(S, open(f"{out}/timeline.json", "w"), ensure_ascii=False, indent=1)
print(voice, S["duration"], "s")
