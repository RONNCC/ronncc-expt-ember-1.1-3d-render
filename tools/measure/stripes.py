"""Angle, period and offset of the yellow crossing stripes: stripes.py video.mp4 300,320"""
import subprocess, sys, numpy as np
def read(p,f):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-vf',f'select=eq(n\\,{f}),scale=640:320:flags=area','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.uint8).reshape(320,640,3).astype(np.float32)
def yellow(a):
    r,g,b=a[...,0],a[...,1],a[...,2]
    return (np.clip((r-b-22)/30,0,1)*np.clip((g/(r+1)-0.55)*8,0,1)*np.clip((0.97-g/(r+1))*10,0,1)).astype(np.float64)
for f in map(int,sys.argv[2].split(',')):
    m=yellow(read(sys.argv[1],f))
    win=np.outer(np.hanning(320),np.hanning(640))
    m=(m-(m*win).sum()/win.sum())*win
    F=np.fft.rfft2(m,(2048,2048))
    fy=np.fft.fftfreq(2048)[:,None]; fx=np.fft.rfftfreq(2048)[None,:]
    rad=np.hypot(fx,fy); ang=np.degrees(np.arctan2(fy,fx))
    # stripe normal points right and a little up/down; period 25..330 px at 640 wide
    ok=(rad>1/330)&(rad<1/25)&(fx>0)&(ang>-65)&(ang<5)
    A=np.where(ok,np.abs(F),0)
    iy,ix=np.unravel_index(np.argmax(A),A.shape)
    u,v=fx[0,ix],fy[iy,0]
    P=1/np.hypot(u,v); a=np.degrees(np.arctan2(v,u))
    c=(-np.angle(F[iy,ix])/(2*np.pi))%1*P
    print(f,round(f/30,2),'angle %.1f period %.1f offset %.1f'%(a,P*2,c*2),flush=True)
