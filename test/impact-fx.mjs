import test from 'node:test';
import assert from 'node:assert/strict';
import {Arena} from '../dist/arena.js';
import {Combat} from '../dist/combat.js';
import {impactProfile,impactFrame,impactParticle,drawImpact,bakedImpactAnchor,MAX_IMPACT_PARTICLES,MAX_IMPACT_SHOTS} from '../dist/impact-fx.js';
import {drawVesperFinisher} from '../dist/vesper-impact-art.js';

function fight(id,kind,reduced=false){
  const arena=Object.assign(Object.create(Arena.prototype),{reduce:{matches:reduced}});
  arena.reset(0);
  const battle=new Combat({mode:'versus',p1:id,p2:(id+1)%4,seed:69,onEvent:e=>arena.effect(e)});
  arena.fighters=battle.fighters;
  [battle.fighters[0].x,battle.fighters[1].x]=[580,kind==='miss'?990:691];
  for(let tick=0;tick<42;tick++){
    const guard=kind==='guard'?{guard:true}:tick===0&&kind==='counter'?{heavy:true}:{};
    arena.tick();
    battle.step([tick?{}:kind==='heavy'?{heavy:true}:{punch:true},guard]);
    if(arena.shots.some(p=>p.type==='burst'))break;
  }
  return arena;
}

function tracePaint(arena){
  let draws=0,depth=0;
  const colours=new Set(),ops=[];
  const ctx=new Proxy({
    globalAlpha:1,save(){depth++},restore(){depth--;assert.ok(depth>=0)},
    createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),
  },{get:(o,key)=>o[key]??((...args)=>{
    assert.ok(args.every(Number.isFinite),key+' must use finite coordinates');
    ops.push(key);
    if(key==='fill'||key==='stroke'||key==='fillRect'){
      const color=key==='stroke'?o.strokeStyle:o.fillStyle;
      if(typeof color==='string')colours.add(color);
      draws++;
    }
  })});
  arena.drawEffects(ctx);
  assert.equal(depth,0,'all transforms balanced');
  return {draws,colours,ops};
}

test('actual contacts: themed jab, split heavy, gold counter; no strike accent on guard or whiff',()=>{
  const families=new Set(),shapes=new Set();
  for(let id=0;id<4;id++){
    for(const kind of ['hit','heavy','counter','guard','miss']){
      const arena=fight(id,kind),paint=tracePaint(arena),shot=arena.shots.at(-1);
      if(kind==='miss'){
        assert.equal(paint.draws,0);assert.equal(arena.sparks.length,0);
        continue;
      }
      assert.equal(shot.impact,kind);
      if(kind==='guard'){
        assert.equal(shot.contact,'block');
        assert.ok(arena.sparks.every(s=>s.fleck==null));
        assert.ok(!paint.colours.has('#ff9e1c'));
        assert.ok(!paint.ops.includes('bezierCurveTo'));
        continue;
      }
      assert.equal(shot.contact,'hit');
      assert.equal(shot.variant,id);assert.ok(arena.sparks.some(s=>s.fleck===id));
      assert.ok(paint.colours.has(shot.color));
      assert.equal(paint.colours.has('#ff9e1c'),kind==='counter');
      assert.equal(paint.ops.includes('ellipse'),kind==='heavy');
      if(kind==='hit'){families.add(shot.color);shapes.add(paint.ops.join(':'));}
      assert.ok(paint.draws<=74,'one contact must stay within the Canvas paint budget');
      assert.deepEqual(tracePaint(arena),paint,'extra display refresh cannot advance FX');
      arena.tick();arena.tick();arena.tick();
      assert.ok(tracePaint(arena).draws<=74);
    }
  }
  assert.equal(families.size,4);assert.equal(shapes.size,4);
});

test('motion preference suppresses all four contact accents, including after a mid-hit change',()=>{
  for(let id=0;id<4;id++){
    for(const before of [false,true]){
      const arena=fight(id,'counter',before);
      arena.reduce.matches=true;
      const paint=tracePaint(arena);
      assert.equal(paint.draws,2);
      assert.ok(!paint.ops.includes('rotate')&&!paint.colours.has('#ff9e1c'));
      for(let i=0;i<10;i++)arena.tick();
      assert.equal(tracePaint(arena).draws,0);
    }
  }
});

test('a simultaneous trade keeps both strikes; older bursts decay to a capped fleck trail',()=>{
  const arena=fight(0,'counter');
  for(let id=1;id<12;id++)arena.effect({type:'hit',counter:true,move:'punch',
    fighterId:id%4,owner:id%2,target:1-id%2,damage:5,x:660,y:224});
  const paint=tracePaint(arena);
  assert.ok(paint.colours.has(impactProfile({type:'hit',fighterId:2}).color));
  assert.ok(paint.colours.has(impactProfile({type:'hit',fighterId:3}).color));
  assert.equal(arena.sparks.length,MAX_IMPACT_PARTICLES);
  assert.ok(paint.draws<=166);
});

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
