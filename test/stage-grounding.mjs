import test from 'node:test';
import assert from 'node:assert/strict';
import {StageGrounding, groundProjection} from '../dist/stage-grounding.js';

test('grounding follows each stage light, and the dry shrine has no mirror',()=>{
  const left=groundProjection(1,127,0),right=groundProjection(1,1160,0);
  assert.ok(left.shear<0 && right.shear>0);
  assert.ok(left.shift===0);
  assert.equal(left.wet,0);
  assert.equal(left.reflectionOpacity,0);
  assert.ok(groundProjection(0,640,0).wet>0 && groundProjection(2,640,0).wet>0);
});

test('airborne shadow leaves the feet and both projections soften with altitude',()=>{
  for(const stage of [0,1,2]){
    const on=groundProjection(stage,505,0),off=groundProjection(stage,505,200);
    assert.ok(off.shift<on.shift);
    assert.ok(off.drop>on.drop);
    assert.ok(off.opacity>0 && off.opacity<on.opacity);
    if(on.wet)assert.ok(off.reflectionDepth>0 && off.reflectionOpacity<on.reflectionOpacity);
  }
});

test('draw shares a low-res mask across both fighters and never mutates the sampled motion',()=>{
  const gradient={addColorStop(){}};
  const calls=[];
  function context(){
    return new Proxy({}, {get(target,key){
      return target[key]||((...args)=>{
        if(key==='drawImage')calls.push(args[0]);
        if(key==='createLinearGradient')return gradient;
      });
    }});
  }
  let scratch=null,create=0;
  const prev=globalThis.document;
  globalThis.document={createElement(name){
    assert.equal(name,'canvas');create++;
    scratch={getContext:()=>context()};
    return scratch;
  }};
  try{
    const floor=new StageGrounding(), arena=context();
    const f={id:3,x:470,y:0,facing:1,pose:'idle',t:.43};
    const motion={baked:true,scale:1,image:{},rect:{x:0,y:0,w:100,h:260,px:50,py:260}};
    const before=structuredClone(motion);
    floor.draw(arena,0,f,motion,607,24);
    assert.equal(calls.splice(0).length,5); // one sprite, three water bands, one cast
    floor.draw(arena,0,{...f,id:1,facing:-1},motion,607,24,true);
    assert.equal(calls.splice(0).length,3); // one sprite, unanimated mirror, cast
    floor.draw(arena,1,f,motion,607,24);
    assert.equal(calls.length,2); // one sprite, dry shrine only casts
    assert.equal(calls[1],scratch);
    assert.equal(create,1);
    assert.equal(scratch.width*scratch.height,160*156);
    assert.deepEqual(motion,before);
  }finally{
    if(prev===undefined)delete globalThis.document;
    else globalThis.document=prev;
  }
});
