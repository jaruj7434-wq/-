"""全セリフの音声(キャッシュ)を調べる: 不自然に長い間・音割れ・早口/遅すぎ・語尾切れを表示する。
使い方: python3 -m src.episodes.oseba_ichioku.audio_check [--aivis](既定は公式 VOICEVOX の配役)
"""
import wave

import numpy as np

from src.episodes.oseba_ichioku import yomi_check as Y


def main():
    Y.setup()
    seen = set()
    for spk, emo, text, url, style, params, send, p in Y.calls:
        if p in seen:
            continue
        seen.add(p)
        with wave.open(str(p)) as w:
            sr = w.getframerate()
            x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32767
        win = int(sr * 0.02)
        e = np.array([np.sqrt(np.mean(x[i:i + win] ** 2)) for i in range(0, len(x) - win, win)])
        db = 20 * np.log10(e + 1e-9) - 20 * np.log10(e.max() + 1e-9)   # 最大を 0dB にした相対値
        act = np.where(db > -40)[0]
        if len(act) == 0:
            print("!! SILENT", text)
            continue
        s, t_ = act[0], act[-1]
        run = mx = 0
        for v in db[s:t_ + 1]:
            run = run + 1 if v <= -40 else 0
            mx = max(mx, run)
        gap, dur = mx * 0.02, (t_ - s) * 0.02
        clip = np.mean(np.abs(x) > 0.99)
        q = Y.query(url, style, send)
        mor = sum(1 for ph in q["accent_phrases"] for m in ph["moras"] if m["vowel"] != "pau")
        rate = mor / max(dur, 0.1)
        flag = []
        if gap > 0.9: flag.append(f"長い間{gap:.2f}s")
        if clip > 0.001: flag.append("音割れ")
        if rate > 12.0: flag.append("早口")
        if rate < 5.0 and mor > 4: flag.append("遅い")
        if db[t_] > -20: flag.append("語尾切れ?")
        print(f"{'!! ' + ' '.join(flag) if flag else '   ok'} [{spk}/{emo}] {dur:.2f}s {rate:.1f}mora/s gap{gap:.2f} {text}")


if __name__ == "__main__":
    main()
