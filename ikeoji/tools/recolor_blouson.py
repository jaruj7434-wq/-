# 初売りのダメな例: 柄が実在ブランドを連想させないよう、ブルゾンの地色を茶→深い紫にし、小さな四つ葉の柄を消す
import cv2,sys,numpy as np
im=cv2.imread(sys.argv[1]);H,W=im.shape[:2];k=W/1080
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV);h,s,v=[hsv[...,i].astype(int) for i in range(3)]
def poly(p):
    m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[np.int32(np.array(p)*k)],255);return m>0
J=poly([(500,398),(470,440),(462,520),(474,660),(468,800),(458,960),(440,1112),(355,1106),(349,1092),(275,1106),(268,1066),(232,1052),(230,940),(262,760),(290,600),(370,490),(420,430)])|poly([(610,392),(648,440),(626,600),(634,800),(646,960),(664,1116),(764,1108),(772,1080),(846,1094),(852,1052),(890,1035),(888,880),(860,740),(815,560),(728,485),(670,420)])
inner=np.zeros((H,W),bool);inner[:int(455*k),int(462*k):int(625*k)]=True  # 顔は触らない
inner[int(440*k):int(1130*k),int(440*k):int(665*k)]=True  # 赤いトレーナー側は広げない
J0=J|((cv2.dilate(J.astype(np.uint8),np.ones((int(45*k),int(45*k))))>0)&~inner);J0[int(1062*k):]=J[int(1062*k):]
J=J0|(cv2.dilate(J.astype(np.uint8),np.ones((int(17*k),int(17*k))))>0)
gold=J0&(v>88)&(h>=8)&(h<=32)&(s>70)
g=cv2.morphologyEx(gold.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3)))
n,lab,st,_=cv2.connectedComponentsWithStats(cv2.dilate(g,np.ones((3,3))))
small=np.zeros((H,W),np.uint8)
for i in range(1,n):
    x,y,w,hh,a=st[i]
    if w<30*k and hh<30*k and a>12*k*k:small[lab==i]=255
for x,y in [(424,891),(407,1037),(348,1259),(344,1331),(904,897),(916,1044),(1051,1186),(1242,1226),(1246,1297),(564,750),(1071,750),(1100,895),(1140,873),(945,1414)]:  # 端に残る花柄
    c=np.zeros((H,W),np.uint8);cv2.circle(c,(int(x*k/1.422),int(y*k/1.422)),int(12.5*k),1,-1);small[(c>0)&J0&(v>70)&(h>=6)&(h<=34)&(s>60)]=255
o=cv2.inpaint(im,cv2.dilate(small,np.ones((7,7))),5,cv2.INPAINT_TELEA) if small.any() else im
hsv=cv2.cvtColor(o,cv2.COLOR_BGR2HSV).astype(np.float32);b=o.astype(np.float32)
L=cv2.cvtColor(o,cv2.COLOR_BGR2GRAY).astype(np.float32)
dk=cv2.GaussianBlur(L,(0,0),1.2)<92  # 背景・肌・値札は明るいので外す
base=J&dk&(hsv[...,2]<125)&~((hsv[...,2]>100)&(hsv[...,1]>90)&(hsv[...,0]>=8)&(hsv[...,0]<=32))&~((hsv[...,1]>185)&((hsv[...,0]<6)|(hsv[...,0]>170)))
M=cv2.GaussianBlur(base.astype(np.float32),(0,0),.9)[...,None]
pur=np.stack([L*1.75+10,L*.62,L*1.12+4],-1)
cv2.imwrite(sys.argv[2],np.clip(b*(1-M)+pur*M,0,255).round().astype(np.uint8));print(n,(small>0).sum())
