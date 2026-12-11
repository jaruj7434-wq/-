"""VOICEVOX(四国めたん ノーマル, style 2)で1文ずつ合成し、無音を詰めて結合する。
使い方: python3 make_narration.py <VOICEVOXのファイル置き場> <出力mp3> [speed_scale(省略時1.22。v3 本編は 0.95)]
"""
import sys, os, subprocess, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from script_vv import LINES
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

VV, OUT = sys.argv[1], sys.argv[2]
STYLE = 2
SPEED = float(sys.argv[3]) if len(sys.argv) > 3 else 1.22
PARAMS = dict(speed_scale=SPEED, intonation_scale=1.1, pause_length_scale=0.35,
              pre_phoneme_length=0.02, post_phoneme_length=0.02)
TRIM = ("silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0,areverse,"
        "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0,areverse,apad=pad_dur=0.08")

ort = Onnxruntime.load_once(filename=f"{VV}/voicevox_onnxruntime-linux-x64-1.23.2/lib/libvoicevox_onnxruntime.so.1.23.2")
syn = Synthesizer(ort, OpenJtalk(f"{VV}/open_jtalk_dic_utf_8-1.11"))
with VoiceModelFile.open(f"{VV}/0.vvm") as m:
    syn.load_voice_model(m)

work = os.path.splitext(OUT)[0] + "_parts"
os.makedirs(work, exist_ok=True)
parts, info = [], []
for i, (disp, read) in enumerate(LINES, 1):
    q = syn.create_audio_query(read, STYLE)
    for k, v in PARAMS.items():
        setattr(q, k, v)
    raw = f"{work}/{i:02d}_raw.wav"
    open(raw, "wb").write(syn.synthesis(q, STYLE))
    cut = f"{work}/{i:02d}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", TRIM, cut], check=True)
    d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                       "-of", "csv=p=0", cut]))
    parts.append(cut); info.append({"i": i, "text": disp, "kana": q.kana, "dur": round(d, 3)})

lst = f"{work}/list.txt"
open(lst, "w").write("".join(f"file '{os.path.abspath(p)}'\n" for p in parts))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst,
                "-af", "loudnorm=I=-14:TP=-1:LRA=7", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", OUT],
               check=True)
total = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                       "-of", "csv=p=0", OUT]))
chars = sum(len(d) for d, _ in LINES)
json.dump({"lines": info, "total": total, "chars": chars}, open(os.path.splitext(OUT)[0] + ".json", "w"),
          ensure_ascii=False, indent=1)
for x in info:
    print(f'{x["i"]:2d} {x["dur"]:5.2f}s {x["text"]}  [{x["kana"]}]')
print(f"完成尺 {total:.2f}秒 / 台本 {chars}字 / {chars/total:.2f}字/秒")
