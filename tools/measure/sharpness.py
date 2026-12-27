"""Fine detail by band, video against original: sharpness.py video.mp4 (ratio above 1 = crisper)"""
import subprocess, sys, numpy as np
from PIL import Image, ImageFilter
G='reference/original-gold-video.mp4'
def frame(p,f):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-vf',f'select=eq(n\\,{f})','-frames:v','1','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True,check=True).stdout
    return Image.fromarray(np.frombuffer(r,np.uint8).reshape(640,1280))
def bands(im):
    levels=[np.asarray(im,np.float32)]+[np.asarray(im.filter(ImageFilter.GaussianBlur(s)),np.float32) for s in (1,2.5,6)]
    return [levels[i]-levels[i+1] for i in range(3)]
REGIONS={'A':(90,{'sky':(0,160),'city':(200,420),'water':(440,640)}),'B':(300,{'all':(0,640)}),'C':(520,{'all':(0,640)}),
         'D':(592,{'upper':(0,360),'street':(430,640)})}
for k,(f,regs) in REGIONS.items():
    a=bands(frame(G,f)); b=bands(frame(sys.argv[1],f))
    for n,(y0,y1) in regs.items():
        xs=slice(380,1280) if k=='D' else slice(160,1280)
        print(k,n,' '.join('%.2f/%.2f=%.2f'%(np.abs(a[i][y0:y1,xs]).mean(),np.abs(b[i][y0:y1,xs]).mean(),np.abs(b[i][y0:y1,xs]).mean()/np.abs(a[i][y0:y1,xs]).mean()) for i in range(3)))
