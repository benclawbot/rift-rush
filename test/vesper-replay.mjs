import test from 'node:test';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {lastReplayTick,replayStartX,replayControls} from '../dist/vesper-replay.js';
test('impact demo really blocks, lands a normal hit, counters and throws in Combat',()=>{
  let tick=0;
  const events=[];
  const b=new Combat({p1:1,p2:2,mode:'versus',seed:8,onEvent:e=>{
    if(['hit','block','throw','land'].includes(e.type))events.push([tick,e.type,e.move??null,e.damage??null,!!e.counter]);
  }});
  [b.fighters[0].x,b.fighters[1].x]=replayStartX;
  for(;tick<=lastReplayTick;tick++)b.step(replayControls(tick));
  assert.deepEqual(events,[
    [61,'block','kick',0,false],
    [98,'hit','punch',5,false],
    [147,'hit','heavy',12,true],
    [226,'throw','throw',15,false],
    [257,'land',null,null,false],
  ]);
});
