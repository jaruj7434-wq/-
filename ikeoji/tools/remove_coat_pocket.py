# 初詣の正解画像(1536x2752)から、実物にない胸ポケットを消す: python3 remove_coat_pocket.py 入力 出力
# ポケットの中は同じ生地なので、縫い目の細い線だけを埋めて織り目のざらつきを足す(襟の縁は触らない)
import cv2,sys,numpy as np
im=cv2.imread(sys.argv[1]);m=np.zeros(im.shape[:2],np.uint8)
for a,b,t in [((968,889),(1019,872),10),((1019,871),(1027,904),13),((956,926),(1026,903),9)]:cv2.line(m,a,b,255,t)
o=cv2.inpaint(im,m,7,cv2.INPAINT_TELEA).astype(np.float32)
f=im.astype(np.float32);tex=np.roll(f-cv2.GaussianBlur(f,(0,0),3),-45,0)  # 45px下の無地から織り目を借りる
M=cv2.GaussianBlur(m.astype(np.float32)/255,(0,0),1.2)[...,None]
cv2.imwrite(sys.argv[2],np.clip(f*(1-M)+(o+tex*.9)*M,0,255).round().astype(np.uint8))
