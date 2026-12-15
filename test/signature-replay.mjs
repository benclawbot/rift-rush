import test from 'node:test';
import assert from 'node:assert/strict';
import {signatureReels,makeSignatureReel,replayInput,reelFinalFrame} from '../dist/signature-replay.js';

test('gallery plays every authentic super through Combat, including all multihits',()=>{
  const expected=[[58],[52,62,72,83],[57],[53,65,78]];
  for(const [index,reel] of signatureReels.entries()){
    let frame=0;const hits=[];
    const battle=makeSignatureReel(index,event=>{
      if(event.type==='hit'){assert.equal(event.move,reel.key);hits.push(frame);}
    });
    for(;frame<=reelFinalFrame;frame++)battle.step(replayInput(frame));
    assert.deepEqual(hits,expected[index],reel.move);
  }
});
