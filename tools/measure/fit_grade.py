"""Per-shot, per-channel gain and offset towards the original: fit_grade.py video.mp4"""
import sys, os, subprocess
import numpy as np
G = 'reference/original-gold-video.mp4'
def read(p):
    r = subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-frames:v','600','-vf','scale=320:160:flags=area','-f','rawvideo','-pix_fmt','rgb24','-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.uint8).reshape(-1,160,320,3).astype(np.float32)
g=read(G); m=read(sys.argv[1])
for name,a,b in (('A',0,188),('B',188,405),('C',405,585),('D',585,600)):
    idx=range(a,b,max(1,(b-a)//25))
    gs=np.concatenate([g[i].reshape(-1,3) for i in idx]); ms=np.concatenate([m[i].reshape(-1,3) for i in idx])
    q=[5,25,50,75,95]
    gq=np.percentile(gs,q,axis=0); mq=np.percentile(ms,q,axis=0)
    for c,ch in enumerate('rgb'):
        k,o=np.polyfit(mq[:,c],gq[:,c],1)
        print(name,ch,'gain %.3f off %.1f'%(k,o),'gold',np.round(gq[:,c]).astype(int),'mine',np.round(mq[:,c]).astype(int))
