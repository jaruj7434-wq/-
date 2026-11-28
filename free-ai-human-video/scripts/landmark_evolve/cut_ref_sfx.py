"""参考動画から効果音(最初の歌うような声のまとまり 0.68〜1.91秒)を切り抜いて保存する。

    python cut_ref_sfx.py <参考動画.mp4>

保存先: assets/source/landmark_evolve/ref_sfx.wav(git 管理外)
※ 参考動画(他の人の TikTok 動画)の音声。権利は不明で、ユーザーの判断で使用している(docs/licenses.md 参照)。
"""

import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "source", "landmark_evolve", "ref_sfx.wav")
T0, T1 = 0.68, 1.91

if __name__ == "__main__":
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(T0), "-to", str(T1), "-i", sys.argv[1],
                    "-vn", "-ac", "1", "-ar", "48000", "-af", "afade=t=in:d=0.01,afade=t=out:st=%.2f:d=0.08" % (T1 - T0 - 0.08),
                    OUT], check=True)
    print("ok", OUT)
