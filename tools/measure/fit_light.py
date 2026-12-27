"""Fit the 13-term lighting polynomial per shot: fit_light.py video.mp4"""
import subprocess, sys, numpy as np
def read(p):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-frames:v','600','-vf','scale=64:32:flags=area','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,32,64).astype(np.float64)
g=read('reference/original-gold-video.mp4'); m=read(sys.argv[1])
yy,xx=np.mgrid[0:32,0:64]; x=(xx+0.5)/32-1; y=(yy+0.5)/16-1
for n,a,b in (('Harbour',0,188),('Umbrellas',188,405),('Map',405,585),('Street',585,600)):
    A=[];B=[]
    for f in range(a,b,3):
        t=(f-a)/max(1,b-a-1)*2-1
        phi=np.stack([np.ones_like(x),x,y,x*x,x*y,y*y,x**3,x*x*y,x*y*y,y**3,t*np.ones_like(x),t*x,t*y],-1)
        A.append((phi*m[f][...,None]).reshape(-1,13)); B.append((g[f]-m[f]).ravel())
    A=np.concatenate(A);B=np.concatenate(B)
    c=np.linalg.solve(A.T@A+np.eye(13)*2e4,A.T@B)
    print("    %s: (%s),"%(n,', '.join('%.3f'%v for v in c)), '# rms %.1f -> %.1f'%(np.sqrt((B**2).mean()),np.sqrt(((A@c-B)**2).mean())))
