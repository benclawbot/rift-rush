import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Combat} from '../dist/combat.js';
import {rosterFrameIndex} from '../dist/roster-frames.js';
import {seatHead} from '../scripts/roster-bake/profile.mjs';
import {sample} from '../scripts/roster-bake/vesper-approved-keys.mjs';

const books=['kai','vesper','onyx','rei'].map(name=>JSON.parse(readFileSync(
  new URL('../dist/assets/roster-baked/'+name+'/fighter.json',import.meta.url))));
const distance=(v,w)=>Math.hypot(...v.map((x,i)=>x-w[i]));

test('recoil keeps the socket length fixed through tilt, knockdown and recovery',()=>{
  for(const [id,length] of [39.5,39,41,40.5].entries()){
    for(const [clip,lean,d] of [['idle',10,34],['guard',15,36],['hurt',-17,52],
      ['airHurt',-29,49],['sweep',-55,50],['down',-85,35],['idle',10,34]]){
      const t=lean*Math.PI/180;
      const hip=[0,140,0],chest=[Math.sin(t)*96,140+Math.cos(t)*96,2];
      const p={j:[hip,chest,[chest[0]+d*Math.sin(2*t),chest[1]+d*Math.cos(2*t),9]]};
      const profile=seatHead(p,{id,clip,pose:clip});
      assert.ok(Math.abs(distance(p.j[2],chest)-length)<1e-6);
      assert.ok(Math.abs(p.j[2][2]-chest[2])<=4);
      if(clip==='hurt'&&(id===0||id===2))assert.ok(profile.angle>profile.lean);
    }
  }
});

test('Vesper: all six fully authored motions retain every sole, toe and punch mark',()=>{
  const book=books[1];
  for(const [clip,count] of Object.entries({idle:16,walk:16,kick:25,closeKick:25,punch:19,throwTaken:40})){
    assert.equal(book.clips[clip].length,count);
    for(let i=0;i<count;i++){
      const {pose,feet,tip}=sample(clip,i);
      seatHead(pose,{id:1,clip,pose:clip==='throwTaken'?'down':clip});
      const frame=book.clips[clip][i],label=clip+':'+i;
      assert.ok(Math.abs(distance(pose.j[2],pose.j[1])-39)<1e-6,label);
      assert.deepEqual(frame.feet,JSON.parse(JSON.stringify(feet)),label);
      assert.deepEqual(frame.tip,JSON.parse(JSON.stringify(tip)),label);
      assert.equal(book.ticks[clip][i],i);
    }
  }
});

test('Vesper punch reaches the reported Kai hit reaction and returns both to idle',()=>{
  const game=new Combat({p1:0,p2:1,mode:'versus',seed:1});
  const [kai,vesper]=game.fighters;
  kai.x=600;vesper.x=728;
  const pairs=[];
  for(let i=0;i<36;i++){
    game.step([{}, {punch:i===0}]);
    const frames=game.fighters.map((f,j)=>{
      const {clip,index}=rosterFrameIndex(f,i/60,books[j],game.fighters[1-j]);
      return clip+':'+books[j].ticks[clip][index];
    });
    pairs.push(frames.join('/'));
  }
  assert.ok(pairs.includes('hurt:12/punch:16'));
  assert.match(pairs.at(-1),/^idle:\d+\/idle:\d+$/);
});
