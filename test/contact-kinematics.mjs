import test from 'node:test';
import assert from 'node:assert/strict';
import {fightFrame3D,settleMatchFrame,presentationFrame,openingCue} from '../dist/arena.js';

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

