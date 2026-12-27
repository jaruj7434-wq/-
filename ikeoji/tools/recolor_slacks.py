import cv2,numpy as np
def lab(p): return cv2.cvtColor(cv2.imread(p).astype(np.float32)/255,cv2.COLOR_BGR2LAB)
r=lab('ref.jpg');h,w=r.shape[:2]
p=np.concatenate([r[int(h*.25):int(h*.8),int(w*.36):int(w*.44)].reshape(-1,3),r[int(h*.25):int(h*.8),int(w*.60):int(w*.67)].reshape(-1,3)])
p=p[p[:,2]>6];R=np.median(p,0);print('ref',R)
S=4
for n,box in (('n5',(480,1420,660,1130)),('n6',(520,1420,560,1200))):
    im=cv2.imread(n+'.png')[:,:,:3];H,W=im.shape[:2]
    x0,y0,_,x1=box[0],box[1],box[2],box[3]
    y1=2530 if n=='n5' else 2480
    sm=cv2.resize(im,(W//S,H//S),interpolation=cv2.INTER_AREA)
    L=cv2.cvtColor(sm.astype(np.float32)/255,cv2.COLOR_BGR2LAB)
    ol=(L[...,2]>9)&(L[...,1]<5.5)&(L[...,0]>12)&(L[...,0]<62)
    m=np.full(sm.shape[:2],cv2.GC_BGD,np.uint8)
    m[y0//S:y1//S,x0//S:x1//S]=cv2.GC_PR_BGD
    b=np.zeros_like(m,bool);b[y0//S:y1//S,x0//S:x1//S]=1
    m[b&ol]=cv2.GC_PR_FGD
    e=cv2.erode((b&ol).astype(np.uint8),np.ones((7,7)));m[e>0]=cv2.GC_FGD
    cv2.grabCut(sm,m,None,np.zeros((1,65)),np.zeros((1,65)),5,cv2.GC_INIT_WITH_MASK)
    f=((m==1)|(m==3)).astype(np.uint8)
    f=cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((3,3)));f=cv2.morphologyEx(f,cv2.MORPH_CLOSE,np.ones((5,5)))
    k,lb,st,_=cv2.connectedComponentsWithStats(f)
    f=np.isin(lb,[i for i in range(1,k) if st[i,4]>800]).astype(np.float32)
    M=cv2.GaussianBlur(cv2.resize(f,(W,H),interpolation=cv2.INTER_LINEAR),(0,0),2.0)[...,None]
    F=cv2.cvtColor(im.astype(np.float32)/255,cv2.COLOR_BGR2LAB);T=np.median(F[M[...,0]>.95],0);print(n,T)
    G=F.copy();G[...,1]+=R[1]-T[1];G[...,2]+=R[2]-T[2];G[...,0]=F[...,0]*((R[0]*.6+T[0]*.4)/T[0])
    o=cv2.cvtColor(F*(1-M)+G*M,cv2.COLOR_LAB2BGR)
    cv2.imwrite(n+'c.png',(np.clip(o,0,1)*255).round().astype(np.uint8))
    cv2.imwrite(n+'m.jpg',cv2.resize((M*255).astype(np.uint8),(W//2,H//2)))
