"""Refit harbour GRADE and LIGHT in rebuild/render.py. Set them to identity and zeros first. Run from archive/."""
import subprocess, sys, os, numpy as np
sys.path.insert(0, 'rebuild')
import render
from multiprocessing import Pool
G='../reference/original-gold-video.mp4'
if __name__ == '__main__':
    render._built[render.Harbour] = render.Harbour()
    idx = list(range(0, 188, 5))
    with Pool(4) as p:
        m = np.stack(p.map(render.frame, idx)).astype(np.float64)
    g = np.stack([np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',G,'-vf',f'select=eq(n\\,{i})','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout,np.uint8).reshape(640,1280,3) for i in idx]).astype(np.float64)
    q=[5,25,50,75,95]
    gain=[];off=[]
    for c in range(3):
        k,o=np.polyfit(np.percentile(m[...,c],q),np.percentile(g[...,c],q),1); gain.append(round(float(np.clip(k,0.8,1.25)),3)); off.append(round(float(o),1))
    print('GRADE', gain, off)
    mg = np.clip(m*np.array(gain)+np.array(off),0,255)
    def small(a): return a.mean(3).reshape(len(a),32,20,64,20).mean((2,4))
    S, T = small(mg), small(g)
    yy,xx=np.mgrid[0:32,0:64]; x=(xx+0.5)/32-1; y=(yy+0.5)/16-1
    A=[];B=[]
    for n,i in enumerate(idx):
        t=i/187*2-1; o=np.ones_like(x)
        phi=np.stack([o,x,y,x*x,x*y,y*y,x**3,x*x*y,x*y*y,y**3,t*o,t*x,t*y],-1)
        A.append((phi*S[n][...,None]).reshape(-1,13)); B.append((T[n]-S[n]).ravel())
    A=np.concatenate(A);B=np.concatenate(B)
    c=np.linalg.solve(A.T@A+np.eye(13)*2e4,A.T@B)
    print('LIGHT', [round(float(v),3) for v in c])
    print('abs', round(float(np.abs(B).mean()),2), '->', round(float(np.abs(B-A@c).mean()),2))
