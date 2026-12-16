import test from 'node:test';
import assert from 'node:assert/strict';
import {hudModel,practiceModel,rendererLabel,spotlight} from '../dist/game-ui.js';

test('mobile match status clamps independent life and Super, and preserves round and timer',()=>{
  const state={time:9,fighters:[{id:0,hp:-1,meter:120},{id:3,hp:100,meter:67.9}]};
  const snapshot=hudModel(state,{round:3});
  assert.deepEqual(snapshot,{timer:'09',round:'Round 3',danger:true,sides:[
    {name:'Kai',hp:0,superMeter:100,hpText:'0%',meterText:'Super ready'},
    {name:'Rei',hp:100,superMeter:67.9,hpText:'100%',meterText:'Super 68%'},
  ]});
  assert.equal(hudModel(state,{training:true}).timer,'∞');
  assert.equal(hudModel(state,{training:true}).danger,false);
});

test('training readout uses device names and can hide timing independently of recording',()=>{
  const s={mode:'recording',countdown:31,clipFrames:12,timing:{name:'riftBurst',phase:'Startup',frame:8,duration:25},
    history:[{keys:['→','P'],frames:3}]};
  assert.deepEqual(practiceModel(s,{best:3,label:i=>'Key'+i}),{
    status:'Record in 1',timing:'rift Burst · Startup 8/25',history:['Key1 + Key4 · 3f'],summary:'Dummy: stand · Best: 3',enabled:true,
  });
  assert.equal(practiceModel({...s,hud:false}).timing,'');
  assert.equal(practiceModel({...s,hud:false}).enabled,true);
  assert.equal(practiceModel({hud:false,mode:'idle'}).enabled,false);
});

test('renderer status distinguishes active, ready, explicit 2D and lost context',()=>{
  assert.deepEqual(rendererLabel('webgl3d','','medium'),{name:'WebGL 3D',detail:'Medium profile',tone:'live'});
  assert.equal(rendererLabel('ready-3d','','high').name,'WebGL 3D ready');
  assert.equal(rendererLabel('canvas-fallback','selected').detail,'Requested 2D mode.');
  assert.match(rendererLabel('canvas-fallback','context-lost').detail,/interrupted/);
  assert.match(spotlight('stage'),/Stage artwork/);
  const portrait=spotlight('fighter');
  assert.match(portrait,/data-illustrated-portrait/);
  assert.match(portrait,/<image href="assets\/portraits\.webp"/);
  assert.match(portrait,/Portrait/);
  assert.doesNotMatch(portrait,/<canvas|Roster art/);
});
