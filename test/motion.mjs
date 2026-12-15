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

test('standing idle shifts weight and guard without sliding either planted foot', () => {
  const span = values => Math.max(...values)-Math.min(...values);
  for(let id=0;id<4;id++) {
    const f={id,pose:'idle',grounded:true,poseFrames:18};
    const frames=Array.from({length:120},(_,frame)=>sampleMotion(f,frame/60));
    for(const {j,footTilt,backTilt} of frames) {
      assert.deepEqual(j[foot],frames[0].j[foot]);
      assert.deepEqual(j[backFoot],frames[0].j[backFoot]);
      assert.equal(footTilt,0);
      assert.equal(backTilt,0);
    }
    const points=frames.map(frame=>frame.j);
    assert.ok(span(points.map(j=>j[0][0]))>18,'hips visibly shift');
    assert.ok(span(points.map(j=>j[1][1]))>19,'shoulder line rises and settles');
    assert.ok(span(points.map(j=>j[fist][1]-j[1][1]))>14,'guard moves relative to chest');
    assert.ok(span(points.map(j=>j[9][1]))>8,'knees absorb the weight shift');
  }
});

test('each fighter has a distinct, continuous idle loop and begins punches from that stance', () => {
  const periods=[1.13,.83,1.49,1.31];
  const offsets=[.07,.26,.18,.43];
  periods.forEach((period,id)=>{
    const sample=time=>sampleMotion({id,pose:'idle',poseFrames:18},time).j.flat();
    const time=.26;
    const baseline=sample(time);
    assert.ok(sample(time+period).every((coord,i)=>Math.abs(coord-baseline[i])<1e-9));
    for(const other of periods.filter(p=>p!==period)) {
      assert.ok(sample(time+other).some((coord,i)=>Math.abs(coord-baseline[i])>3));
    }
    const seam=period*(1-offsets[id]), step=.00001;
    const left=sample(seam-step), at=sample(seam), right=sample(seam+step);
    assert.ok(at.every((coord,i)=>Math.abs((right[i]-coord)-(coord-left[i]))<.00002));

    const battle=start(id,{punch:true});
    const attacker=battle.fighters[0];
    assert.equal(attacker.action.frame,0);
    assert.ok(sampleMotion(attacker,time).j.flat().every((coord,i)=>Math.abs(coord-baseline[i])<1e-9));
  });
});

test('held guards and crouches do not lift either foot; a walk plants one over world travel',()=>{
  for(let id=0;id<4;id++){
    for(const pose of ['guard','lowguard','crouch'])
      for(let frame=0;frame<=120;frame++) {
        const {j}=sampleMotion({id,pose,grounded:true,poseFrames:frame},frame/60);
        assert.deepEqual([j[backFoot][1],j[foot][1]],[-17,-17]);
      }
    for(const vx of [-6,6]) {
      let prior;
      for(let frame=0;frame<=120;frame++) {
        const {j}=sampleMotion({id,pose:'walk',grounded:true,facing:1,vx,poseFrames:frame},frame/60);
        const steps=[j[backFoot],j[foot]];
        if(prior && frame>4) for(const [i,p] of steps.entries()) {
          if(p[1]===-17 && prior[i][1]===-17)
            assert.ok(Math.abs(p[0]+vx-prior[i][0])<.001);
        }
        prior=steps;
      }
    }
  }
});
