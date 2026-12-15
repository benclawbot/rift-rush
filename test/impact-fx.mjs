import test from 'node:test';
import assert from 'node:assert/strict';
import {Arena} from '../dist/arena.js';
import {impactProfile,impactFrame,impactParticle,drawImpact,bakedImpactAnchor,MAX_IMPACT_PARTICLES,MAX_IMPACT_SHOTS} from '../dist/impact-fx.js';
import {drawVesperFinisher} from '../dist/vesper-impact-art.js';

test('contacts choose distinct effects, with guard overriding super and counter',()=>{
  const cases=[
    [{type:'block',super:true,counter:true},'guard'],
    [{type:'hit',damage:5},'hit'],
    [{type:'hit',move:'heavy',damage:8},'heavy'],
    [{type:'hit',damage:18,counter:true},'counter'],
    [{type:'hit',damage:18,counter:true,super:true},'super'],
    [{type:'throw'},'throw'],[{type:'clash'},'clash'],[{type:'throwtech'},'guard']
  ];
  for(const [e,k] of cases)assert.equal(impactProfile(e)?.impact,k);
  for(const type of ['special','super','whiff','dash','jump','land','projectile','ko']){
    assert.equal(impactProfile({type}),null);
  }
});
test('reduced motion uses a small nonexpanding mark with no white flash or flying particles',()=>{
  const shot={...impactProfile({type:'hit',super:true}),x:0,y:0,direction:1,age:0};
  assert.equal(impactFrame(shot,true).r,impactFrame({...shot,age:5},true).r);
  assert.equal(impactFrame({...shot,age:10},true),null);
  assert.ok(impactFrame({...shot,age:5}).r>impactFrame(shot).r);
  assert.equal(impactFrame({...shot,age:shot.life}),null);
  let calls=[];
  const c=new Proxy({globalAlpha:1},{get:(o,k)=>o[k]??((...args)=>calls.push([k,args]))});
  drawImpact(c,shot,true,()=>assert.fail('full ornament in reduced motion'));
  assert.ok(calls.length<16);
  assert.equal(c.fillStyle,shot.color);
});
test('impact particles are deterministic, deflect on block, and Arena caps concurrent work',()=>{
  const shot={...impactProfile({type:'block'}),x:710,y:367,seed:917,direction:1};
  assert.deepEqual(impactParticle(shot,6),impactParticle(shot,6));
  assert.ok(impactParticle(shot,0).vx<0);
  const arena=Object.assign(Object.create(Arena.prototype),{reduce:{matches:false}});
  arena.reset(0);
  const hit={x:720,y:159,owner:1,target:0,type:'hit',move:'heavy',damage:15,fighterId:0};
  for(let i=0;i<50;i++)arena.effect(hit);
  assert.equal(arena.sparks.length,MAX_IMPACT_PARTICLES);
  assert.equal(arena.shots.length,MAX_IMPACT_SHOTS);
  for(let i=0;i<60;i++)arena.tick();
  assert.deepEqual([arena.shots.length,arena.sparks.length],[0,0]);
  arena.reduce.matches=true;arena.effect(hit);
  assert.equal(arena.sparks.length,0);
  assert.equal(arena.shots.length,1);
});
test('with no pose solver baked impact uses the authored boot tip near the actual collision',()=>{
  const a={x:587,y:0,facing:1,action:{name:'kick'}},b={x:706},motions=[{baked:true,clip:'closeKick',rect:{tip:[96,218]}},{}];
  const base={owner:0,target:1,age:0,contact:'block',move:'kick',x:656,y:391};
  assert.deepEqual(bakedImpactAnchor(base,[a,b],motions,607),{x:683,y:389,z:-2,height:218,strike:'kick',source:'baked'});
  assert.equal(bakedImpactAnchor({...base,move:'punch'},[a,b],motions,607),null);
  assert.equal(bakedImpactAnchor({...base,projectile:9},[a,b],motions,607),null);
  assert.equal(bakedImpactAnchor({...base,age:9},[a,b],motions,607),null);
  assert.equal(bakedImpactAnchor({...base,x:400},[a,b],motions,607),null);
  assert.equal(bakedImpactAnchor(base,[a,b],[{},{}],607),null);
});
test('Vesper’s ornamental ribbon only triggers on successful Neon Cyclone hits',()=>{
  const s={variant:1,move:'neonCyclone',impact:'super',contact:'hit',guard:false,knockdown:true};
  const f={u:.1,r:88,gain:.64};
  for(const [shot,frame] of [[{...s,guard:true},f],[s,{...f,reduced:true}],[{...s,variant:0},f],[{...s,contact:'block'},f],[{...s,knockdown:false},f]]){
    assert.equal(drawVesperFinisher({},shot,frame),false);
  }
  const c=new Proxy({globalAlpha:1},{get:(o,k)=>o[k]??(()=>{})});
  assert.equal(drawVesperFinisher(c,s,f),true);
});

test('a baked jab or heavy uses the hand marker and never the currently unavailable foot marker',()=>{
  for(const move of ['punch','heavy']){
    const a={x:420,y:0,facing:1,action:{name:move}},b={x:560,y:0,facing:-1};
    const hit={owner:0,target:1,age:0,contact:'hit',move,x:530,y:430};
    const mark={baked:true,clip:'punch',rect:{tip:[114,242]}};
    const p=bakedImpactAnchor(hit,[a,b],[mark],607);
    assert.equal(p?.strike,'punch');
    assert.equal(p?.x,534);
    assert.equal(p?.y,365);
    assert.equal(bakedImpactAnchor(hit,[a,b],[{...mark,clip:'kick'}],607),null);
  }
});
