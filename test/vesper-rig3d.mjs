import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../dist/vendor/three.module.js';
import {GLTFLoader} from '../dist/vendor/GLTFLoader.js';
import {clone} from '../dist/vendor/SkeletonUtils.js';
import {buildSkinnedVesper,useVesperV7} from '../dist/vesper-rig3d.js';
import {sampleVesper} from '../dist/vesper-motion.js';
import {Combat} from '../dist/combat.js';
import {sampleMotion} from '../dist/motion.js';

test('opt-in Vesper does not change default art',()=>{
  assert.equal(useVesperV7(''),false);
  assert.equal(useVesperV7('?art=vesper-v7'),true);
  assert.equal(useVesperV7('?art=vesper-v8'),true);
});

test('bundled Vesper GLB is skinned, deforms in both facings, and mirror instances own independent bones',async()=>{
  globalThis.self=globalThis;
  // Texture decoding is covered by the browser replay. Stub only ImageBitmap
  // here to exercise the real loader, primitive and skeleton data under Node.
  const prev=globalThis.createImageBitmap;
  globalThis.createImageBitmap=async()=>({width:512,height:512,close(){}});
  const bytes=await readFile(new URL('../dist/assets/fighters3d/vesper-v7/vesper-body.glb',import.meta.url));
  let scene;
  try{
    ({scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
  }finally{
    if(prev)globalThis.createImageBitmap=prev;else delete globalThis.createImageBitmap;
  }
  const a=buildSkinnedVesper(clone(scene)),b=buildSkinnedVesper(clone(scene),true);
  assert.ok(a?.isVesperV7 && b?.isVesperV7);
  function skin(root){
    let model;
    root.traverse(n=>{if(n.isSkinnedMesh&&!model)model=n});
    assert.ok(model?.skeleton?.bones.length>=20);
    return model;
  }
  try{
    const x=skin(a.root),y=skin(b.root);
    assert.notEqual(x.skeleton.bones[0],y.skeleton.bones[0]);
    const p=new T.Vector3(),snap=m=>[0,14,62,119,275].map(i=>m.getVertexPosition(i,p).toArray());
    const battle=new Combat({p1:1,p2:2,mode:'training',seed:23}),f=battle.fighters[0];
    a.update(sampleVesper(f,sampleMotion(f,0),0),0,f);a.root.updateMatrixWorld(true);
    const idle=snap(x),other=snap(y);
    battle.step([{kick:true},{}]);
    assert.equal(f.action?.name,'kick');
    for(const dir of [1,-1]){
      a.root.rotation.y=dir>0?0:-Math.PI;
      f.facing=dir;
      f.action.frame=f.action.move.strikes[0].frame;
      const t=1+a.root.rotation.y/60;
      a.update(sampleVesper(f,sampleMotion(f,t),t,null,{cameraOpen:dir<0?1:0}),t,f);
      a.root.updateMatrixWorld(true);
      const pose=snap(x);
      assert.ok(pose.flat().every(Number.isFinite));
      assert.notDeepEqual(pose,idle);
    }
    assert.deepEqual(snap(y),other);
  }finally{a.dispose();b.dispose()}
});
