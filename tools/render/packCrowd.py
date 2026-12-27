import sys,numpy as np
from PIL import Image
s,o=sys.argv[1:3]
c=np.asarray(Image.open(s+'/c.png').convert('RGBA'),float)/255; m=np.asarray(Image.open(s+'/m.png').convert('RGBA'),float)/255; n=np.asarray(Image.open(s+'/n.png').convert('RGBA'),float)/255
def bleed(a,al,it=12):
    a=a*(al[...,None]>.5); w=(al>.5).astype(float)
    for _ in range(it):
        A=a.copy(); W=w.copy()
        for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)): A+=np.roll(np.roll(a,dx,1),dy,0); W+=np.roll(np.roll(w,dx,1),dy,0)
        k=(w==0)&(W>0); a[k]=A[k]/W[k][:,None]; w[k]=1
    return a
al=c[...,3]; C=bleed(c[...,:3],al)
Image.fromarray((np.dstack([C,al])*255).round().astype(np.uint8)).save(o+'/publico.webp',quality=88,method=6,exact=True)
M=bleed(m[...,:3],al); N=bleed(n[...,:3],al)
# R,G normal; B ropa: 0 piel, .33 pantalón, .66 gorra, 1 camiseta
ma=np.where(M[...,0]>.5,1,np.where(M[...,2]>.5,.66,np.where(M[...,1]>.5,.33,0)))
Image.fromarray((np.dstack([N[...,0],N[...,1],ma])*255).round().astype(np.uint8)).save(o+'/publico_n.webp',lossless=True,method=6)
