import test from 'node:test';
import assert from 'node:assert/strict';
import {steppedPivot,plantDuringPivot,reconcileContact,sidestepDepth} from '../dist/contact-kinematics.js';
import {fightFrame3D,settleMatchFrame,presentationFrame,openingCue} from '../dist/arena.js';

const fresh=()=>({j:[[0,170,0],[5,245,0],[0,282,0],[78,230,-15],[120,240,-15],[48,222,19],[141,254,17],[20,90,0],[39,17,-18],[67,109,0],[132,225,15]],nearFoot:{plant:1},farFoot:{plant:1}});
test('crossing turns rotate continuously, and reduced motion can snap orientation only',()=>{
  const f={x:622,y:104,facing:1,grounded:false};
  const s={};assert.equal(steppedPivot(s,f,9),0);
  f.facing=-1;let past=0;
  for(let i=10;i<=19;i++){
    const a=steppedPivot(s,f,i);
    if(i===10)assert.ok(a<0&&a>-.4);
    assert.ok(Math.abs(a-past)<.65);
    past=a;
  }
  assert.equal(past,-Math.PI);
  assert.equal(steppedPivot(s,f,19),past);
  f.facing=1;assert.equal(steppedPivot(s,f,20,true),0);
});

test('a grounded turn props on its prior sole without changing combat state',()=>{
  const f={x:400,y:0,facing:1,grounded:true};
  const s={};const a=fresh();a.j[10][0]=26;a.j[10][1]=17;
  steppedPivot(s,f,1);plantDuringPivot(s,f,a,0);
  f.facing=-1;const save=structuredClone(f);
  const yaw=steppedPivot(s,f,2);
  const b=fresh();b.j[10][0]=26;b.j[10][1]=17;
  plantDuringPivot(s,f,b,yaw);
  const [x,y,z]=b.j[10];
  assert.ok(Math.abs(x*Math.cos(yaw)+z*Math.sin(yaw)-26)<1.01);
  assert.equal(y,17);assert.deepEqual(f,save);
});

test('block places the defending wrist near the strike, projectile keeps original trajectory',()=>{
  const fighters=[{x:440,y:0,facing:1},{x:566,y:0,facing:-1}];
  const one=fresh(),two=fresh();two.j[6][1]=291;
  const before=structuredClone(fighters);
  const anchor=reconcileContact(fighters,[one,two],[0,-Math.PI],{kind:'block',age:0,move:'kick',owner:0,target:1});
  assert.ok(anchor&&anchor.strike==='kick');
  assert.ok(two.j[6][1]<255&&anchor.height>180&&anchor.height<240);
  assert.deepEqual(fighters,before);
  assert.equal(reconcileContact(fighters,[one,two],[0,-Math.PI],{kind:'hit',projectile:true,age:0,owner:0,target:1}),null);
});

test('throw grip and bracing stay through early lift, then release in both facings',()=>{
  for(const d of [-1,1]){
    const fighters=[{x:640-56*d,y:0,facing:d},{x:640+56*d,y:30,facing:-d}];
    const turns=d>0?[0,-Math.PI]:[-Math.PI,0];
    const opaque={kind:'throw',age:11,owner:0,target:1},a=fresh(),b=fresh();
    const before=structuredClone(fighters),w=a.j[6].slice();
    const anchor=reconcileContact(fighters,[a,b],turns,opaque);
    assert.ok(anchor&&anchor.strike==='throw');assert.notDeepEqual(w,a.j[6]);assert.deepEqual(fighters,before);
    assert.equal(reconcileContact(fighters,[a,b],turns,{...opaque,age:21}),null);
  }
});

test('camera budgets raised glove headroom, damps land push and reframes KO at equal zoom',()=>{
  const f=[{x:526,y:0},{x:674,y:0}];
  const base=fightFrame3D(...f),reach=fightFrame3D({...f[0],pose:'uppercut'},f[1]);
  assert.ok(reach.scale<base.scale);
  assert.ok((607-452)*reach.scale+reach.y>=115.99);
  const prior={...reach,tick:10};
  const settle=settleMatchFrame(prior,base,11,f,false);
  assert.ok(settle.scale<base.scale&&settle.scale>reach.scale);
  assert.equal(settleMatchFrame(settle,base,11,f,false),settle);
  const ko=presentationFrame(base,f,{mode:'versus',frame:80,finish:20,winner:0});
  assert.notEqual(ko.x,base.x);
});

test('only a compact cue is eligible once live combat starts; training has none',()=>{
  assert.equal(openingCue('versus',-8).kind,'round');
  assert.deepEqual(openingCue('versus',0),{kind:'fight',alpha:1});
  assert.equal(openingCue('versus',12),null);
  assert.equal(openingCue('training',0),null);
});

test('Rei crosses behind the opponent in presentation only, returning to plane ahead of contact',()=>{
  const rei={id:3,x:610,action:{name:'mirageStep',frame:8,move:{strikes:[{frame:15}]}}};
  const opponent={x:612};
  assert.ok(sidestepDepth(rei,opponent)<-80);
  assert.equal(sidestepDepth(rei,opponent,true),0);
  rei.action.frame=14;assert.ok(Math.abs(sidestepDepth(rei,opponent))<.001);
  assert.equal(rei.x,610);
});

test('Vesper boot stays paired with the guard at the outer visual correction limit',()=>{
  const fighters=[{x:440,y:0,facing:1},{x:566,y:0,facing:-1}];
  const before=structuredClone(fighters);
  const attacker=fresh(),guard=fresh();attacker.artDirectedKick=true;
  attacker.j[10][0]=181;
  const oldGuard=guard.j[6].slice();
  const contact=reconcileContact(fighters,[attacker,guard],[0,-Math.PI],{kind:'block',age:0,move:'kick',owner:0,target:1});
  assert.ok(contact?.strike==='kick'&&contact.z>35);
  assert.notDeepEqual(oldGuard,guard.j[6]);
  assert.deepEqual(fighters,before);
});
