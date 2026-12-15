import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {createStage3D,stageWeatherFlash,STAGE_LIGHT_RIGS} from '../dist/fight-stage3d.js';
import {cameraSpec} from '../dist/fight-3d.js';
import {pose3D} from '../dist/fight-pose3d.js';
import {Combat} from '../dist/combat.js';

test('all rooms cover the padded fight floor and retain original projection',()=>{
  const p=cameraSpec(607,1600,820), camera=new T.PerspectiveCamera(p.fov,p.aspect,8,5200);
  camera.position.set(p.x,p.y,p.z);camera.lookAt(p.x,p.y,0);camera.updateMatrixWorld();
  const texture={naturalWidth:1672};
  for(const id of [0,1,2]){
    const s=new T.Scene(), stage=createStage3D(T,s,id,{plate:texture});
    const floor=stage.root.getObjectByName('Footing');
    assert.equal(floor.material.map,null); // ground light and scale are authored in world units
    assert.equal(floor.receiveShadow,true);
    const vs=floor.geometry.attributes.position, n=floor.geometry.attributes.normal;
    const ndc=new T.Box3();
    for(let i=0;i<vs.count;i++){
      assert.equal(vs.getY(i),0);
      assert.ok(n.getY(i)>.999);
      ndc.expandByPoint(new T.Vector3().fromBufferAttribute(vs,i).project(camera));
    }
    assert.ok(ndc.min.x<=-1&&ndc.max.x>=1&&ndc.min.y<=-1&&ndc.max.y>-.56);
    assert.equal(floor.material.bumpMap.channel,1);
    stage.dispose();assert.equal(s.children.length,0);
  }
});

test('background motion respects accessibility, contact follows the pose, resource budgets stay bounded',()=>{
  const scene=new T.Scene(), {fighters}=new Combat({mode:'training'});
  for(const quality of ['low','high'])for(const reduced of [true,false])for(const id of [0,1,2]){
    const stage=createStage3D(T,scene,id,{quality,reduced});
    const items=stage.root.children, s=stage.root.getObjectByName('Distant spectators');
    const before=s?[...s.instanceMatrix.array]:null;
    stage.update(.5,30);
    if(s)assert.equal(s.instanceMatrix.array.every((v,i)=>v===before[i]),reduced);
    assert.equal(!!s,id===0);
    assert.equal(!!stage.root.getObjectByName('Rain impacts'),!reduced&&id!==1);
    assert.ok(items.length<=12);
    const shadow=stage.root.getObjectByName('Contact shadows'), bases=shadow.count;
    fighters.forEach((f,slot)=>stage.contact(slot,f,pose3D(f,null,.5)));
    assert.equal(shadow.count,bases+6);
    const nearIdx=bases+1;
    const landed=shadow.instanceMatrix.array[nearIdx*16];
    const jumping={...fighters[0],y:160};
    stage.contact(0,jumping,pose3D(jumping,null,.5));
    assert.ok(Math.abs(shadow.instanceMatrix.array[nearIdx*16])<Math.abs(landed));
    let tri=0,valid=true;
    for(const m of items){
      tri+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3*(m.count??1);
      if(m.isInstancedMesh)valid&&=m.instanceMatrix.array.every(Number.isFinite);
    }
    assert.ok(valid);
    assert.ok(tri<23500,`stage ${id}: ${tri} triangles`);
    stage.dispose();assert.equal(scene.children.length,0);
  }
});

test('practical lights remain bounded and storm pulses respect reduced motion',()=>{
  assert.equal(STAGE_LIGHT_RIGS.length,3);
  assert.equal(new Set(STAGE_LIGHT_RIGS.map(r=>r.rim)).size,3);
  for(const r of STAGE_LIGHT_RIGS){
    assert.ok(r.source.every(Number.isFinite)&&r.rimSource.every(Number.isFinite));
    assert.ok(r.practicals.length===2 && r.practicals.every(p=>p.power>0 && p.power<30000 && p.pos.every(Number.isFinite)));
  }
  let p=0, lit=0;
  for(let i=-430;i<430;i++){
    const t=i/60, flash=stageWeatherFlash(2,t,false);
    assert.ok(flash>=0&&flash<=1);
    if(flash>0)lit++;
    p=Math.max(p,flash);
    assert.equal(stageWeatherFlash(2,t,true),0);
    assert.equal(stageWeatherFlash(0,t,false),0);
  }
  assert.equal(p,1);assert.ok(lit>0&&lit<28);
});
