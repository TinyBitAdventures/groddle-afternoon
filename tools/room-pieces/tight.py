"""Exactly where one piece stands, from a guess (readme.md): width, height and turn solved from every match near it.

  tight.py <picture.png> <guesses.json: [[name, centre x, centre y, scale, degrees, mirrored], ..]>
  LIB=<folder of 2x pngs>/ for art outside the deco library, GAM=2.6 for a dark room
"""
from scipy.spatial import cKDTree
TR={}
import sys,cv2,numpy as np,json,math,os
D=os.environ.get('LIB',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','assets-src','decos','groddle',''))
GAM=float(os.environ.get('GAM','1'))
lift=lambda a:(255*(a.astype(np.float32)/255)**(1/GAM)).astype(np.uint8)
S=cv2.SIFT_create(contrastThreshold=0.006,nOctaveLayers=4,edgeThreshold=40)
_c={}
def picpts(pic):
    if pic not in _c:
        g=cv2.cvtColor(lift(cv2.imread(pic)[...,:3]),cv2.COLOR_BGR2GRAY); k,d=S.detectAndCompute(g,None); _c[pic]=(np.float32([q.pt for q in k]),np.sqrt(d/(d.sum(1,keepdims=True)+1e-7)))
    return _c[pic]
def solve(pic,n,cx,cy,s,r,flip,tol=14):
    pT,dT=picpts(pic); tree=TR.setdefault(pic,cKDTree(pT)); im=cv2.imread(D+n+'.png',-1); h,w=im.shape[:2]; f=min(1,max(.25,s/2*2)); a=cv2.resize(im,None,fx=f,fy=f,interpolation=cv2.INTER_AREA)
    if flip: a=a[:,::-1].copy()
    al=a[...,3:]/255.; k,d=S.detectAndCompute(cv2.cvtColor((a[...,:3]*al+90*(1-al)).astype(np.uint8),cv2.COLOR_BGR2GRAY),(a[...,3]>60).astype(np.uint8)); d=np.sqrt(d/(d.sum(1,keepdims=True)+1e-7))
    P=np.float32([q.pt for q in k])/f/2-np.array([w/4,h/4]); t=math.radians(r); R=np.array([[math.cos(t),-math.sin(t)],[math.sin(t),math.cos(t)]])
    for it,tl in enumerate((tol,6,3,2)):
        G=(P@R.T*s+[cx,cy]) if it==0 else P@M[:,:2].T+M[:,2]
        A=[];B=[]
        near=tree.query_ball_point(G,tl)
        for i in range(len(P)):
            c=np.array(near[i])
            if len(c):
                e=dT[c]@d[i]; j=e.argmax()
                if e[j]>.86: A.append(P[i]);B.append(pT[c[j]])
        if len(A)<6: return None
        M,m=cv2.estimateAffine2D(np.float32(A),np.float32(B),ransacReprojThreshold=max(.8,tl/5),maxIters=5000)
        if M is None: return None
    sx=math.hypot(M[0,0],M[1,0]); sy=math.hypot(M[0,1],M[1,1]); rr=math.degrees(math.atan2(M[1,0],M[0,0])); sh=math.degrees(math.atan2(-M[0,1],M[1,1]))
    ww,hh=w/2*sx,h/2*sy; t=math.radians((rr+sh)/2 if abs(rr-sh)<20 else rr)
    return dict(n=n,cx=round(float(M[0,2]),1),cy=round(float(M[1,2]),1),w=round(ww,1),h=round(hh,1),r=round(rr,1),r2=round(sh,1),flip=int(flip),inl=int(m.sum()),of=len(P))
if __name__=='__main__':
    pic=sys.argv[1]
    for j in json.load(open(sys.argv[2])): print(j[0],solve(pic,*j))
