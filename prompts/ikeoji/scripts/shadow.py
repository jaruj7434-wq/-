import numpy as np,json,os
from PIL import Image
from multiprocessing import Pool
bg=np.array(json.load(open('trackA.json'))['bg'],float)
def go(f):
    a=np.asarray(Image.open('fA/'+f)).astype(float); n=110; b=a[-n:]; w=np.linspace(0,1,n)[:,None]**.8; w[-12:]=1
    l=b.min(2); w=(w*np.clip((l-120)/40,0,1))[...,None]; a[-n:]=b*(1-w)+bg*w; Image.fromarray(a.astype('uint8')).save('fA/'+f,quality=93)
Pool(4).map(go,sorted(os.listdir('fA')))
