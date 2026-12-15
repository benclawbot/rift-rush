import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SPRITE_ATLASES} from '../dist/sprite-atlas.js';
import {cuffSplit,drawSpriteFighter,registerSpriteAtlas,setSpriteMode} from '../dist/sprite-render.js';
import {drawFighter} from '../dist/fighters.js';
import {sampleMotion} from '../dist/motion.js';

// Read dimensions from each extended WebP header. No native image library or
// browser is necessary for the registration, rig, and contact tests.
function imageFor(atlas){
  const bytes=readFileSync(new URL('../dist/'+atlas.src,import.meta.url));
  assert.equal(bytes.toString('ascii',8,16),'WEBPVP8X');
  assert.ok(bytes[20]&16,'part atlas needs transparency');
  return {naturalWidth:bytes.readUIntLE(24,3)+1,naturalHeight:bytes.readUIntLE(27,3)+1,complete:true};
}

test('skins are opt-in; registration never offers a partial costume',()=>{
  const skin=SPRITE_ATLASES[0],image=imageFor(skin);
  assert.equal(registerSpriteAtlas(0,image),true);
  assert.equal(drawSpriteFighter(null,null,0),false);
  setSpriteMode(true);
  try {
    assert.equal(registerSpriteAtlas(1,{...image,complete:false}),false);
    assert.equal(registerSpriteAtlas(1,image,{rects:skin.rects.slice(1)}),false);
    assert.equal(registerSpriteAtlas(1,{...image,naturalHeight:100}),false);
    assert.equal(drawSpriteFighter(null,null,1),false);
  } finally {setSpriteMode(false);}
});

// Track each placement in local rig space, just before drawImage. The outer
// canvas alone owns screen scaling, facing and camera movement.
function trace(atlas){
  const parts=[],stack=[];
  let joint;
  const finite=(...args)=>assert.ok(args.every(Number.isFinite));
  return {
    parts,stack,globalAlpha:1,
    beginPath(){},closePath(){},clip(){},fill(){},stroke(){},
    lineTo:finite,moveTo:finite,quadraticCurveTo:finite,
    rotate:finite,transform:finite,scale:finite,
    save(){stack.push(joint);},
    restore(){assert.ok(stack.length);joint=stack.pop();},
    translate(x,y){finite(x,y);joint=[x,y];},
    drawImage(image,sx,sy,sw,sh,x,y,w,h){
      finite(sx,sy,sw,sh,x,y,w,h);
      assert.ok(w>0 && h>0 && sw>0 && sh>0);
      assert.ok(sx>=0 && sy>=0 && sx+sw<=image.naturalWidth && sy+sh<=image.naturalHeight);
      const index=atlas.rects.findIndex(([a,b,c,d])=>a===sx&&b===sy&&c===sw&&d===sh);
      parts.push({index,joint,y,h});
    }
  };
}

test('all four painted rigs follow the original sampler, with boots and gloves locked to the same contact points',()=>{
  assert.equal(SPRITE_ATLASES.length,4);
  setSpriteMode(true);
  try {
    for(const [id,atlas] of SPRITE_ATLASES.entries()){
      assert.equal(registerSpriteAtlas(id,imageFor(atlas)),true);
      for(const pose of ['idle','walk','guard','crouch','dash','jump','punch','kick','throw','special','super','down']){
        const g=trace(atlas),f={id,pose,t:.4,vx:pose==='walk'?5:0,facing:1};
        const motion=sampleMotion(f,.32),initial=structuredClone(motion);
        drawFighter(g,f,.32,motion,id%3);
        assert.equal(g.stack.length,0);
        assert.deepEqual(motion,initial);
        const boots=g.parts.filter(p=>p.index===8);
        const gloves=g.parts.filter(p=>p.index===4||p.index===5);
        assert.deepEqual(boots.map(p=>p.joint[0]),[motion.j[8][0],motion.j[10][0]]);
        assert.deepEqual(gloves.map(p=>p.joint[0]),[motion.j[4][0],motion.j[6][0]]);
        if(pose==='idle')for(const p of boots)assert.equal(p.joint[1]+p.y+p.h,0);
        if(pose==='throw')assert.ok(gloves.every(p=>p.index===5));
        for(const i of [2,6,7])assert.equal(g.parts.filter(p=>p.index===i).length,2);
        const wrists=new Set(g.parts.filter(p=>p.index===3).map(p=>p.joint.join(',')));
        assert.equal(wrists.size,2);
        // Hair and scarves are behind the figure. The face is under the near
        // arm and in front of the far arm, even during extreme wind-ups.
        const face=g.parts.findLast(p=>p.index===0);
        assert.ok(g.parts.indexOf(gloves[0])<g.parts.indexOf(face));
        assert.ok(g.parts.indexOf(face)<g.parts.indexOf(gloves[1]));
      }
    }
  } finally {setSpriteMode(false);}
});

test('forearm cuff map preserves bend endpoints without stretching long wraps',()=>{
  for(let h=1;h<=300;h++){
    const [a,b]=cuffSplit(h,.89,.59,27);
    assert.ok(a>0 && a<h && b>0 && b<h);
    if(h<=48)assert.equal(a,b);
    if(h>=100)assert.ok(Math.abs(h*.89-b-27)<1e-9);
    if(h>1){
      const prev=cuffSplit(h-1,.89,.59,27)[1];
      assert.ok(Math.abs(prev-b)<2);
    }
  }
});
