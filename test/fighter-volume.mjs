import test from 'node:test';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {sampleMotion} from '../dist/motion.js';
import {retargetArtPose} from '../dist/fighter-proportions.js';
import {projectVolume,drawTurned} from '../dist/fighter-volume.js';

const dims=[{shoulder:40,waist:30},{shoulder:33,waist:27},{shoulder:44,waist:37},{shoulder:35,waist:28}];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const span=a=>Math.max(...a)-Math.min(...a);
function sample(f,time) {
  const motion=sampleMotion(f,time);
  const input=retargetArtPose(motion.j);
  const before=input.map(p=>p.slice());
  const v=projectVolume(f,input,dims[f.id],time,motion.t);
  assert.deepEqual(input,before);
  for(const i of [4,6,8,10])assert.deepEqual(v.j[i],input[i]);
  assert.ok(distance(v.j[0],input[0])<=9.001);
  assert.ok(distance(v.j[1],input[1])<=6);
  assert.ok(distance(v.j[2],input[2])<7);
  assert.ok(v.j.flat().every(Number.isFinite));
  for(const a of [v.nearShoulder,v.farShoulder,v.nearHip,v.farHip])assert.ok(a.every(Number.isFinite));
  for(const part of [v.head,v.torso,v.nearArm,v.farArm,v.nearLeg,v.farLeg]) {
    assert.ok(part.width>.7 && part.width<1.16);
    assert.ok(Math.abs(part.shear)<.06);
    assert.ok(Math.abs(part.depth)<=1);
  }
  assert.ok(v.nearArm.width>v.farArm.width && v.nearLeg.width>v.farLeg.width);
  return v;
}

test('all guards roll through depth, without idle drift, foot slide or mirrored pose changes',()=>{
  for(let id=0;id<4;id++) {
    const f={id,pose:'idle',poseFrames:24};
    const frames=Array.from({length:120},(_,n)=>sample(f,n/60));
    assert.ok(span(frames.map(v=>distance(v.nearShoulder,v.farShoulder)))>12);
    assert.ok(span(frames.map(v=>v.torso.width))>.08);
    assert.ok(span(frames.map(v=>v.nearLeg.depth))>.06);
    for(const [n,v] of frames.entries()) {
      assert.deepEqual(v.j[8],frames[0].j[8]);
      assert.deepEqual(v.j[10],frames[0].j[10]);
      if(n)assert.ok(distance(v.nearShoulder,frames[n-1].nearShoulder)<6);
    }
    assert.deepEqual(frames[0],sample({...f,facing:-1},0));
  }
});

test('torque follows authored strike, chained re-chamber and recovery without moving contacts',()=>{
  for(let id=0;id<4;id++)for(const button of ['punch','kick','heavy','throw','special','super']) {
    const b=new Combat({p1:id,mode:'training'});
    b.step([{[button]:true}]);
    const f=b.fighters[0], move=f.action.move;
    const turns=[];
    let resting,lastFrame;
    while(f.action) {
      const {frame}=f.action;
      const v=sample(f,b.frame/60);
      turns[frame]=v.torso.turn;
      resting=v;
      lastFrame=b.frame;

      if(button==='kick' && frame===move.strikes[0].frame){
        assert.ok(distance(v.nearShoulder,v.j[5])>27);
        assert.ok(distance(v.j[5],v.j[6])>26);
      }
      b.step();
    }
    const leg=button==='kick' || (id===1 && ['special','super'].includes(button));
    const expected=leg?-1:1;
    assert.ok(turns[Math.floor(move.strikes[0].frame*.45)]*expected<-.25);
    for(const [i,{frame}] of move.strikes.entries()){
      assert.ok(turns[frame]*expected>.5);
      if(i)assert.ok(turns[Math.round((frame+move.strikes[i-1].frame)/2)]*expected<.15);
    }
    const idle=sample({id,pose:'idle',poseFrames:0,grounded:true},lastFrame/60);
    assert.ok(Math.abs(turns.at(-1)-idle.torso.turn)<.01);
    assert.ok(distance(resting.j[0],idle.j[0])<.02);

  }
});

test('all non-strike poses project safely, including grounded falls and airborne folds',()=>{
  for(let id=0;id<4;id++)for(const pose of ['walk','jump','dash','hurt','down','guard','lowguard','crouch','win','airkick']){
    for(let n=0;n<=20;n++)sample({id,pose,t:n/20,grounded:pose!=='jump',vx:7,poseFrames:n},n/60);
  }
});

test('curved chest texture slides inside fixed edges with no gaps, repeats or atlas bleed',()=>{
  for(const turn of [-1,-.5,0,.5,1]){
    const calls=[],g={drawImage:(_, ...r)=>calls.push(r)};
    drawTurned(g,{},[20,65,180,220],-75,-40,150,175,turn);
    assert.equal(calls.length,6);
    assert.equal(calls[0][4],-75);
    assert.equal(calls.at(-1)[4]+calls.at(-1)[6],75);
    assert.equal(Math.sign(calls[3][4]),Math.sign(turn));
    for(const [i,[x,y,w,h,dx,dy,dw,dh]] of calls.entries()){
      assert.ok(x>=20 && x+w<=200 && w>0 && dw>0);
      assert.deepEqual([y,h,dy,dh],[65,220,-40,175]);
      if(i) {
        const prev=calls[i-1];
        assert.ok(dx>prev[4] && prev[4]+prev[6]>=dx && prev[4]+prev[6]-dx<1);
      }
    }
  }
});

test('weight shifts above planted support without telescoping idle arms or feet',()=>{
  for(let id=0;id<4;id++){
    let maxArm=0;
    for(let frame=0;frame<=120;frame++){
      const f={id,pose:'idle',grounded:true,poseFrames:frame};
      const v=sample(f,frame/60),{j}=v;
      const lo=Math.min(j[8][0],j[10][0])-14;
      const hi=Math.max(j[8][0],j[10][0])+30;
      const weight=.63*j[0][0]+.37*j[1][0];
      assert.ok(weight>=lo && weight<=hi);
      maxArm=Math.max(maxArm,distance(v.nearShoulder,j[5]),distance(j[5],j[6]),
        distance(v.farShoulder,j[3]),distance(j[3],j[4]));
    }
    assert.ok(maxArm < 95,'even Onyx does not stretch his arms to torso length');
  }
});

test('an uppercut returns through a bent elbow instead of collapsing the arm',()=>{
  for(let id=0;id<4;id++) {
    const b=new Combat({p1:id,mode:'training'});
    b.step([{down:true,heavy:true}]);
    const f=b.fighters[0], {move}=f.action;
    for(let frame=move.strikes[0].frame+5; frame<move.duration-2; frame++){
      f.action.frame=frame;
      f.t=frame/move.duration;
      const v=sample(f,frame/60);
      assert.ok(distance(v.nearShoulder,v.j[5])>16);
      assert.ok(distance(v.j[5],v.j[6])>20);
    }
  }
});
