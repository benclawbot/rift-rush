import json, pathlib, sys
from PIL import Image
from hashlib import sha256
import numpy as np
root=pathlib.Path(sys.argv[1])
book=json.loads((root/"fire.json").read_text())
assert 0<book["scale"]<=1.5
sheets=[Image.open(root/name).convert("RGBA") for name in book["atlases"]]
assert len(book["rects"])==28
assert all(im.width<=2048 and im.height<=2048 for im in sheets)
docs=[]; seen=set()
for i,r in enumerate(book["rects"]):
    a,x,y,w,h,px,py=[r[key] for key in ("a","x","y","w","h","px","py")]
    im=sheets[a]
    assert x>=0 and y>=0 and w>1 and h>1 and x+w<=im.width and y+h<=im.height
    fg=np.asarray(im.crop((x,y,x+w,y+h)))
    alpha=fg[:,:,3]
    assert (alpha[:2]==0).all() and (alpha[-2:]==0).all() and (alpha[:,:2]==0).all() and (alpha[:,-2:]==0).all()
    code=sha256(fg.tobytes()).hexdigest()
    assert code not in seen
    seen.add(code)
    docs.append((i,w,h,int(alpha.sum()),int(alpha.max())))
assert docs[6][3]>docs[0][3]*2
assert docs[-1][3]<max(d[3] for d in docs)*.17
print(f"{len(seen)} unique transparent stages, valid crop bounds and gutters. Peak alpha {max(z[4] for z in docs)}. Late vs peak energy {docs[-1][3]/max(z[3] for z in docs):.1%}.")
print("Atlas dimensions:",[im.size for im in sheets],sum((root/name).stat().st_size for name in book["atlases"]))
print("Source cels (frame,width,height,alpha integral,peak opacity):",docs)

