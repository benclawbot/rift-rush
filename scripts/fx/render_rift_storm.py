#!/usr/bin/env python3
"""Rift Storm: offline ray-marched procedural combustion volume.

No hand-drawn silhouettes or source imagery. Fire is sampled as emissive
gas in 3D, smoke as absorbing/scattering gas; the web runtime sees only
the finished transparent frame images.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image, ImageDraw

np.seterr(under="ignore")
F = np.float32
NEAR_Z, FAR_Z = -1.32, 1.32
PIVOT = (119, 290)
W, H = 282, 340
VIEW = 90.0
SALT = 0x46F8
FRAMES = 28
MAX_SIDE = 2048
def sat(n): return np.clip(n, 0, 1)
def sm(n, a, b):
    m = sat((n-a)/(b-a))
    return m*m*(3-2*m)
def grad(n, stops, colors):
    rgb = [np.interp(n, stops, chan).astype(F) for chan in np.asarray(colors).T]
    return np.stack(rgb, axis=-1)
def srgb(n): return np.where(n < .00313, 12.92*n, 1.055*np.maximum(n,0)**(1/2.4)-.055)
def noise(grid, x, y, z, bias=0):
    a = np.stack([z+13.7+bias,y+32.9+bias,x+23.9+bias], axis=0).astype(F,copy=False)
    return map_coordinates(grid, a, order=1, mode="grid-wrap", prefilter=False)
def save_json(path,obj): path.write_text(json.dumps(obj,separators=(",",":"))+"\n")
def layer(image, opacity, color):
    """Front to back premultiplied accumulation of actual volume opacity."""
    rgb, alpha = image
    transmit = 1.0-alpha
    rgb += color*(opacity*transmit)[...,None]
    alpha += opacity*transmit

def core_field(x,y,z, rng_field, t):
    # Rising heat warps laterally with altitude; domain advection keeps
    # features coherent while fresh, sharper tendrils peel away from sides.
    grow = sm(t,0,.23)
    fade = 1-sm(t,.45,.86)
    reach = .93+1.65*grow+.42*t
    v = y/reach
    height = sat(v)
    bend = .25*height**1.77+.21*np.sin(v*6.9-t*17.3)*height
    n1 = noise(rng_field,x*3.7-v*.4, y*3.85-t*8.85+z*.7+.31*np.sin(x*5.9), z*3.85,1.1)
    n2 = noise(rng_field,x*8.5+n1*.9, y*10.2-t*24.05+x*2.23+n1*1.9, z*8.7,7.8)
    n3 = noise(rng_field,x*21-1.1*t, y*22-51*t, z*25,19.7)
    warpx = (n1-.5)*(.31+.49*v) + np.sin(v*10.3+z*4-t*15)*(.047+.119*height)
    warpz = (n2-.5)*(.16+.40*v)+np.cos(v*5.7-x*3-t*11.5)*.16
    tubes = []
    # Each tube is a density lobe in depth, not a composited 2D sprite.
    for j, (b, zz, ww, yaw, lift) in enumerate([
      (-.10,.04,.295,.32,1.15),(.17,-.30,.227,.49,.91),
      (-.33,.19,.177,-.38,.82),(.35,.24,.184,.75,.69),
    ]):
        taper = sm(v,0,.26)*(1-sm(v,lift*.63,lift))
        cy = b*(.74+.35*v)+bend+yaw*height**1.45+.12*np.sin(t*11+v*10+j*2)
        cz = zz+.19*np.cos(v*8-j*4-t*12)
        radius = (.102+ww*taper+.077*(1-sm(v,.06,.4)))*(.84+.35*grow)
        distance = ((x+warpx-cy)/radius)**2+((z+warpz-cz)/(radius*(.91+j*.14)))**2
        a = (.63+.40*sm(v,-.02,.24))*sm(v,-.27,-.05)*(1-sm(v,lift*.58,lift))
        tube = np.exp(-distance*1.08)*a*(.78+.49*sm(n2,.24,.74))
        tubes.append(tube)
    shell=np.maximum.reduce(tubes) + .26*(tubes[0]+tubes[1]+tubes[2]+tubes[3])
    rough=.53*n1+.30*n2+.17*n3
    ridge=1-np.abs(n2-.49)*2
    core=sat(shell*1.03+(rough-.445)*1.32-.305+.08*ridge)
    emission=sm(core,.06,.61)*fade
    lift=sm(t,.35,.86)*.81
    detachment=.1+.21*t
    body=sm(y,-.25+lift,.07+lift)*sm(reach*1.10-y,-.15,.25)*(1-sm(t,.75,.93))
    flame=emission*body*(.67+.33*grow)
    flicker=np.clip(.84+(n3-.5)*.58,0,1)
    temp = sat(flame**.79*flicker*(1-.64*sm(v,.27,1))*(.86+.33*ridge))
    c_temp=grad(temp,[0,.16,.36,.63,.85,1.0],[
      [.42,.014,.008],[1.43,.052,.009],[2.75,.22,.017],
      [3.55,.97,.082],[4.1,2.58,.65],[4.6,4.47,3.83],
    ])
    # Late low-opacity smoke pursues the original gas, but a slower swirling
    # high lobe persists. Cutouts from fine density noise reveal the scene.
    h=y-.55*t
    rough_shell = x-.19-.30*v-.57*t**1.8+(n1-.5)*.62
    ws = .38+.66*sm(v,.2,.9)+.17*t
    shape = np.exp(-((rough_shell/ws)**2 + ((z+(n1-.5)*.74-.08)/(ws*.92))**2))
    smoketop = (1-sm(h,2.1+grow*.22,3.08))*sm(h,.21+detachment,.79+detachment)
    cloud = (sm(rough, .32,.69)*shape*smoketop*(.13+.68*sm(t,.12,.68))*(1-sm(t,.69,1.04)))
    # Partial self-lighting rather than a dark silhouette drawn over fire.
    scatter = np.exp(-((x-bend-.22)**2/.79 + (y-1.02)**2/(.83+.68*grow)))
    impact_hue = [.061,.048,.055]
    smoke = np.stack([np.full_like(flame,c)+scatter*fade*p for c,p in zip(impact_hue,[.29,.067,.014])],-1)
    return flame,temp,c_temp,cloud,smoke

def add_embers(pre, alpha, t, x, y, seeds):
    # Actual rising point paths in a single volume projection. Stroke or
    # orient by stage-facing only after the finished frame is integrated.
    hot = sm(t,.035,.4)*(1-sm(t,.68,1))
    for i, (delay, drift, lift, sx, sy, glint) in enumerate(seeds):
        dt = t-delay
        if dt<=0: continue
        life=.28+.40*glint
        if dt>=life: continue
        dist=dt/life
        px=sx+drift*dist+.23*dist**2
        py=sy+lift*dist-.23*dist**2
        angle=np.arctan2(lift,drift+.24)
        vx=np.cos(angle);vy=np.sin(angle)
        intensity=(1-dist)**1.3*(.72+.28*np.cos(dt*(36+25*glint)))
        a1=(x-px)*vx+(y-py)*vy
        a2=(x-px)*vy-(y-py)*vx
        lean=np.exp(-(((a1 + .023*(1+2*glint))/(.024+.045*glint))**2+
               (a2/(.008+.009*glint))**2))
        core=np.exp(-((a1/.018)**2 + (a2/.010)**2))
        haze=np.exp(-(((x-px)/(.060+.035*glint))**2+((y-py)/(.068+.052*glint))**2))
        weight=np.clip((lean*.94 + core*.67+haze*.14)*intensity,0,.95)
        col=np.array([2.5, .29+1.0*glint, .027+.34*glint], dtype=F)
        layer((pre,alpha),weight.astype(F),col)

def render(t, field, seeds, depth, pixel_ratio):
    w=round(W*pixel_ratio);h=round(H*pixel_ratio)
    xx,yy = np.meshgrid((np.arange(w,dtype=F)-PIVOT[0]*pixel_ratio)/(VIEW*pixel_ratio),
                         (PIVOT[1]*pixel_ratio-np.arange(h,dtype=F))/(VIEW*pixel_ratio))
    zz=np.linspace(NEAR_Z,FAR_Z,depth,dtype=F)
    rgb, alpha = np.zeros((h,w,3),dtype=F), np.zeros((h,w),dtype=F)
    # The very front floating embers accumulate first; ordinary occlusion
    # subsequently happens against the smoke and flame.
    add_embers(rgb,alpha,t,xx,yy,seeds)
    dz=(FAR_Z-NEAR_Z)/(depth-1)
    for z0 in zz:
        z=np.broadcast_to(z0,xx.shape)
        flame,temp,c,cloud,smoke=core_field(xx,yy,z,field,t)
        # Mixture coefficients approximate Beer-Lambert extinction.
        aflame=3.13*flame*(.51+.43*temp)
        asmoke=1.47*cloud
        absorb=aflame+asmoke
        opacity=(1-np.exp(-absorb*dz)).astype(F,copy=False)
        color=(c*aflame[...,None] + smoke*asmoke[...,None])/np.maximum(1e-7,absorb[...,None])
        layer((rgb,alpha),opacity,color)
    # A field integral spread at the end approximates veiling flare in
    # camera space. This doesn't blur the actual gas structure or outlines.
    soft=gaussian_filter(np.max(rgb,axis=-1),sigma=max(1,7.1*pixel_ratio))
    defr=(soft*.065*(1-sm(t,.45,.86))).astype(F)
    alpha=np.maximum(alpha,defr*.58)
    rgb+=np.stack([defr,defr*.27,defr*.062],-1)
    rgb=np.nan_to_num(rgb/np.maximum(alpha[...,None], .022))
    # Display transform applied to volume radiance, not to the game scene.
    rgb=srgb(sat(1-np.exp(-1.19*rgb)))
    edge=sm(np.arange(w,dtype=F),0,13*pixel_ratio)*sm(w-1-np.arange(w,dtype=F),0,15*pixel_ratio)
    edge_y=sm(np.arange(h,dtype=F),0,13*pixel_ratio)*sm(h-1-np.arange(h,dtype=F),0,11*pixel_ratio)
    rgba=np.concatenate([rgb,sat(alpha*edge[None,:]*edge_y[:,None])[...,None]],-1)
    p=np.rint(sat(rgba)*255).astype(np.uint8)
    p[p[:,:,3]<2]=0
    return Image.fromarray(p)

def make(out, count, depth, pixel_ratio, preview):
    out.mkdir(parents=True,exist_ok=True)
    rand=np.random.default_rng(SALT)
    field=rand.random((35,39,37),dtype=F)
    seeds=[(rand.uniform(.02,.56),rand.uniform(-1.08,1.63),rand.uniform(.53,1.94),
       rand.uniform(-.37,.86),rand.uniform(-.15,1.0),rand.random()) for _ in range(72)]
    rects=[];pages=[];sheet=Image.new("RGBA",(MAX_SIDE,MAX_SIDE));x=y=row=right=0
    def flush():
        nonlocal sheet,x,y,row,right
        if not right or not y+row:return
        name=f"storm-{len(pages)}.webp"
        sheet.crop((0,0,right,y+row)).save(out/name,quality=87,method=4,alpha_quality=100,exact=True)
        pages.append(name); sheet=Image.new("RGBA",(MAX_SIDE,MAX_SIDE));x=y=row=right=0
    proofs=[]
    for i in range(count):
        # First displayed cel contains a small hot ignition. Final cel shows
        # only translucent residue and drifting embers.
        time=.025+(.96-.025)*i/(count-1)
        im=render(time,field,seeds,depth,pixel_ratio)
        if preview and i in {round(p*(count-1)/6) for p in range(7)}:proofs.append((i,im.copy()))
        bounds=im.getchannel("A").getbbox()
        if not bounds:bounds=(0,0,1,1)
        l,t,r,b=bounds
        w,h=r-l+6,b-t+6
        if x+w>MAX_SIDE:x=0;y+=row;row=0
        if y+h>MAX_SIDE:flush()
        sheet.paste(im.crop(bounds),(x+3,y+3))
        rects.append(dict(a=len(pages),x=x,y=y,w=w,h=h,px=round(PIVOT[0]*pixel_ratio)-l+3,py=round(PIVOT[1]*pixel_ratio)-t+3))
        row=max(row,h);x+=w;right=max(right,x)
        if i%5==0:print(f"frame {i}/{count}",flush=True)
    flush()
    save_json(out/"fire.json",dict(atlases=pages,scale=pixel_ratio,rects=rects))
    if preview:
        p=Image.new("RGB",(W*len(proofs),H+40),"#201923")
        g=ImageDraw.Draw(p)
        for j,(i,im) in enumerate(proofs):
            im=im.resize((W,H),Image.Resampling.LANCZOS)
            p.paste(im,(W*j,18),im);g.text((W*j+9,10),f"FRAME {i}",fill="#ffe3b4")
        p.save(out/"frame-check.jpg",quality=94)
    print(f"{count} frames, {len(pages)} pages, {sum((out/p).stat().st_size for p in pages)} bytes")

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("output", type=Path)
    ap.add_argument("--frames",type=int,default=FRAMES)
    ap.add_argument("--depth",type=int,default=34)
    ap.add_argument("--pixel-ratio",type=float,default=1)
    ap.add_argument("--preview",action="store_true")
    a=ap.parse_args()
    make(a.output,a.frames,a.depth,a.pixel_ratio,a.preview)

