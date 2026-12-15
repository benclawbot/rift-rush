import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {cameraSpec,useThreePreview,chooseFightQuality,qualityTiers,FightRenderBudget,pairThrowGrip} from '../dist/fight-3d.js';
import {createFighterModel} from '../dist/fight-models3d.js';
import {pose3D} from '../dist/fight-pose3d.js';
import {Combat} from '../dist/combat.js';
import {sampleMotion} from '../dist/motion.js';

test('WebGL projection aligns with existing gameplay plane and has an explicit Canvas fallback',()=>{
  assert.equal(useThreePreview(''),true);
  assert.equal(useThreePreview('?render=2d'),false);
  assert.equal(useThreePreview('?render=3d'),true);
  const p=cameraSpec(607);
  const camera=new T.PerspectiveCamera(p.fov,p.aspect,8,5200);
  camera.position.set(p.x,p.y,p.z);
  camera.lookAt(p.x,p.y,0);
  camera.updateMatrixWorld();
  const screen=(x,y,z)=>{
    const q=new T.Vector3(x,y,z).project(camera);
    return [(q.x+1)*640,(1-q.y)*360];
  };
  for(const [x,y] of [[86,0],[1194,0],[640,310],[0,-113],[1280,607]]){
    const [u,v]=screen(x,y,0);
    assert.ok(Math.abs(u-x)<1e-8 && Math.abs(v-(607-y))<1e-8);
  }
  assert.ok(Math.abs(screen(350,220,60)[0]-350)>7);
});

test('each sheet-derived fighter is a functional model with real mesh depth',()=>{
  for(let id=0;id<4;id++){
    const model=createFighterModel(T,id);
    const game=new Combat({p1:id,mode:'training'});
    const f=game.fighters[0];
    f.pose='idle';
    model.update(pose3D(f,sampleMotion(f,.3),.3),.3,f);
    model.root.updateMatrixWorld(true);
    let meshCount=0,triangleCount=0;
    model.root.traverse(m=>{
      if(!m.isMesh)return;
      meshCount++;
      triangleCount+=(m.geometry.index?.count??m.geometry.getAttribute('position')?.count??0)/3;
    });
    const v=new T.Box3().setFromObject(model.root).getSize(new T.Vector3());
    assert.ok(meshCount>=9 && triangleCount>1000,`rig ${id} has ${meshCount} meshes, ${triangleCount} triangles`);
    assert.ok([v.x,v.y,v.z].every(Number.isFinite) && v.y>230 && v.z>40,`rig ${id} has bounds ${v.toArray()}`);
    model.dispose?.();
  }
});

test('real camera movement exactly preserves flat combat and effect projection',()=>{
  const frame={x:-185,y:-136,scale:1.3};
  const p=cameraSpec(607,1376,792,frame);
  assert.ok(p.z<2000&&p.x!==640);
  const camera=new T.PerspectiveCamera(p.fov,p.aspect,8,5200);
  camera.position.set(p.x,p.y,p.z);camera.updateMatrixWorld();
  for(const [x,y] of [[86,0],[1194,270],[640,318]]){
    const q=new T.Vector3(x,y,0).project(camera);
    const screenX=q.x*688+640,screenY=360-q.y*396;
    assert.ok(Math.abs(screenX-(frame.x+x*frame.scale))<1e-7);
    assert.ok(Math.abs(screenY-(frame.y+(607-y)*frame.scale))<1e-7);
  }
});

test('adaptive quality shrinks real pixel/shadow cost, ignores inactive time, and recovers slowly',()=>{
  assert.equal(chooseFightQuality({compact:true,threads:8}),'medium');
  assert.equal(chooseFightQuality({compact:true,threads:4}),'low');
  assert.equal(chooseFightQuality({compact:true,pref:'high'}),'high');
  assert.ok(qualityTiers.medium.pixels<qualityTiers.high.pixels&&qualityTiers.medium.shadow<qualityTiers.high.shadow);
  let t=0;const gov=new FightRenderBudget(.83);
  for(let i=0;i<110;i++)gov.sample(t+=25);
  assert.ok(gov.scale<.83&&gov.scale>=.55);
  const lowered=gov.scale;
  gov.sample(t+=1700);
  for(let i=0;i<200;i++)gov.sample(t+=1000/60);
  assert.equal(gov.scale,lowered);
  for(let i=0;i<540;i++)gov.sample(t+=1000/60);
  assert.ok(gov.scale>lowered&&gov.scale<=.83);
});

test('a short throw reconciles the rendered grip in both directions, not gameplay state',()=>{
  for(const dir of [-1,1]){
    const fighters=[{x:640-56*dir,y:0,facing:dir},{x:640+56*dir,y:0,facing:-dir}];
    const poses=[{j:Array.from({length:7},()=>[145,130,0])},{j:[[0,100,0],[0,166,0]]}];
    const before=structuredClone(fighters);
    pairThrowGrip(fighters,poses,{owner:0,target:1,kind:'throw',energy:1});
    assert.ok(poses[0].j[6][0]<145&&poses[0].j[6][1]>130);
    assert.deepEqual(fighters,before);
    fighters[1].y=32;
    const airborne=structuredClone(poses);
    pairThrowGrip(fighters,poses,{owner:0,target:1,kind:'throw',energy:1});
    assert.deepEqual(poses,airborne);
  }
});
