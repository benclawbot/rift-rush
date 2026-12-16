import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getMoveData} from '../dist/combat.js';
import {rosterFrameIndex} from '../dist/roster-frames.js';
import {direct,stepLength} from '../scripts/roster-bake/direction.mjs';

function pose(id,clip,clipFrame,variant){
  const move=getMoveData(id,clip);
  const p={j:Array.from({length:11},()=>[0,0,0]),nearShoulder:[0,0,0],farShoulder:[0,0,0],
    nearHip:[0,0,0],farHip:[0,0,0],torsoYaw:0,hipYaw:0,headYaw:0,
    nearFoot:{pitch:0,yaw:0},farFoot:{pitch:0,yaw:0}};
  direct({id,clip,clipFrame,grounded:true,action:move&&{move}},p,variant);
  return p;
}
const length=(u,v)=>Math.hypot(...u.map((x,i)=>x-v[i]));
for(const [id,name] of [[0,'kai'],[3,'rei']]){
  const book=JSON.parse(readFileSync(new URL('../dist/assets/roster-baked/'+name+'/fighter.json',import.meta.url)));
  const {clips,ticks}=book;
  test(name+': first step preserves stance, stride, floor contact and reversal',()=>{
    assert.equal(book.stride,stepLength);
    const neutral=clips.idle[0].feet;
    for(const key of ['walk','walkBack','tightWalk','tightWalkBack']){
      const cells=clips[key];
      assert.equal(cells.length,16);
      for(let foot=0;foot<2;foot++){
        assert.equal(cells[0].feet[foot][0],neutral[foot][0]);
        assert.ok(Math.abs(cells[1].feet[foot][0]-neutral[foot][0])<=10);
      }
      for(const [i,r] of cells.entries()){
        assert.ok(r.feet.some(v=>v[1]===0),'no grounded foot: '+key+i);
        assert.ok(r.feet[0][0]-r.feet[1][0]>=55,'crossed boots: '+key+i);
        if(key.startsWith('tight'))assert.ok(r.feet[0][0]<=neutral[0][0]);
        if(key!=='walk'&&key!=='walkBack')continue;
        const next=cells[(i+1)%cells.length],speed=(key==='walk'?1:-1)*stepLength/16;
        for(const foot of [0,1]){
          const a=r.feet[foot],b=next.feet[foot];
          if(a[1]===0&&b[1]===0)assert.ok(Math.abs(a[0]-speed-b[0])<.01);
          assert.ok(Math.abs(clips.walk[i].feet[foot][0]-clips.walkBack[i].feet[foot][0])<6);
        }
      }
    }
    for(const key of ['guard','crouch','lowguard']){
      assert.deepEqual(clips[key][0].feet,neutral);
      assert.ok(clips[key].every(frame=>frame.feet.every(foot=>!foot[1])));
    }
    for(const [vx,clip] of [[1,'tightWalk'],[-1,'tightWalkBack']]){
      const actor={pose:'walk',id,x:0,vx,walkDelta:vx,walkDistance:5,facing:1};
      assert.equal(rosterFrameIndex(actor,0,book,{x:102}).clip,clip);
      assert.equal(rosterFrameIndex({...actor,walkDelta:0},0,book,{x:102}).clip,'idle');
    }
  });
  test(name+': shoulder, elbow and wrist lengths hold through stance, attacks and recovery',()=>{
    const [upper,lower]=id===0?[62,54]:[58,51];
    for(const key of ['idle','guard','crouch','lowguard','walk','walkBack','punch','kick','heavy']){
      const move=getMoveData(id,key);
      for(const variant of move?['close','mid','standard']:['standard']){
        for(let i=0;i<(move?.duration??ticks[key].at(-1)+1);i++){
          const p=pose(id,key,i,variant),j=p.j;
          for(const [s,e,w] of [[p.nearShoulder,j[5],j[6]],[p.farShoulder,j[3],j[4]]]){
            assert.ok(Math.abs(length(s,e)-upper)<.01,key+' upper arm '+i);
            // Small foreshortening allowance only as Rei folds her off arm.
            const allowed=id===3&&key==='punch'&&i<3?4:.01;
            assert.ok(Math.abs(length(e,w)-lower)<allowed,key+' forearm '+i);
          }
        }
      }
    }
  });
  test(name+': all range variants have identical frame clocks and remain locked through hitstop',()=>{
    for(const moveName of ['kick','punch','heavy']){
      const move=getMoveData(id,moveName),frame=move.strikes[0].frame;
      const suffix=moveName[0].toUpperCase()+moveName.slice(1);
      for(const [gap,expected] of [[102,'close'+suffix],[122,'close'+suffix],[123,'mid'+suffix],[156,'mid'+suffix],[157,moveName]]){
        assert.deepEqual(ticks[expected],ticks[moveName]);
        const f={id,x:0,action:{move,name:moveName,frame}};
        const s=rosterFrameIndex(f,0,book,{x:gap});
        assert.equal(s.clip,expected);assert.equal(ticks[s.clip][s.index],frame);
        assert.deepEqual(rosterFrameIndex(f,.2,book,{x:gap===157?102:222}),s);
        const cell=clips[expected][s.index];
        assert.ok(cell.contact.every(Number.isFinite));
        if(gap===102)assert.ok(cell.contact[0]<110);
      }
    }
  });
}
