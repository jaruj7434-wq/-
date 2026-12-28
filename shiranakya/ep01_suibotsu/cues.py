def cues(at, end, dur):
    r1, r2, stop = end["ask"], at["best"] - .12, at["belt"] - .35
    h = [(0, "impact", .9), (r1, "rewind", .5, at["road"] - r1), (at["road"], "impact", .5), (at["depth"] - .1, "splash", .55), (at["depth"] + .5, "splash", .4),
         (at["belt"] + 1.4, "click", 1.), (r2, "rewind", .5, at["dont"] - r2), (at["dont"], "impact", 1.), (at["push"] + .35, "thud", .9), (at["push"] + .5, "splash", .6), (end["wait"] - .5, "good", .35), (at["front"] + .15, "bad", .5)]
    h += [(at[k] - .04, "pop", .28) for k in ("belt", "door", "window", "hammer", "front", "wait", "push", "keep", "send")]
    h += [(t, "thud", .5) for t in (.7, 1.27, 1.84, 2.41)]
    h += [(at["door"] + .6, "good", .3), (at["window"] + .6, "good", .3), (end["hammer"] - 1.55, "thud", .5), (end["hammer"] - 1.1, "thud", .6), (end["hammer"] - .68, "glass", .55)]
    e = 1e-3
    return dict(bpm=124, hits=h,
        rain=[(0, .8), (dur, .8)],
        water=[(0, 1), (r1, 1), (r1 + e, 0), (at["depth"], .1), (at["belt"], .6), (at["wait"], 1), (r2, 1), (r2 + .1, .1), (dur, .1)],
        rpm=[(0, 40), (at["road"], 62), (at["depth"], 78), (stop, 30), (stop + .3, 12), (at["dont"], 26), (dur, 26)],
        engine=[(0, 0), (r1, 0), (at["road"], 1), (at["depth"] + 1.2, 1.1), (stop, .8), (stop + .35, 0), (at["dont"], 0), (at["dont"] + .1, .6), (dur, .5)],
        music=[(0, .9), (r1, .9), (r1 + .05, 0), (at["road"], 1), (at["best"] - .1, 1), (at["best"], .0), (at["dont"], 0), (at["dont"] + e, 1), (dur, 1)])
