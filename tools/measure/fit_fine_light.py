"""Fit the 20-term second lighting polynomial per shot: fit_fine_light.py video.mp4"""
import subprocess, sys, numpy as np
def read(p):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-frames:v','600','-vf','scale=64:32:flags=area','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,32,64).astype(np.float64)
g=read('reference/original-gold-video.mp4'); m=read(sys.argv[1])
yy,xx=np.mgrid[0:32,0:64]; x=(xx+0.5)/32-1; y=(yy+0.5)/16-1
for n,a,b in (('Harbour',0,188),('Umbrellas',188,405),('Map',405,585),('Street',585,600)):
    A=[];B=[]
    for f in range(a,b,3):
        t=(f-a)/max(1,b-a-1)*2-1; o=np.ones_like(x)
        phi=np.stack([o,x,y,x*x,x*y,y*y,x**4,x*x*y*y,y**4,t*o,t*x,t*y,t*x*x,t*x*y,t*y*y,t*t*o,t*t*x,t*t*y,y**5,y**6],-1)
        A.append((phi*m[f][...,None]).reshape(-1,20)); B.append((g[f]-m[f]).ravel())
    A=np.concatenate(A);B=np.concatenate(B)
    c=np.linalg.solve(A.T@A+np.eye(20)*2e4,A.T@B)
    d=A@c-B
    print(n,'rms %.2f -> %.2f'%(np.sqrt((B**2).mean()),np.sqrt((d**2).mean())),'abs %.2f -> %.2f'%(np.abs(B).mean(),np.abs(d).mean()))
    print('   ',np.round(c,3).tolist())
