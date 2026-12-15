import test from 'node:test';
import assert from 'node:assert/strict';
import {fightFrame} from '../dist/arena.js';
import {depthForFrame, drawDepthPlates} from '../dist/stage-depth.js';

test('floor, parapet, skyline move at different speeds and keep horizontal overscan during shake',()=>{
  let left,right;
  for(const center of [137,640,1143]){
    const frame=fightFrame({x:center-51,y:0},{x:center+51,y:0});
    const lens=depthForFrame(center,frame);
    if(center===137)left=lens;
    if(center===1143)right=lens;
    for(const plane of lens) {
      assert.ok(plane.x+18<=0);
      assert.ok(plane.x+1456-18>=1280);
    }
  }
  const travel=left.map(({x},i)=>x-right[i].x);
  assert.ok(travel[0]>0 && travel[0]<travel[1] && travel[1]<travel[2]);
});

test('fast aerial pullback follows the floor while reduced motion locks the plates',()=>{
  const flat=fightFrame({x:515,y:0},{x:765,y:0});
  const apex=fightFrame({x:515,y:0},{x:765,y:210});
  const from=depthForFrame(640,flat);
  const to=depthForFrame(640,apex);
  const rise=to.map(({y},i)=>y-from[i].y);
  assert.ok(rise[0]>0 && rise[0]<rise[1] && rise[1]<rise[2]);
  assert.deepEqual(depthForFrame(1080,apex,true),depthForFrame(137,flat,true));
});

test('depth planes paint far-to-near and retain a full backdrop before cuts',()=>{
  const calls=[];
  const c={drawImage(...args){calls.push(args)}};
  const frame=fightFrame({x:515,y:0},{x:765,y:0});
  const lens=depthForFrame(640,frame);
  drawDepthPlates(c,'background',null,lens);
  assert.equal(calls.length,1);
  calls.length=0;
  drawDepthPlates(c,'background',[{canvas:'middle',top:.55},{canvas:'deck',top:.71}],lens);
  assert.deepEqual(calls.map(row=>row[0]),['background','middle','deck']);
  calls.forEach(([,x,y,w,h],i)=>{
    assert.equal(x,lens[i].x);
    assert.equal(w,1456);
    assert.ok(y+h>720);
  });
});
