def cues(at, end, dur):
    r1, r2, stop = end["ask"], at["best"] - .12, at["belt"] - .3
    gA, gB, crack, hitB, opened = at["hammer"] - .12, at["front"] - .12, end["hammer"] - .95, at["front"] + .42, at["push"] + .7
    h = [(0, "impact", .9), (r1, "rewind", .5, at["road"] - r1), (at["road"], "impact", .5), (at["depth"] + .1, "splash", .6), (at["depth"] + .6, "splash", .45),
         (at["belt"] + .7, "click", 1.2), (at["belt"] + 1.15, "click", .5), (r2, "rewind", .5, at["dont"] - r2), (at["dont"], "impact", 1.),
         (at["door"] + .35, "click", .9), (at["door"] + .45, "splash", .35), (at["window"] - .14, "thud", 1.1), (at["window"] - .1, "splash", .4),
         (at["window"] + .2, "motor", .7, .6), (gA - .1, "rewind", .35, .3), (gB - .1, "rewind", .35, .3),
         (crack - .55, "thud", .6), (crack, "thud", .8), (crack, "glass", .35), (crack + .16, "glass", .6), (crack + .5, "splash", .25),
         (hitB, "thud", .9), (hitB, "click", .9), (hitB + .4, "thud", .9), (hitB + .4, "click", .8),
         (at["push"] + .3, "thud", .8), (opened - .2, "thud", 1.), (opened, "splash", .7), (at["sink"] + .5, "gulp", 1., end["sink"] - at["sink"] + .3), (at["breath"] - .02, "inhale", .9), (at["push"] + .15, "splash", .8), (at["push"] + .2, "gulp", .9, r2 - at["push"] - .3), (opened + .1, "thud", .6)]
    h += [(at[k] - .04, "pop", .28) for k in ("belt", "door", "window", "hammer", "front", "sink", "wait", "breath", "push", "out", "keep", "send", "follow")]
    h += [(end["follow"] - 1.1, "click", .8), (end["follow"] - 1.08, "good", .45)]
    h += [(.35 + .698 * i, "thud", .5) for i in range(6) if .35 + .698 * i < r1]
    e = 1e-3
    return dict(bpm=140, hits=h,
        rain=[(0, .45), (r1, .45), (at["road"], .9), (stop, .9), (stop + .5, .4), (gA, .4), (gA + .2, .9), (at["sink"], 1.), (end["sink"], .9), (at["wait"] + .3, .12), (r2, .1), (r2 + .3, .9), (dur, .9)],
        water=[(0, 1), (r1, 1), (r1 + e, 0), (at["depth"], .1), (at["belt"], .6), (at["sink"], 1), (at["wait"] + .3, 1.5), (at["push"], 1.6), (at["push"] + .4, 2.4), (r2, 2.4), (r2 + .1, .1), (dur, .1)],
        rpm=[(0, 40), (at["road"], 62), (at["depth"], 78), (stop, 30), (stop + .3, 12), (at["dont"], 26), (dur, 26)],
        engine=[(0, 0), (r1, 0), (at["road"], 1), (at["depth"] + .9, 1.1), (stop, .8), (stop + .35, 0), (at["dont"], 0), (at["dont"] + .1, .6), (dur, .5)],
        music=[(0, .9), (r1, .9), (r1 + .05, 0), (at["road"], 1), (at["sink"], 1), (at["wait"], .6), (at["push"], .7), (at["best"] - .1, .7), (at["best"], .0), (at["dont"], 0), (at["dont"] + e, 1), (dur, 1)])
