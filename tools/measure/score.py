"""SSIM, pixel error and colour offset per shot. Run from the repo root: score.py rebuild.mp4"""
import subprocess, sys, numpy as np
from PIL import Image
G='reference/original-gold-video.mp4'
def read(p):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-frames:v','600','-vf','scale=320:160:flags=area','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,160,320,3).astype(np.float32)
g=read(G); m=read(sys.argv[1])
def box(a,k=8):
    c=np.cumsum(np.cumsum(np.pad(a,((1,0),(1,0))),0),1)
    return (c[k:,k:]-c[:-k,k:]-c[k:,:-k]+c[:-k,:-k])/(k*k)
def ssim(a,b):
    a=a.astype(np.float64); b=b.astype(np.float64)
    ma,mb=box(a),box(b); va=box(a*a)-ma*ma; vb=box(b*b)-mb*mb; cov=box(a*b)-ma*mb
    return (((2*ma*mb+6.5)*(2*cov+58.5))/((ma*ma+mb*mb+6.5)*(va+vb+58.5))).mean()
for name,a,b in (('A',0,188),('B',188,405),('C',405,585),('D',585,600)):
    idx=range(a,b,max(1,(b-a)//25))
    s=np.mean([ssim(g[i].mean(2),m[i].mean(2)) for i in idx])
    err=np.mean([np.abs(g[i]-m[i]).mean() for i in idx])
    dc=np.mean([m[i].mean((0,1))-g[i].mean((0,1)) for i in idx],0)
    print(name,'ssim %.3f'%s,'abs err %.1f'%err,'colour offset rgb',np.round(dc,1))
