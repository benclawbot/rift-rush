import test from 'node:test';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {SignatureTimeline,isSignatureHit} from '../dist/signature-fx.js';

function fighter(id,key='super'){
  const battle=new Combat({p1:id,mode:'training'});
  const f=battle.fighters[0];f.meter=100;
  battle.step([{[key]:true},{}]);
  assert.ok(f.action);
  return f;
}
const cell={rect:{contact:[108,181]}};

test('the first real commitment creates one timeline cue, not one per RAF or paused tick',()=>{
  const f=fighter(1),a=f.action,timeline=new SignatureTimeline();
  const key=a.move.strikes[0].frame;
  a.frame=key-1;timeline.observe(0,f,cell,40,607);assert.equal(timeline.cues.length,0);
  a.frame=key;timeline.observe(0,f,cell,41,607);assert.equal(timeline.cues.length,1);
  const cue=timeline.cues[0],x=f.x+108;
  assert.deepEqual([cue.id,cue.x,cue.y,cue.groundY,cue.age,cue.name],[1,x,426,607,0,'neonCyclone']);
  for(let i=42;i<47;i++){timeline.advance();timeline.observe(0,f,cell,i,607);}
  assert.equal(timeline.cues.length,1);
  assert.equal(timeline.cues[0].age,5);
});
test('cancelled effects fade on the fixed clock and a later signature is scheduled independently',()=>{
  const f=fighter(3,'special'),timeline=new SignatureTimeline();
  f.action.frame=f.action.move.strikes[0].frame;
  timeline.observe(0,f,cell,55,607,{quality:'low'});
  const first=timeline.cues.at(-1),life=first.life;
  f.action=null;f.x+=66;
  timeline.observe(0,f,cell,56,607,{quality:'low'});
  assert.equal(timeline.cues[0],first);
  for(let i=1;i<life;i++)timeline.advance();
  assert.equal(timeline.cues.length,1);
  timeline.advance();assert.equal(timeline.cues.length,0);
  const fresh=fighter(3,'special');fresh.action.frame=fresh.action.move.strikes[0].frame;
  timeline.observe(0,fresh,cell,90,607);
  assert.equal(timeline.cues.length,1);
});
test('each fighter signature uses its real frame timings; Kai creates launch art once',()=>{
  for(let id=0;id<4;id++){
    const f=fighter(id),a=f.action,timeline=new SignatureTimeline();
    const beats=Number.isFinite(a.move.projectile)?[a.move.projectile]:a.move.strikes.map(v=>v.frame);
    const last=beats.at(-1);
    const seen=[];
    for(let n=0;n<=last;n++){
      timeline.advance();
      a.frame=n;timeline.observe(0,f,cell,1+n,607,{quality:'high'});
      if(timeline.cues.some(c=>c.age===0))seen.push(n);
    }
    assert.deepEqual(seen,beats,f.action.name);
  }
});
test('low and reduced effects are bounded; reduced only draws stationary solid symbols',()=>{
  const timeline=new SignatureTimeline();
  const a=fighter(1),b=fighter(2);
  for(let k=0;k<7;k++){
    for(const [slot,f] of [a,b].entries()){
      f.action={...f.action,frame:f.action.move.strikes[0].frame};
      timeline.observe(slot,f,cell,k+70,607,{quality:'low',reduced:true});
    }
  }
  assert.equal(timeline.cues.length,4);
  timeline.cues.forEach(c=>assert.equal(c.life,9));
  const calls=[];
  const c={globalAlpha:1,save(){},restore(){},beginPath(){},fill(){},lineTo(){},closePath(){},moveTo(x,y){calls.push([x,y])}};
  timeline.draw(c,{reduced:true});
  const before=calls.slice();
  timeline.advance();
  timeline.draw(c,{reduced:true});
  assert.deepEqual(calls.slice(4),before);
});

test('an actual Kai projectile hit burns at the distant contact, independently from launch; blocks do not',()=>{
  const timeline=new SignatureTimeline(),f=fighter(0,'special');
  f.action.frame=f.action.move.projectile;
  timeline.observe(0,f,cell,18,607);
  const launch=timeline.cues[0];
  assert.notEqual(launch.x,940);
  const shot={x:940,y:401,move:'riftBurst',contact:'hit',direction:1,variant:0,projectile:5};
  assert.equal(isSignatureHit(shot),true);
  assert.equal(timeline.land({...shot,contact:'block'},40,607),false);
  assert.equal(timeline.land(shot,42,607,{reduced:true}),false);
  assert.equal(timeline.land(shot,42,607),true);
  assert.equal(timeline.cues.length,2);
  assert.equal(timeline.cues[1].origin,'contact');
  assert.deepEqual([timeline.cues[1].x,timeline.cues[1].y],[940,401]);
});
