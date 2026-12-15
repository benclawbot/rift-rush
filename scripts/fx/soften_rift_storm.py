import argparse
from pathlib import Path
import json,numpy as np
from PIL import Image, ImageDraw
parser=argparse.ArgumentParser(); parser.add_argument("output",type=Path); root=parser.parse_args().output; q=json.loads((root/"fire.json").read_text())
p=q["scale"];W=round(282*p);H=round(340*p)
XP=round(119*p);YP=round(290*p)
ims=[Image.open(root/f).convert("RGBA") for f in q["atlases"]]
proofs=[]
def sm(x,a,b):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
for i,r in enumerate(q["rects"]):
    a,x,y,w,h,px,py=[r[k] for k in ("a","x","y","w","h","px","py")]
    im=ims[a]
    src=np.asarray(im.crop((x,y,x+w,y+h))).copy()
    X=np.arange(w)+XP-px;Y=np.arange(h)+YP-py
    xx=sm(X,0,13*p)*sm(W-1-X,0,15*p)
    yy=sm(Y,0,13*p)*sm(H-1-Y,0,11*p)
    src[:,:,3]=np.rint(src[:,:,3]*xx[None,:]*yy[:,None]).astype(np.uint8)
    src[src[:,:,3]<2]=0
    now=Image.fromarray(src)
    im.paste(now,(x,y))
    if i in {0,4,9,14,18,22,27}:
        em=Image.new("RGBA",(W,H))
        em.paste(now,(XP-px,YP-py))
        proofs.append((i,em.resize((282,340),Image.Resampling.LANCZOS)))
for name,im in zip(q["atlases"],ims): im.save(root/name,quality=89,method=3,alpha_quality=100,exact=True)
pr=Image.new("RGB",(282*len(proofs),380),"#201923");dr=ImageDraw.Draw(pr)
for j,(i,im) in enumerate(proofs):
    pr.paste(im,(282*j,18),im);dr.text((282*j+9,10),f"FRAME {i}",fill="#ffe3b4")
pr.save(root/"frame-check.jpg",quality=94)

