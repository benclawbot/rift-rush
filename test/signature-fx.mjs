import test from 'node:test';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {signatureEnvelope} from '../dist/signature-fx.js';

test('every signature effect keys off the existing strike frames and expires',()=>{
  for(let id=0;id<4;id++)for(const key of ['special','super']){
    const b=new Combat({p1:id,mode:'training'});
    b.step([{[key]:true}]);
    const a=b.fighters[0].action;
    assert.ok(a);
    const first=a.move.strikes[0].frame;
    const last=a.move.strikes.at(-1).frame;
    assert.equal(signatureEnvelope({...a,frame:first-1}).pulse,0);
    assert.ok(signatureEnvelope({...a,frame:first-1}).charge>.8);
    for(const {frame} of a.move.strikes)assert.equal(signatureEnvelope({...a,frame}).pulse,1);
    assert.deepEqual(signatureEnvelope({...a,frame:last+11}),{charge:0,pulse:0});
  }
});
