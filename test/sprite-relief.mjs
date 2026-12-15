import test from 'node:test';
import assert from 'node:assert/strict';
import {shadeBank,lightCell,prepareRelief,drawReliefPart} from '../dist/sprite-relief.js';

function fixture(stage=0) {
  const w=25,h=39,src=new Uint8ClampedArray(w*h*4);
  for(let y=1;y<h-1;y++)for(let x=2;x<w-2;x++){
    src.set([94,94,94,x===2?121:255],(y*w+x)*4);
  }
  const pw=(w+2)*4;
  const output=new Uint8ClampedArray(pw*(h+2)*6*4);
  shadeBank(src,output,w,h,2,stage);
  return {w,h,src,pixel(n,x,y) {
    const off=(pw*(Math.floor(n/4)*(h+2)+1+y)+(n%4)*(w+2)+1+x)*4;
    return output.subarray(off,off+4);
  }};
}

test('curved part follows world light and separates far limbs without shadow halos',()=>{
  const {pixel,src,w,h}=fixture();
  assert.ok(pixel(0,21,20)[2]>pixel(0,3,20)[2]);
  assert.ok(pixel(6,21,20)[2]<pixel(6,3,20)[2]);
  assert.ok(pixel(12,13,20)[0]<pixel(0,13,20)[0]);
  for(let n=0;n<24;n++)for(let y=0;y<h;y++)for(let x=0;x<w;x++)
    assert.equal(pixel(n,x,y)[3],src[(y*w+x)*4+3]);
});
test('the key stays world locked through scaling, mirroring, and rotating a fighter',()=>{
  const cell=lightCell({a:1,b:0,c:0,d:1});
  assert.equal(lightCell({a:2,b:0,c:0,d:.5}),cell);
  assert.equal(lightCell({a:-1,b:0,c:0,d:-1}),(cell+6)%12);
  assert.equal(lightCell({a:0,b:1,c:-1,d:0}),(cell+9)%12);
  assert.notEqual(lightCell({a:-1,b:0,c:0,d:1}),cell);
});
test('shrine key is warm; storm key is blue',()=>{
  const ember=fixture(1).pixel(0,21,20),storm=fixture(2).pixel(0,21,20);
  assert.ok(ember[0]>ember[2]);
  assert.ok(storm[0]<storm[2]);
});
test('no DOM or disabled pixel reads cannot prevent painting original art',()=>{
  const image={},rect=[13,73,20,40],calls=[];
  prepareRelief(image,[rect]);
  drawReliefPart({drawImage(...args){calls.push(args)}},image,rect,2,3,8,10,0);
  assert.deepEqual(calls,[[image,...rect,2,3,8,10]]);
});
