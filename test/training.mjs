import test from 'node:test';
import assert from 'node:assert/strict';
import {TrainingLab,TrainingCombat,moveTiming} from '../dist/training.js';

test('cannot replay an empty clip; countdown discards input and capture is bounded',()=>{
  const lab=new TrainingLab({limit:3,preRoll:2});
  assert.equal(lab.play(),false);
  lab.record();
  for(let i=0;i<2;i++)assert.deepEqual(lab.inputs({punch:true},1),{player:{},dummy:{}});
  assert.equal(lab.clip.length,0);
  assert.deepEqual(lab.inputs({left:true,pause:true,passcode:true},-1),{player:{},dummy:{left:true}});
  assert.deepEqual(lab.inputs({down:true,guard:true},-1),{player:{},dummy:{down:true,guard:true}});
  assert.deepEqual(lab.inputs({punch:true},-1),{player:{},dummy:{punch:true}});
  assert.equal(lab.mode,'idle');
  assert.equal(lab.clip.length,3);
  assert.equal(lab.play(),true);
  const human={up:true};
  // After swapping sides, that captured left input becomes a right input.
  assert.deepEqual(lab.inputs(human,1),{player:human,dummy:{right:true}});
  assert.deepEqual(lab.inputs(human,1),{player:human,dummy:{down:true,guard:true}});
  assert.deepEqual(lab.inputs(human,-1),{player:human,dummy:{punch:true}});
  assert.deepEqual(lab.inputs(human,-1),{player:human,dummy:{}});
  assert.deepEqual(lab.inputs(human,-1),{player:human,dummy:{left:true}});
  lab.stop();
  assert.deepEqual(lab.inputs(human,1),{player:human});
  assert.equal(lab.clip.length,3);
});

test('practice recording redirects player controls to dummy; replay and clear stay scoped',()=>{
  const lab=new TrainingLab({preRoll:0});
  const battle=new TrainingCombat({mode:'training',seed:1});
  const [p1,p2]=battle.fighters;
  const initial=[p1.x,p2.x];
  lab.record();
  for(let i=0;i<10;i++)battle.stepPractice(lab,{left:true});
  assert.equal(p1.x,initial[0]);
  assert.ok(p2.x<initial[1]-20);
  battle.stepPractice(lab,{punch:true});
  assert.equal(p2.action?.name,'punch');
  assert.equal(lab.snapshot(battle).timing.phase,'Startup');
  lab.stop();
  assert.ok(lab.play());
  const prev=p1.x;
  battle.stepPractice(lab,{right:true});
  assert.ok(p1.x>prev);
  assert.equal(battle.replayInput,undefined);
  lab.clear();
  battle.dummy='guard';
  for(let i=0;i<30;i++)battle.stepPractice(lab,{});
  assert.equal(p2.pose,'guard');
  assert.equal(lab.clip.length,0);
});

test('input history coalesces held controls and keeps the latest six combinations',()=>{
  const lab=new TrainingLab();
  for(let i=0;i<20;i++)lab.inputs({left:true,punch:true},1);
  assert.deepEqual(lab.snapshot(null).history,[{keys:['←','P'],frames:20}]);
  lab.inputs({},1);
  assert.deepEqual(lab.snapshot(null).history[0],{keys:[],frames:1});
  for(const key of ['up','right','left','kick','heavy','special','throw','super'])lab.inputs({[key]:true},1);
  assert.equal(lab.snapshot(null).history.length,6);
  assert.deepEqual(lab.snapshot(null).history[0].keys,['SA']);
  lab.hud=false;
  assert.deepEqual(lab.snapshot(null).history,[]);
  assert.equal(lab.snapshot(null).timing,null);
});

test('frame display reports actual startup, authored hit ticks, multi-hit gaps and freezes',()=>{
  const combat={fighters:[{action:{name:'phantomRush',frame:0,move:{duration:48,strikes:[{frame:17},{frame:23},{frame:30}]}}}],hitstop:0};
  const action=combat.fighters[0].action;
  for(const [frame,phase] of [[0,'Startup'],[16,'Startup'],[17,'Active'],[18,'Between hits'],[23,'Active'],[30,'Active'],[31,'Recovery']]){
    action.frame=frame;
    const info=moveTiming(combat);
    assert.equal(info.name,'Phantom Rush');
    assert.equal(info.phase,phase);
    assert.equal(info.frame,frame);
    assert.deepEqual(info.activeFrames,[17,23,30]);
  }
  combat.hitstop=6;
  assert.equal(moveTiming(combat).phase,'Hit stop');
  combat.fighters[0].action=null;
  assert.equal(moveTiming(combat).phase,'Ready');
});
