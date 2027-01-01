# Blur only the two background staff; the main person's pixels are left untouched
import numpy as np,cv2
S=4; im=cv2.imread('v3/postC.png'); h,w=im.shape[:2]; big=cv2.resize(im,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC).astype(np.float32)
L=lambda p:[((x/4+50)*S,(y/4+120)*S) for x,y in p]; R=lambda p:[((x/3+340)*S,(y/3+120)*S) for x,y in p]
def poly(ps):
    m=np.zeros(big.shape[:2],np.uint8)
    for p in ps: cv2.fillPoly(m,[np.array(p,np.int32)],255)
    return m.astype(np.float32)/255
staff=poly([L([(20,185),(245,185),(255,330),(345,350),(420,330),(420,800),(20,800)]),R([(105,65),(250,65),(330,300),(330,640),(420,1040),(420,1105),(30,1105),(30,380),(105,380)])])
main=poly([L([(-60,600),(0,538),(60,508),(125,472),(215,428),(300,385),(335,360),(380,330),(430,310),(470,265),(800,100),(800,800),(540,800),(540,585),(400,605),(200,660),(0,670)]),
 R([(-100,60),(0,75),(60,100),(105,138),(140,180),(185,207),(225,238),(232,272),(290,285),(345,325),(420,360),(500,370),(500,490),(420,470),(300,462),(200,435),(140,400),(95,388),(75,640),(55,730),(33,775),(33,870),(42,990),(50,1110),(-100,1110)])])
ok=1-main; k=(0,0); s=26
bl=cv2.GaussianBlur(big*ok[...,None],k,s)/np.maximum(cv2.GaussianBlur(ok,k,s),1e-3)[...,None]
a=cv2.GaussianBlur(staff,k,10)*cv2.GaussianBlur(ok,k,2); a=np.where(ok>0,a,0)[...,None]
o=big*(1-a)+bl*a; o=np.clip(o,0,255).astype(np.uint8)
cv2.imwrite('r3/post.png',cv2.resize(o,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)); print('ok')
