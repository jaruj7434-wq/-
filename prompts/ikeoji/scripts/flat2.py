# flat.py for light-coloured clothes: only touches pixels outside the outlined figure
import numpy as np,json,os
from PIL import Image
from scipy import ndimage as nd
from multiprocessing import Pool
bg=np.array(json.load(open('trackA.json'))['bg'])
def go(f):
    a=np.asarray(Image.open('fA/'+f)).astype(int); m=a.min(2)<150
    m=np.pad(m,12); m=nd.binary_closing(m,iterations=5); m=nd.binary_fill_holes(m)[12:-12,12:-12]
    lab,n=nd.label(m); sz=nd.sum(m,lab,range(1,n+1)) if n else []
    m=np.isin(lab,[i+1 for i in range(n) if sz[i]>1500]); m=nd.binary_dilation(m,iterations=2)
    o=(np.abs(a-bg).max(2)<16)&~m; a[o]=bg; Image.fromarray(a.astype('uint8')).save('fA/'+f,quality=93); return m.mean()
if __name__=='__main__':
    r=Pool(4).map(go,sorted(os.listdir('fA'))); print('flat2 ok',min(r),max(r))
