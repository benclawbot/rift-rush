import test from 'node:test';
import assert from 'node:assert/strict';
import {drawSignatureArt} from '../dist/signature-art.js';

function recorder(){
  const calls=[],state=[];
  const rec={globalAlpha:1,save(){state.push(this.globalAlpha);calls.push(['save']);},
    restore(){this.globalAlpha=state.pop();calls.push(['restore']);},
    createLinearGradient(...points){
      calls.push(['gradient',...points]);
      return {addColorStop:(...v)=>calls.push(['stop',...v])};
    },
    createRadialGradient(...points){
      calls.push(['radial',...points]);
      return {addColorStop:(...v)=>calls.push(['stop',...v])};
    }};
  for(const n of ['translate','rotate','scale','beginPath','moveTo','lineTo','bezierCurveTo','ellipse','closePath','fill','stroke'])
    rec[n]=(...v)=>calls.push([n,...v]);
  return {rec,calls,state};
}
const cast={kind:'release',age:5,life:20,x:60,y:-220,groundY:0,intensity:.9,super:true,seed:3};

test('hand-inked casts have four reproducible signatures and recover canvas state',()=>{
 const fingerprints=new Set();
 for(let id=0;id<4;id++){
   const a=recorder(),b=recorder(),dt={...cast,id};
   assert.equal(drawSignatureArt(a.rec,dt),true);
   assert.equal(drawSignatureArt(b.rec,dt),true);
   assert.deepEqual(a.calls,b.calls);
   assert.equal(a.state.length,0);
   assert.equal(a.rec.globalAlpha,1);
   const alpha=a.calls.filter(c=>c[0]==='fill'||c[0]==='stroke');
   assert(alpha.length>2&&alpha.length<=42,'bounded drawing calls '+id+' '+alpha.length);
   fingerprints.add(JSON.stringify(a.calls));
 }
 assert.equal(fingerprints.size,4);
});
test('low quality caps marks, and reduced motion skips the painterly release',()=>{
 for(let id=0;id<4;id++){
  const high=recorder(),low=recorder(),still=recorder();
  drawSignatureArt(high.rec,{...cast,id,quality:'high'});
  drawSignatureArt(low.rec,{...cast,id,quality:'low'});
  const marks=low.calls.filter(c=>c[0]==='fill'||c[0]==='stroke').length;
  assert(marks<=25,'low preset '+id+' drew '+marks);
  assert(low.calls.length<high.calls.length);
  assert.equal(drawSignatureArt(still.rec,{...cast,id,reduced:true}),false);
  assert.deepEqual(still.calls,[]);
 }
});
test('cast honors action-facing flip and normalizes absent/invalid ages',()=>{
 const f=recorder(),g=recorder();
 drawSignatureArt(f.rec,{...cast,id:1,facing:-1});
 assert.deepEqual(f.calls[0],['save']);
 assert.deepEqual(f.calls[1],['translate',60,-220]);
 assert.deepEqual(f.calls[2],['scale',-1,1]);
 for(const v of [{id:4},{id:1,kind:'charge'},{id:0,age:20},{id:3,life:Infinity},{id:2,x:NaN}]){
  assert.equal(drawSignatureArt(g.rec,{...cast,...v}),false);
 }
 assert.deepEqual(g.calls,[]);
});

