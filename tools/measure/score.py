"""SSIM, pixel error and colour offset per shot. Run from the repo root: score.py rebuild.mp4"""
import os, re, subprocess, sys, glob
import numpy as np
from PIL import Image
G='reference/original-gold-video.mp4'
def read(p):
    r=subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-frames:v','600','-vf','scale=320:160:flags=area','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,160,320,3).astype(np.float32)
g=read(G)
def box(a,k=8):
    c=np.cumsum(np.cumsum(np.pad(a,((1,0),(1,0))),0),1)
    return (c[k:,k:]-c[:-k,k:]-c[k:,:-k]+c[:-k,:-k])/(k*k)
def ssim(a,b):
    a=a.astype(np.float64); b=b.astype(np.float64)
    ma,mb=box(a),box(b); va=box(a*a)-ma*ma; vb=box(b*b)-mb*mb; cov=box(a*b)-ma*mb
    return (((2*ma*mb+6.5)*(2*cov+58.5))/((ma*ma+mb*mb+6.5)*(va+vb+58.5))).mean()

RANGES=(('A',0,188),('B',188,405),('C',405,585),('D',585,600))

if os.path.isdir(sys.argv[1]):
    d=sys.argv[1]
    items=[]
    for path in glob.glob(os.path.join(d,'f*.png')):
        m=re.search(r'f(\d+)\.png$', os.path.basename(path))
        if m:
            items.append((int(m.group(1)), path))
    items.sort()
    byshot={r[0]:[] for r in RANGES}
    for frame,path in items:
        for name,a,b in RANGES:
            if a <= frame < b:
                byshot[name].append((frame,path)); break
    ssims=[]
    for name,a,b in RANGES:
        if not byshot[name]:
            continue
        fs=[]; es=[]; dcs=[]
        for frame,path in byshot[name]:
            img=Image.open(path).convert('RGB').resize((320,160),Image.BOX)
            arr=np.asarray(img,dtype=np.float32)
            ref=g[frame]
            s=ssim(arr.mean(2),ref.mean(2))
            err=np.abs(arr-ref).mean()
            dc=arr.mean((0,1))-ref.mean((0,1))
            fs.append(s); es.append(err); dcs.append(dc)
        s=float(np.mean(fs)); err=float(np.mean(es)); dc=np.mean(dcs,0)
        print(name,'ssim %.3f'%s,'abs err %.1f'%err,'colour offset rgb',np.round(dc,1))
        ssims.append(s)
    print('mean ssim %.3f'%float(np.mean(ssims)))
    # sheet
    rows=[]
    for frame,path in items:
        img=Image.open(path).convert('RGB')
        r=subprocess.run(['ffmpeg','-loglevel','error','-i',G,'-vf','select=eq(n\\,%d),scale=480:240'%frame,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout
        orig=Image.frombytes('RGB',(480,240),r)
        row=Image.new('RGB',(960,240))
        row.paste(img.resize((480,240),Image.BOX),(0,0))
        row.paste(orig,(480,0))
        rows.append(row)
    if rows:
        sheet=Image.new('RGB',(960,240*len(rows)))
        for i,row in enumerate(rows):
            sheet.paste(row,(0,240*i))
        sheet.save(os.path.join(d,'sheet.png'))
    sys.exit()

m=read(sys.argv[1])
for name,a,b in (('A',0,188),('B',188,405),('C',405,585),('D',585,600)):
    idx=range(a,b,max(1,(b-a)//25))
    s=np.mean([ssim(g[i].mean(2),m[i].mean(2)) for i in idx])
    err=np.mean([np.abs(g[i]-m[i]).mean() for i in idx])
    dc=np.mean([m[i].mean((0,1))-g[i].mean((0,1)) for i in idx],0)
    print(name,'ssim %.3f'%s,'abs err %.1f'%err,'colour offset rgb',np.round(dc,1))
