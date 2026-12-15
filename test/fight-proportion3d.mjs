import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createFighterModel} from '../dist/fight-models3d.js';
import {pose3D} from '../dist/fight-pose3d.js';

const length=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const bounds=object=>new THREE.Box3().setFromObject(object,true);
const feet=['Near shoe','Far shoe'];

test('fight stances use adult leg proportions and distinctive shoulder silhouettes',()=>{
  const shoulder=[],stature=[],legRatio=[];
  for(let id=0;id<4;id++){
    const fighter={id,pose:'idle',grounded:true,facing:1};
    const mesh=createFighterModel(THREE,id);
    const pose=pose3D(fighter,null,.2);
    mesh.update(pose,.2,fighter);
    const height=bounds(mesh.root).max.y;
    const torsoShare=(pose.j[1][1]-pose.j[0][1])/height;
    const legShare=pose.j[0][1]/height;
    assert.ok(legShare>=.46&&legShare<=.55,`leg seat for ${id}: ${legShare}`);
    assert.ok(torsoShare>=.24&&torsoShare<=.34,`chest height for ${id}: ${torsoShare}`);
    for(const [joint,knee,ankle] of [[pose.nearHip,pose.j[9],pose.j[10]],[pose.farHip,pose.j[7],pose.j[8]]]){
      const balance=length(joint,knee)/length(knee,ankle);
      assert.ok(balance>=.79&&balance<=1.27,`upper/lower leg ratio for ${id}: ${balance}`);
    }
    shoulder[id]=length(pose.nearShoulder,pose.farShoulder);
    stature[id]=pose.j[2][1];
    legRatio[id]=legShare;
    mesh.dispose();
  }
  assert.deepEqual([0,1,2,3].sort((a,b)=>shoulder[b]-shoulder[a]),[2,0,3,1]);
  assert.ok(stature[2]>stature[0]&&stature[2]>stature[1]&&stature[2]>stature[3]);
  assert.ok(legRatio[1]>legRatio[0]&&legRatio[1]>legRatio[2]&&legRatio[1]>legRatio[3]);
});

test('varied sizes and mirror facings retain exact planted outsole height',()=>{
  for(let id=0;id<4;id++){
    const mesh=createFighterModel(THREE,id);
    for(const stance of ['idle','guard','lowguard','walk','crouch'])for(const facing of [-1,1]){
      for(let i=0;i<20;i++){
        const fighter={id,pose:stance,grounded:true,poseFrames:i,facing,vx:stance==='walk'?5*facing:0};
        const pose=pose3D(fighter,null,i/60);
        mesh.root.scale.x=facing;
        mesh.update(pose,i/60,fighter);
        for(const [index,anchor] of feet.entries()){
          if((index?pose.farFoot:pose.nearFoot).plant<1)continue;
          assert.ok(Math.abs(bounds(mesh.root.getObjectByName(anchor)).min.y)<1e-6,`${id} ${anchor} lifted through the ground in ${stance}`);
        }
      }
    }
    mesh.dispose();
  }
});
