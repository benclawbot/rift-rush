import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {getMoveData} from '../dist/combat.js';
import * as T from '../dist/vendor/three.module.js';
import {drawRosterFrame,makeRosterSprite,rosterFrame,rosterFrameIndex,validateCoverage,validateFrames} from '../dist/roster-frames.js';

// The v17 contract is independent of atlas layout, texture scale and artwork.
// Update these digests only for intentional changes to authored movement or timing.
const reference=[
  ['kai',406,'76cb7f03b9ba0871dd939917f358406c066e74ef0cfaedfbf362d14c31b0f381'],
  ['vesper',362,'b226c050df474dcf4aa813c2fc937fa8732c2efb57b9ff860e9bacc1eefba31d'],
];
function imageSize(root,name){
  const buf=readFileSync(new URL(name,root));
  assert.equal(buf.toString('ascii',8,16),'WEBPVP8X',name);
  return {naturalWidth:buf.readUIntLE(24,3)+1,naturalHeight:buf.readUIntLE(27,3)+1};
}
for(const [id,[slug,count,digest]] of reference.entries()){
  const root=new URL('../dist/assets/roster-baked/'+slug+'/',import.meta.url);
  const book=JSON.parse(readFileSync(new URL('fighter.json',root)));
  const {clips,ticks,atlases,fallback}=book;
  const images=atlases.map(name=>imageSize(root,name));
  test(slug+': every clock, foot, tip and contact marker survives the art change',()=>{
    assert.equal(book.id,id);
    assert.equal(book.slug,slug);
    assert.equal(Object.values(clips).flat().length,count);
    const markers=Object.keys(clips).sort().map(k=>[k,ticks[k],
      clips[k].map(({feet,tip,contact})=>[feet,tip,contact])]);
    const data=JSON.stringify([book.stride,book.idleFps,markers]);
    assert.equal(createHash('sha256').update(data).digest('hex'),digest);
  });
  test(slug+': all atlas pages are referenced, fit the loader and match the idle still’s metadata',()=>{
    assert.ok(atlases.length<=32,'the matchup loader rejects more than 32 pages');
    assert.equal(validateCoverage(id,book),true);
    assert.equal(validateFrames(book,images),true);
    const pages=new Set(Object.values(clips).flat().map(cell=>cell.a));
    assert.deepEqual(pages,new Set(atlases.keys()));
    assert.deepEqual(readdirSync(root).filter(n=>n.endsWith('.webp')).sort(),
      [...atlases,fallback.src].sort());
    const {w,h,px,py,feet}=clips.idle[0];
    assert.deepEqual([fallback.w,fallback.h,fallback.feet],[w,h,feet]);
    assert.deepEqual(imageSize(root,fallback.src),{naturalWidth:w,naturalHeight:h});
    assert.deepEqual([fallback.px,fallback.py,fallback.scale],[px,py,book.scale]);
  });
  test(slug+': Canvas and mirrored 3D sprites preserve all page crops and pivots',()=>{
    let args;
    const canvas={save(){},restore(){},drawImage(...values){args=values;}};
    const sprite=makeRosterSprite(T,id);
    const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
    try{
      for(const [clip,frames] of Object.entries(clips))for(const [index,rect] of frames.entries()){
        const {x,y,w,h,px,py}=rect;
        const scale=book.scale,image=images[rect.a],sample={clip,index,rect,image,scale};
        drawRosterFrame(canvas,sample);
        assert.deepEqual(args,[image,x,y,w,h,-px/scale,-py/scale,w/scale,h/scale]);
        for(const facing of [-1,1]){
          sprite.update(sample,{facing});
          const {center,scale:size,material:{map}}=sprite.root;
          assert.equal(map.image,image);
          near(map.offset.x*image.naturalWidth,facing===1?x:x+w);
          near((1-map.offset.y)*image.naturalHeight,y+h);
          near(map.repeat.x*image.naturalWidth,facing*w);
          near(map.repeat.y*image.naturalHeight,h);
          near(size.x*center.x,(facing===1?px:w-px)/scale);
          near(size.y*(1-center.y),py/scale);
        }
      }
    }finally{sprite.dispose();}
  });
  test(slug+': every attack selects its own art through contact, freeze and recovery on both sides',()=>{
    const moves=Object.keys(clips).filter(k=>getMoveData(id,k));
    assert.equal(moves.length,11);
    const testPack={...book,images};
    for(const moveName of moves){
      const move=getMoveData(id,moveName);
      const suffix=moveName[0].toUpperCase()+moveName.slice(1);
      const choices=[[220,moveName]];
      if(clips['close'+suffix])choices.push([102,'close'+suffix]);
      if(clips['mid'+suffix])choices.push([139,'mid'+suffix]);
      for(const [gap,clip] of choices)for(const facing of [-1,1]){
        const rival={x:600+gap*facing};
        const f={id,facing,x:600,action:{name:moveName,move,frame:0}};
        const visited=new Set();
        for(let t=0;t<move.duration;t++){
          f.action.frame=t;
          const pose=rosterFrame(f,t/60,rival,{testPack});
          assert.equal(pose.clip,clip);
          assert.equal(pose.image,images[pose.rect.a]);
          visited.add(pose.index);
          if(move.strikes.some(hit=>hit.frame===t)){
            assert.equal(ticks[clip][pose.index],t);
            rival.x=600+(gap<167?220:102)*facing;
            assert.deepEqual(rosterFrameIndex(f,(t+4)/60,book,rival),{clip,index:pose.index});
          }
        }
        assert.equal(visited.size,clips[clip].length,clip+' skipped a frame');
        delete f.action;f.pose='idle';
        assert.equal(rosterFrameIndex(f,0,book,rival).clip,'idle');
      }
    }
  });
}
