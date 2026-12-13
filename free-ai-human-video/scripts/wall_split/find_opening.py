# シード選び: 開始すぐ(1.5秒以内)にぶつかって3個 → その後8秒以上ぶつからない、の最初のシードをさがす
# 使い方: cd scripts/wall_split && python find_opening.py 0 2000
import sys; sys.path.insert(0,'.')
import wall_split as S
from multiprocessing import Pool
def f(seed):
    g=S.Game(seed); dt=1/S.FPS/S.SUBSTEPS; t=[]
    while g.t<20 and len(t)<2:
        n=g.n; g.step(dt)
        if g.n>n: t.append(round(g.t,2))
    return seed,t
with Pool() as p:
    for seed,t in p.map(f,range(int(sys.argv[1]),int(sys.argv[2]))):
        if t and t[0]<1.5 and (len(t)<2 or t[1]-t[0]>=8): print(seed,t)
