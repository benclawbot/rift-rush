import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {createFighterModel} from '../dist/fight-models3d.js';
import {pose3D} from '../dist/fight-pose3d.js';
import {Combat} from '../dist/combat.js';

const length=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const limbs=q=>[[q.nearShoulder,q.j[5],q.j[6]],[q.farShoulder,q.j[3],q.j[4]],[q.nearHip,q.j[9],q.j[10]],[q.farHip,q.j[7],q.j[8]]];

test('anatomical arm and leg lengths do not collapse during held guard, kicks or rising attacks',()=>{
  for(let id=0;id<4;id++){
    const base=pose3D({id,pose:'idle',grounded:true},null,0);
    const measured=limbs(base).map(([a,b,c])=>[length(a,b),length(b,c)]);
    for(const input of [{punch:true},{kick:true},{heavy:true},{down:true,heavy:true},{throw:true},{up:true},{special:true},{super:true}]){
      const b=new Combat({p1:id,p2:(id+1)%4,mode:'training',seed:1});const f=b.fighters[0];
      f.x=320;b.fighters[1].x=995;
      for(let i=0;i<52;i++){
        b.step([i===0?input:{}]);
        for(const [[a,b,c],[u,v]] of limbs(pose3D(f,null,i/60)).map((pair,k)=>[pair,measured[k]])){
          assert.ok(length(a,b)/u>.98 && length(a,b)/u<1.27,`upper segment length outside art limits for fighter ${id}`);
          assert.ok(length(b,c)/v>.98 && length(b,c)/v<1.27,`lower segment length outside art limits for fighter ${id}`);
        }
      }
    }
  }
});

test('continuous world contact while walking forward, backward and arriving at either boundary',()=>{
  for(let id=0;id<4;id++)for(const direction of [-1,1]){
    const b=new Combat({p1:id,p2:(id+1)%4,mode:'training',seed:1});const f=b.fighters[0];
    f.x=direction<0?270:1000;b.fighters[1].x=direction<0?995:200;
    const tracks={};
    let previous,locked=0,stopped=0;
    for(let i=0;i<107;i++){
      b.step([{[direction<0?'left':'right']:true}]);
      const p=pose3D(f,null,i/60,tracks);
      const soles=[p.nearFoot,p.farFoot].map((foot,k)=>({x:f.x+p.j[k?8:10][0]*f.facing,hold:foot.plant>.999}));
      if(tracks.wall)stopped++;
      if(previous)for(let k=0;k<2;k++)if(soles[k].hold&&previous[k].hold){
        assert.ok(Math.abs(soles[k].x-previous[k].x)<.10,`${id}: briefly detached support while walking ${direction}, frame ${i}`);
        locked++;
      }
      previous=soles;
    }
    assert.ok(locked>80&&stopped>25);
  }
});

test('all palette variants retain skin artwork; the single batched joint surface actively deforms',()=>{
  for(let id=0;id<4;id++){
    const regular=createFighterModel(T,id),alt=createFighterModel(T,id,true);
    const geom=(o,name)=>o.root.getObjectByName(name).geometry;
    const gloves=geom(regular,'Near hand').getAttribute('color').array;
    const dyed=geom(alt,'Near hand').getAttribute('color').array;
    // Color changes at least somewhere while positions are identical.
    assert.deepEqual(geom(regular,'Near hand').getAttribute('position').array,geom(alt,'Near hand').getAttribute('position').array);
    assert.ok(gloves.some((v,i)=>v!==dyed[i])||id===3);
    const f={id,pose:'idle',grounded:true,facing:1};
    const j=geom(regular,'Flexing sleeve & joint envelopes');
    regular.update(pose3D(f,null,0),0,f);
    const buf=j.attributes.position.array.slice();
    f.pose='guard';regular.update(pose3D(f,null,.19),.19,f);
    assert.ok(buf.some((v,i)=>v!==j.attributes.position.array[i]));
    assert.ok(j.attributes.position.array.every(Number.isFinite));
    regular.dispose();alt.dispose();
  }
});
