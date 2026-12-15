import test from 'node:test';
import assert from 'node:assert/strict';
import {fightFrame, fightFrame3D, presentationFrame, effectHeight} from '../dist/arena.js';
import {renderHeight} from '../dist/fighter-proportions.js';
import {Combat} from '../dist/combat.js';

test('fight camera closes only nearby and is stable across side swaps and redraws',()=>{
  const a={x:537,y:0}, b={x:743,y:0};
  const close=fightFrame(a,b);
  assert.ok(close.scale>1.13 && close.scale<=1.14);
  assert.deepEqual(close,fightFrame(b,a));
  assert.equal(640*close.scale+close.x,640);
  assert.equal(fightFrame({x:230,y:0},{x:910,y:0}).scale,1);
});

test('corners, jump apex and floor stay framed for all four fighters',()=>{
  for(let id=0;id<4;id++){
    const battle=new Combat({p1:id,mode:'versus'});
    const [a,b]=battle.fighters;
    for(let t=0;t<54;t++){
      battle.step([{up:t===0},{}]);
      for(const [x1,x2] of [[86,188],[86,1194],[1092,1194],[535,745]]){
        const {scale,x,y}=fightFrame({...a,x:x1},{...b,x:x2});
        assert.ok(x1*scale+x>=76 && x2*scale+x<=1204);
        assert.ok(607*scale+y<=646.001);
        assert.ok((607-a.y-383)*scale+y>=104);
      }
    }
  }
});

test('render offsets increase hit height but never amplify launch altitude',()=>{
  assert.equal(effectHeight({type:'land',y:0},{y:0}),0);
  assert.equal(effectHeight({type:'hit',y:230},{y:70}),70+renderHeight(160));
  assert.equal(effectHeight({type:'super',y:234},{y:110}),110+renderHeight(124));
  const fired=effectHeight({type:'projectile',y:226},{y:100});
  assert.equal(fired,100+renderHeight(126));
  assert.equal(effectHeight({type:'hit',projectile:7,y:226},{y:0}),fired);
  assert.equal(effectHeight({type:'clash',y:226},{y:0}),fired);
});

test('3D zoom makes both fighters larger during normal play and keeps jump and edge margins',()=>{
  const close=[{x:540,y:0},{x:740,y:0}];
  const mid=[{x:430,y:0},{x:850,y:0}];
  assert.ok(fightFrame3D(...close).scale>=1.29);
  assert.ok(fightFrame3D(...mid).scale>=1.2);
  assert.deepEqual(fightFrame3D(...close),fightFrame3D(close[1],close[0]));
  for(const y of [0,65,180,235])for(const [left,right] of [[86,188],[86,1194],[1092,1194],[535,745]]){
    const f=fightFrame3D({x:left,y},{x:right,y});
    assert.ok(left*f.scale+f.x>=105.99 && right*f.scale+f.x<=1174.01);
    assert.ok((607-y-408)*f.scale+f.y>=115.99 && 607*f.scale+f.y<=648.01);
  }
});

test('intro and KO shots are safe, and never move the camera during normal play or reduced motion',()=>{
  const middle=[{x:390,y:0},{x:870,y:0}], corners=[{x:86,y:0},{x:1194,y:0}];
  const base=fightFrame3D(...middle);
  assert.equal(presentationFrame(base,middle,{mode:'versus',frame:200,finish:0}),base);
  assert.equal(presentationFrame(base,middle,{mode:'versus',frame:-80},true),base);
  assert.ok(presentationFrame(base,middle,{mode:'versus',frame:-80}).scale>base.scale);
  const f=presentationFrame(fightFrame3D(...corners),corners,{mode:'versus',frame:155,finish:26,winner:1});
  assert.ok(corners[0].x*f.scale+f.x>=105.99&&corners[1].x*f.scale+f.x<=1174.01);
});
