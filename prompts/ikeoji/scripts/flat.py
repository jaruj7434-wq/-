import numpy as np, json, os, sys
from PIL import Image
bg=np.array(json.load(open('trackA.json'))['bg'])
for f in sorted(os.listdir('fA')):
    a=np.asarray(Image.open('fA/'+f)).astype(int); m=np.abs(a-bg).max(2)<16
    a[m]=bg; Image.fromarray(a.astype('uint8')).save('fA/'+f,quality=92)
print('flat ok')
