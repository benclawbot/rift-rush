import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Combat} from '../dist/combat.js';

const fighterIds=['kai','vesper','onyx','rei'];
const commands=[
  [{punch:true}],[{kick:true}],[{heavy:true}],[{kick:true,down:true}],
  [{heavy:true,down:true}],[{punch:true},true],[{kick:true},true],
  [{heavy:true},true],[{throw:true}],[{special:true}],[{super:true}],
];
const poses=['idle','walk','dash','crouch','guard','lowguard','jump','hurt','down','throwTaken','win'];
const assetRoot=new URL('../dist/assets/roster-baked/',import.meta.url);
const address=r=>[r.a,r.x,r.y,r.w,r.h].join(',');
function webpSize(buf){
  assert.equal(buf.toString('ascii',0,4),'RIFF');
  assert.equal(buf.toString('ascii',8,12),'WEBP');
  // Offline sheets with alpha store canvas dimensions in a VP8X chunk.
  assert.equal(buf.toString('ascii',12,16),'VP8X');
  return [buf.readUIntLE(24,3)+1,buf.readUIntLE(27,3)+1];
}
for(let id=0;id<fighterIds.length;id++){
  const name=fighterIds[id];
  test(name+' has validated standalone frame sequences for all eleven attacks and battle reactions',async()=>{
    const root=new URL(name+'/',assetRoot);
    const spec=JSON.parse(await readFile(new URL('fighter.json',root),'utf8'));
    assert.ok(spec.scale>=.5&&spec.scale<=2);
    const pages=await Promise.all(spec.atlases.map(async file=>{
      assert.match(file,/^[a-z0-9_.-]+\.webp$/i);
      const b=await readFile(new URL(file,root));
      const [w,h]=webpSize(b);
      assert.ok(w<=2048&&h<=2048,[file,w,h].join(' '));
      return {w,h};
    }));
    assert.ok(pages.length);
    for(const [k,frames] of Object.entries(spec.clips)){
      assert.ok(Array.isArray(frames)&&frames.length,k);
      for(const r of frames){
        const a=pages[r.a];
        assert.ok(a&&[r.x,r.y,r.w,r.h,r.px,r.py].every(Number.isFinite),k);
        assert.ok(r.w>0&&r.h>0&&r.x>=0&&r.y>=0&&r.x+r.w<=a.w+.01&&r.y+r.h<=a.h+.01,k);
      }
    }
    for(const k of poses)assert.ok(spec.clips[k]?.length>1,name+' missing '+k);
    const used=new Map();
    for(const [buttons,air] of commands){
      const b=new Combat({p1:id,p2:(id+1)%4,mode:'training',seed:1});
      if(air)b.step([{up:true},{}]);
      b.step([buttons,{}]);
      const a=b.fighters[0].action;
      assert.ok(a?.name);
      const cells=spec.clips[a.name];
      assert.ok(cells?.length>2,name+' missing '+a.name);
      const ticks=spec.ticks?.[a.name]??cells.map((r,i)=>Number.isFinite(r.t)?r.t:i);
      assert.equal(ticks.length,cells.length);
      assert.ok(ticks.every((v,i)=>Number.isFinite(v)&&(i===0||v>ticks[i-1])),name+' '+a.name);
      for(const s of a.move.strikes)assert.ok(ticks.includes(s.frame),name+' '+a.name+' missing contact '+s.frame);
      const contact=address(cells[ticks.indexOf(a.move.strikes[0].frame)]);
      assert.ok(!used.has(contact),a.name+' reuses '+used.get(contact)+' at contact');
      used.set(contact,a.name);
    }
    assert.equal(used.size,11);
  });
}
