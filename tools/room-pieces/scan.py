"""Which of Tiny Speck's pieces are in a picture, and roughly where (readme.md): SIFT and RANSAC, any size, turn or mirror.

  scan.py <picture.png> <out.json> [gamma: 2.6 for a dark room] [list.json: other pieces, a JSON list of png paths]
"""
import sys,os,glob,json,cv2,numpy as np
from multiprocessing import Pool
cv2.setNumThreads(1)
SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','assets-src','decos','groddle')
pic=cv2.imread(sys.argv[1])[:,:,:3]; gam=float(sys.argv[3]) if len(sys.argv)>3 else 1
def lift(a): return (255*(a.astype(np.float32)/255)**(1/gam)).astype(np.uint8) if gam!=1 else a
g=cv2.cvtColor(lift(pic),cv2.COLOR_BGR2GRAY)
S=cv2.SIFT_create(contrastThreshold=0.006,edgeThreshold=20)
kT,dT=S.detectAndCompute(g,None); dT=np.sqrt(dT/(dT.sum(1,keepdims=True)+1e-7)); pT=np.float32([k.pt for k in kT])
fl=cv2.FlannBasedMatcher(dict(algorithm=1,trees=4),dict(checks=48)); fl.add([dT]); fl.train()
def one(f):
    n=os.path.basename(f)[:-4]; im=cv2.imread(f,-1)
    if im is None or im.ndim<3 or im.shape[2]<4: return []
    h,w=im.shape[:2]; s=min(.5,1500/max(h,w)); a=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); out=[]
    for flip in (0,1):
        b=a[:,::-1].copy() if flip else a
        al=b[...,3:]/255.; k,d=S.detectAndCompute(cv2.cvtColor((b[...,:3]*al+90*(1-al)).astype(np.uint8),cv2.COLOR_BGR2GRAY),(b[...,3]>60).astype(np.uint8))
        if d is None or len(k)<6: continue
        if len(k)>1500: o=np.argsort([-q.response for q in k])[:1500]; k=[k[i] for i in o]; d=d[o]
        d=np.sqrt(d/(d.sum(1,keepdims=True)+1e-7)); m=fl.knnMatch(d,k=6); P=[];Q=[]
        for r in m:
            for q in r:
                if q.distance<.52: P.append(k[q.queryIdx].pt);Q.append(pT[q.trainIdx])
        P=np.float32(P);Q=np.float32(Q)
        for inst in range(8):
            if len(P)<6: break
            M,mask=cv2.estimateAffinePartial2D(P,Q,method=cv2.RANSAC,ransacReprojThreshold=2.5,maxIters=4000,confidence=.995)
            if M is None: break
            inl=mask.ravel()>0; u=len({tuple(p) for p in P[inl]})
            if u<6: break
            sc=float(np.hypot(M[0,0],M[1,0])); r=float(np.degrees(np.arctan2(M[1,0],M[0,0])))
            if .1<sc<3: 
                c=M@np.array([b.shape[1]/2,b.shape[0]/2,1]); out.append(dict(n=n,flip=flip,inl=u,k=len(k),s=round(sc*s*2,3),r=round(r,1),cx=round(float(c[0]),1),cy=round(float(c[1]),1),w=round(w*s*sc,1),h=round(h*s*sc,1)))
            P=P[~inl];Q=Q[~inl]
    return out
if __name__=='__main__':
    fs=json.load(open(sys.argv[4])) if len(sys.argv)>4 else sorted(glob.glob(SRC+'/*.png')); res=[]
    with Pool(6) as p:
        for r in p.imap_unordered(one,fs,chunksize=8): res+=r
    res.sort(key=lambda d:-d['inl']); json.dump(res,open(sys.argv[2],'w'))
    for d in res[:45]: print(d)
