import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {Combat} from '../dist/combat.js';
import {validateFireAtlas,RiftStormVolume,makeStormRearSprite} from '../dist/rift-storm-volume.js';
import {SignatureTimeline} from '../dist/signature-fx.js';
const image={naturalWidth:1024,naturalHeight:1024};
const model={scale:1,images:[image],atlases:['storm-0.webp'],rects:
  Array.from({length:28},(_,n)=>({a:0,x:n%4*200,y:n%3*210,w:190,h:210,px:106,py:185}))};
test('atlas dimensions and pivots are safe for both WebGL and Canvas',()=>{
  assert.ok(validateFireAtlas(model,model.images));
  assert.equal(validateFireAtlas({...model,rects:[...model.rects,{...model.rects[0],a:1}]},model.images),false);
  const f={id:0,x:320,y:0,facing:1,action:{name:'riftStorm',frame:7,move:{projectile:19}}};
  const storm=new RiftStormVolume({book:()=>model}),sample=storm.rear(f,26,607);
  assert.ok(sample?.rect);
  const l=makeStormRearSprite(T),r=makeStormRearSprite(T);
  try{
    l.update(sample,607);r.update({...sample,facing:-1},607);
    assert.ok(l.root.visible&&r.root.visible&&l.root.isSprite);
    assert.ok(l.root.position.z<-2);
    assert.equal(l.root.material.depthTest,true);
    assert.equal(l.root.material.depthWrite,false);
    assert.equal(l.root.center.x+r.root.center.x,1);
    assert.equal(l.root.material.map.source,r.root.material.map.source);
    assert.equal(l.root.material.map.repeat.x,-r.root.material.map.repeat.x);
    l.update(null,607);assert.equal(l.root.visible,false);
  }finally{l.dispose();r.dispose();}
});
test('late or missing sheets do not switch a cast mid-animation, and reduced never starts raster',()=>{
  let available=null;
  const storm=new RiftStormVolume({book:()=>available});
  const f={id:0,x:320,y:0,facing:1,action:{name:'riftStorm',frame:1,move:{projectile:19}}};
  assert.equal(storm.rear(f,0,607),null);
  available=model;f.action.frame=8;
  assert.equal(storm.rear(f,8,607),null);
  f.action={...f.action};
  assert.ok(storm.rear(f,10,607));
  assert.equal(storm.rear(f,11,607,{reduced:true}),null);
  assert.equal(storm.projectile({type:'projectile',move:'riftStorm',id:1},f,17,{reduced:true}),false);
  f.action.frame=19;assert.equal(storm.rear(f,19,607),null);
});
test('only a confirmed collision on the tracked Rift Storm projectile spawns the raster impact',()=>{
  for(const kind of ['hit','block','whiff']){
    const storm=new RiftStormVolume({book:()=>model}),timeline=new SignatureTimeline();
    let b,t=0,casts=0,cells=[],accepted=0;
    b=new Combat({p1:0,p2:1,mode:'versus',seed:47,onEvent:e=>{
      if(e.type==='projectile')casts+=Number(storm.projectile(e,b.fighters[e.owner],t));
      if(e.type==='hit'||e.type==='block')accepted+=Number(storm.contact(e,e.x,607-e.y,t));
    }});
    [b.fighters[0].x,b.fighters[1].x]=[302,669];
    b.fighters[0].meter=100;
    for(t=0;t<95;t++){
      b.step([{super:t===(kind==='whiff'?1:0),up:kind==='whiff'&&t===0},{guard:kind==='block',down:kind==='whiff'}]);
      const f=b.fighters[0],p=storm.rear(f,t,607);
      if(p)cells.push(p.index);
      timeline.observe(0,f,null,t,607,{},storm.use(f,t,{}));
      if(accepted)break;
    }
    assert.equal(casts,1,kind);
    assert.ok(cells.length>8&&new Set(cells).size>3,kind);
    assert.equal(timeline.cues.length,0,'no old tall cast overlay');
    if(kind==='hit'){
      assert.equal(accepted,1);
      assert.ok(storm.impacts[0].x>490,'impact is remote from the caster');
      const c={globalAlpha:1,save(){},restore(){},translate(){},scale(){},drawImage(){}};
      assert.equal(storm.draw(c,t),1);
      assert.equal(storm.draw(c,t+20),1,'smoke tail remains, no second blast');
      assert.equal(storm.draw(c,t+20,{reduced:true}),0);
      assert.equal(storm.contact({type:'hit',move:'riftStorm',projectile:1},940,400,t+1),false,'id is consumed');
      storm.advance(t+40);assert.equal(storm.impacts.length,0);
    }else{
      assert.equal(accepted,0,kind);
      assert.equal(storm.impacts.length,0,kind);
    }
  }
});

test('only a tracked Rift Storm projectile receives the smaller forward-pointing raster',()=>{
  const f={id:0,action:{name:'riftStorm',frame:19,move:{projectile:19}}};
  const p={x:450,id:3,super:true,fighterId:0,facing:1};
  const storm=new RiftStormVolume({book:()=>model}),marks=[],angles=[];
  const c={globalAlpha:1,save(){},restore(){},translate(x,y){marks.push([x,y]);},scale(){},rotate(a){angles.push(a);},drawImage(){}};
  assert.equal(storm.drawProjectile(c,p,25,340),false);
  assert.equal(storm.projectile({type:'projectile',move:'riftStorm',id:3},f,25),true);
  assert.equal(storm.drawProjectile(c,p,27,340),true);
  assert.deepEqual(marks,[[430,342],[478,340]]);
  assert.deepEqual(angles,[-Math.PI/2,-Math.PI/2]);
  assert.equal(storm.drawProjectile(c,p,27,340,{reduced:true}),false);
  assert.equal(storm.drawProjectile(c,{...p,super:false},27,340),false);
});
