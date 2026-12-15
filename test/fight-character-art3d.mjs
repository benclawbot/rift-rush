import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {createFighterModel} from '../dist/fight-models3d.js';
import {pose3D} from '../dist/fight-pose3d.js';

test('each fighter has live facial deformation on real mesh vertices',()=>{
  const featured=['blink','blink','effort','focus'];
  for(let id=0;id<4;id++){
    const model=createFighterModel(T,id);
    const f={id,pose:'idle',grounded:true,facing:1};
    const head=model.root.getObjectByName('Head'),target=head.morphTargetDictionary[featured[id]];
    const delta=head.geometry.morphAttributes.position[target];
    assert.ok(delta.array.some(x=>x!==0));
    const steady=pose3D(f,null,.4);model.update(steady,.4,f);
    assert.equal(head.morphTargetInfluences[target],0);
    const t=id<=1?2.41-id*.63:.52;
    const shape=pose3D(f,null,t);shape.drive=1;shape.recoil=.66;
    model.update(shape,t,f);
    assert.ok(head.morphTargetInfluences[target]>.61);
    model.dispose();
  }
});

test('both trouser skins cover continuous moving knees with bounded topology',()=>{
  for(let id=0;id<4;id++){
    const model=createFighterModel(T,id);
    const f={id,pose:'idle',grounded:true,facing:1,poseFrames:20};
    const part=model.root.getObjectByName('Continuous trouser skin');
    const faces=part.geometry.index.array,xyz=part.geometry.getAttribute('position').array, half=xyz.length/6;
    const parent=new Int32Array(xyz.length/3).map((_,i)=>i);
    function find(i){while(parent[i]!==i)i=parent[i];return i;}
    for(let i=0;i<faces.length;i+=3){
      const [a,b,c]=[faces[i],faces[i+1],faces[i+2]].map(find);
      parent[b]=a;parent[c]=a;
    }
    assert.equal(new Set(parent.map((_,i)=>find(i))).size,2);
    assert.notEqual(find(0),find(half));
    model.update(pose3D(f,null,.2),.2,f);
    const old=xyz.slice();
    const crouch={...f,pose:'crouch'};model.update(pose3D(crouch,null,.5),.5,crouch);
    assert.ok(xyz.every(Number.isFinite));
    assert.ok(old.some((v,i)=>Math.abs(xyz[i]-v)>16));
    model.dispose();
  }
});
