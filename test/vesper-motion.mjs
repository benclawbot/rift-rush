import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sampleVesper} from '../dist/vesper-motion.js';

const from=file=>import(pathToFileURL(resolve('dist',file)));
const {Combat}=await from('combat.js'), {sampleMotion}=await from('motion.js');
const {retargetArtPose}=await from('fighter-proportions.js');

test('original guard remains seeded and stable for both facings',()=>{
  const f={id:1,pose:'idle',grounded:true,facing:1};
  for(const t of [0,.2,3,5]) {
    const a=sampleVesper(f,null,t), b=sampleVesper({...f,facing:-1},null,t);
    assert.deepEqual(a,b);
    assert.equal(a.j[8][1],17);assert.equal(a.j[10][1],17);
    assert.ok(a.nearFoot.yaw<-.2 && a.farFoot.yaw>.3);
    assert.equal(a.ponytail.length,3);
    assert.notDeepEqual(a.ponytail[0],a.ponytail[2]);
  }
});

test('an actual mashup of Vesper attacks retains every authored contact',()=>{
  let total=0;
  for(const input of [{punch:true},{heavy:true},{kick:true},{down:true,kick:true},
    {down:true,heavy:true},{special:true},{super:true},{throw:true}]){
    for(const air of [false,true]){
      const b=new Combat({p1:1,p2:2,mode:'training',seed:13});
      if(air)b.step([{up:true}]);
      b.step([input]);
      const f=b.fighters[0], action=f.action;
      if(!action)continue;
      for(let k=0;k<action.move.duration;k++){
        action.frame=k;
        f.t=k/action.move.duration;
        const m=sampleMotion(f,k/60), before=structuredClone(f);
        const q=sampleVesper(f,m,k/60);
        assert.deepEqual(f,before);
        assert.ok(q.j.flat().every(Number.isFinite));
        if(action.move.strikes.some(hit=>k>=hit.frame&&k<hit.frame+(hit.active??1))){
          const authored=retargetArtPose(m.j);
          for(const i of [4,6,8,10])assert.deepEqual(q.j[i].slice(0,2),[authored[i][0],-authored[i][1]]);
          total++;
        }
      }
    }
  }
  assert.ok(total>=30);
});

test('each planted foot remains anchored while stepping forward and back',()=>{
  for(const sign of [-1,1]) {
    const f={id:1,pose:'walk',grounded:true,facing:1,vx:6*sign,poseFrames:0,x:400};
    const track={};
    let prev;let exact=0;
    for(let i=0;i<75;i++){
      f.poseFrames=i;f.x+=f.vx;
      const q=sampleVesper(f,sampleMotion(f,i/60),i/60,track);
      const p=[q.nearFoot,q.farFoot],a=[q.j[10],q.j[8]];
      assert.equal(Math.max(...p.map(n=>n.plant)),1);
      const out=a.map((n,k)=>({x:f.x+n[0],z:n[2],plant:p[k].plant}));
      if(prev) for(let k=0;k<2;k++) if(out[k].plant===1&&prev[k].plant===1) {
        assert.ok(Math.abs(out[k].x-prev[k].x)<.001);
        assert.equal(out[k].z,prev[k].z);
        exact++;
      }
      prev=out;
    }
    assert.ok(exact>54);
  }
});

test('high and low reactions separate at the gaze while keeping both heels grounded',()=>{
  const f={id:1,pose:'hurt',grounded:true,t:.12,reaction:{pose:'hurt',remaining:22,duration:24}};
  const o=(y)=>sampleVesper(f,sampleMotion(f,.2),.2,undefined,{contact:{type:'hit',y,damage:9}});
  const h=o(245),l=o(70);
  assert.ok(h.j[2][1]>l.j[2][1]+14);
  assert.ok(l.j[2][0]>h.j[2][0]+15);
  assert.deepEqual(h.j[8],l.j[8]);assert.deepEqual(h.j[10],l.j[10]);
});
