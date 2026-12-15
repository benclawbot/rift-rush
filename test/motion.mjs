import test from 'node:test';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {sampleMotion} from '../dist/motion.js';

const head=2, farFist=4, fist=6, backFoot=8, foot=10;

function start(id, buttons, air=false) {
  const battle=new Combat({p1:id,mode:'training'});
  if (air) battle.step([{up:true}]);
  battle.step([buttons]);
  assert.ok(battle.fighters[0].action);
  return battle;
}

test('all special and super poses peak on the actual combat frames and recoil between hits',()=>{
  for(let id=0;id<4;id++) for(const button of ['special','super']) {
    const b=start(id,{[button]:true});
    const fighter=b.fighters[0],move=fighter.action.move;
    const reaches=[];
    while(fighter.action) {
      const {j}=sampleMotion(fighter,b.frame/60);
      // Vesper kicks; the others strike with their arms or project energy.
      reaches[fighter.action.frame]=id===1 ? j[foot][0] : Math.max(j[fist][0],j[farFist][0]);
      b.step();
    }
    for(const [index,{frame}] of move.strikes.entries()){
      assert.ok(reaches[frame]>reaches[frame-1],id+' '+button+' strike '+index);
      if(index) {
        const last=move.strikes[index-1].frame;
        assert.ok(reaches[frame]-Math.min(...reaches.slice(last,frame))>18);
      }
    }
  }
});

test('air punch, kick and heavy have separate silhouettes; all combat poses are finite and pure',()=>{
  for(let id=0;id<4;id++){
    const snapshots=[];
    for(const air of [true,false]) for(const button of ['punch','kick','heavy','special','super','throw']){
      if (air && (button==='throw'||(id===2&&['special','super'].includes(button)))) continue;
      const b=start(id,{[button]:true},air);
      const f=b.fighters[0];
      while(f.action){
        const original=structuredClone(f);
        const motion=sampleMotion(f,b.frame/60);
        assert.deepEqual(f,original);
        assert.equal(motion.j.length,11);
        assert.ok(motion.j.flat().every(Number.isFinite));
        assert.ok(Number.isFinite(motion.footTilt) && Number.isFinite(motion.backTilt));
        if(air && f.action.frame===f.action.move.strikes[0].frame &&
          ['punch','kick','heavy'].includes(button)) snapshots.push(motion.j);
        b.step();
      }
    }
    assert.equal(snapshots.length,3);
    assert.ok(snapshots[0][fist][0]>100);
    assert.ok(snapshots[1][foot][0]>140);
    assert.ok(snapshots[2][farFist][0]>120);
    assert.ok(snapshots[2][fist][1]>snapshots[0][fist][1]);
  }
});

test('walk plants one foot; backwards dash is not a reversed forward lunge',()=>{
  for(let id=0;id<4;id++){
    for(let frame=0;frame<100;frame++) {
      const f={id,pose:'walk',poseFrames:frame,vx:6,facing:1};
      const {j}=sampleMotion(f,frame/60);
      assert.ok(j[backFoot][0]<j[foot][0]);
      assert.equal(Math.max(j[backFoot][1],j[foot][1]),-17);
    }
    const dash=back=>sampleMotion({id,pose:'dash',dash:{back},t:.44}).j;
    assert.ok(dash(false)[head][0] > 40 && dash(true)[head][0]<-36);
  }
});

test('knockdown recovers through a crouch, KO holds and winners celebrate differently',()=>{
  const headHeight=(t,hp)=>sampleMotion({id:2,pose:'down',t,hp,grounded:true,
    reaction:{pose:'down',duration:28,remaining:28*(1-t)}}).j[head][1];
  assert.ok(headHeight(.5,10)>-65);
  assert.ok(headHeight(.84,10)<-140);
  assert.ok(headHeight(.98,10)<-235);
  assert.ok(headHeight(1,0)>-65);
  const wins=[0,1,2,3].map(id=>sampleMotion({id,pose:'win',t:1}).j[fist][0]);
  assert.equal(new Set(wins).size,4);
});
