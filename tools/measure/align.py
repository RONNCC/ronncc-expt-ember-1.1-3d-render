"""Fit zoom and shift of a video against the original, on edges: align.py video.mp4 90,300"""
import subprocess, sys, numpy as np
from PIL import Image, ImageFilter
G='reference/original-gold-video.mp4'
def read(p,f):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-vf',f'select=eq(n\\,{f}),scale=640:320:flags=area','-frames:v','1','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.uint8).reshape(320,640).astype(np.float32)
def edges(a):
    im=Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))
    a=np.asarray(im,np.float32)
    gy,gx=np.gradient(a)
    return np.hypot(gx,gy)
def warp(a,s,dx,dy):
    # output(p) = a((p - c - d)/s + c)
    cx,cy=320,160
    return np.asarray(Image.fromarray(a,'F').transform((640,320),Image.AFFINE,(1/s,0,cx-(cx+dx)/s,0,1/s,cy-(cy+dy)/s),Image.BILINEAR))
def score(a,b):
    a=a[30:290,40:600]; b=b[30:290,40:600]
    a=a-a.mean(); b=b-b.mean()
    return float((a*b).sum()/np.sqrt((a*a).sum()*(b*b).sum()+1e-9))
def fit(g,m):
    best=(score(g,m),1.0,0,0); base=best[0]
    for ss,sd,st,rad in ((0.03,6,3,3),(0.01,2,1,3),(0.004,0.7,0.5,2)):
        _,s0,x0,y0=best
        for i in range(-rad,rad+1):
            s=s0+i*ss
            for j in range(-rad,rad+1):
                for k in range(-rad,rad+1):
                    dx,dy=x0+j*sd,y0+k*sd
                    v=score(g,warp(m,s,dx,dy))
                    if v>best[0]: best=(v,s,dx,dy)
    return base,best
for f in map(int,sys.argv[2].split(',')):
    g=edges(read(G,f)); m=edges(read(sys.argv[1],f))
    base,(v,s,dx,dy)=fit(g,m)
    print(f,'corr %.3f -> %.3f'%(base,v),'scale %.3f dx %.1f dy %.1f (1280 px)'%(s,dx*2,dy*2),flush=True)
