import numpy as np
def cues(at, end, dur):  # 打つ・突く・切る時刻は scene.js の beats と同じ式
    b = lambda a, z, n: list(np.linspace(a, z, n)); L = lambda a, z, k: a + (z - a) * k
    r1, r2 = end["ask"] + .02, at["best"] - .12; in1, out1, in2, out2 = at["hook"] + .95, at["ask"] - .55, at["repeat"] - .04, end["repeat"] - .14; pop = end["repeat"] - .55
    slap = b(at["back"] + .75, end["back"] - .15, max(3, int((end["back"] - at["back"] - .9) / .62 + .5) + 1)); thr = b(L(at["belly"], end["belly"], .5), end["belly"] - .12, 3)
    cEnd = L(at["cut"], end["cut"], .46); cuts = b(at["cut"] + .12, cEnd - .1, 6)
    h = [(0, "impact", .9), (in1 - .12, "squish", 1.), (out1 - .1, "squish", .7), (r1, "rewind", .5, at["fact"] - r1), (at["fact"], "impact", .5), (r2, "rewind", .5, at["cut"] - r2), (at["cut"] - .05, "impact", .6),
         (at["call"] + .3, "dial", .55), (at["call"] + 1.0, "dial", .55), (in2 - .1, "squish", 1.), (in2 + .16, "squish", 1.1), (in2 + .55, "squish", 1.1), (pop, "pop", 1.3), (pop, "squish", 1.5), (pop + .06, "inhale", 1.2), (pop + .1, "good", .5),
         (at["cpr"] - .24, "rewind", .45, .34), (at["cpr"] + .08, "thud", 1.1), (at["dont"] + .35, "bad", .7), (end["cut"] - .45, "gulp", .25, .3), (at["send"] + .5, "good", .35), (end["follow"] - 1.1, "click", .8), (end["follow"] - 1.08, "good", .45)]
    h += [(t, "cough", .9) for t in b(at["cough"] + .35, at["call"] - .25, 4)] + [(t, "slap", 1.2) for t in slap] + [(t, "thud", 1.2) for t in thr] + [(t - .12, "squish", .5) for t in thr] + [(t, "click", 1.) for t in cuts] + [(t, "thud", .5) for t in cuts]
    k = at["cpr"] + .5
    while k < at["dont"] - .1: h.append((k, "thud", 1.)); k += 60 / 112
    h += [(at[k] - .04, "pop", .28) for k in ("cough", "call", "back", "belly", "repeat", "dont", "send", "follow")]
    h += [(.35 + .62 * i, "thud", .45) for i in range(6) if .35 + .62 * i < r1]
    return dict(bpm=140, hits=h, rain=[(0, .02), (dur, .02)], water=[(0, .25), (in1, 1.4), (out1, .25), (in2, 1.4), (out2, .15), (dur, .1)], rpm=[(0, 40), (dur, 40)], engine=[(0, 0), (dur, 0)],
        music=[(0, .9), (r1, .9), (r1 + .05, 0), (at["fact"], 1), (at["cpr"] - .06, 1), (at["cpr"], .6), (at["best"] - .1, .8), (at["best"], 0), (at["cut"] - .05, 0), (at["cut"], 1), (dur, 1)])
