import test from 'node:test';
import assert from 'node:assert/strict';
import {stormLightEnergy,stormScreenLight} from '../dist/rift-storm-light.js';

const hit={move:'riftStorm',kind:'hit',projectile:true,age:0};
test('warm storm light begins at confirmed projectile contact and dies without strobe',()=>{
  const a=Array.from({length:15},(_,age)=>stormLightEnergy({...hit,age}));
  assert.equal(a[0],1);
  for(let i=1;i<a.length;i++)assert.ok(a[i]<a[i-1]);
  assert.equal(a.at(-1),0);
  for(const fake of [{kind:'block'},{projectile:false},{kind:'super'},{move:'riftBurst'},{age:NaN},{age:-1}]){
    assert.equal(stormLightEnergy({...hit,...fake}),0);
  }
  assert.equal(stormLightEnergy(hit,true),0);
});
test('light uses actual drawing buffer density for phone and desktop',()=>{
  const large=stormScreenLight(1376,792,.15,-.2,1.25,.9);
  const small=stormScreenLight(688,396,.15,-.2,1.25,.9);
  assert.deepEqual(large.slice(0,3).map(n=>n*.5),small.slice(0,3));
  assert.equal(large[3],small[3]);
  assert.deepEqual(stormScreenLight(688,396,Infinity,0,1,.9),[0,0,1,0]);
});
