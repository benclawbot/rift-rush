// Compare two local checkouts using the same deterministic gameplay tape.
// No browser, network, frame pacing or GPU assumptions.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

const base=resolve(process.argv[2]??fileURLToPath(new URL('..',import.meta.url)),'dist');
const load=name=>import(pathToFileURL(resolve(base,name+'.js')).href);
const {Combat}=await load('combat');
const {rosterFrameIndex}=await load('roster-frames');
const {SignatureTimeline}=await load('signature-fx');
const {fightFrame3D}=await load('arena');
const books=['kai','vesper','onyx','rei'].map(name=>JSON.parse(readFileSync(
  resolve(base,'assets','roster-baked',name,'fighter.json'),'utf8')));
const duel=id=>new Combat({p1:id,p2:(id+1)%4,mode:'versus',seed:1});
const result={pinnedWalkTicks:0,heldKoMoves:0,correctReiReleases:0,reiSamples:0};
for(const [id,book] of books.entries()){
  const battle=duel(id),[f,rival]=battle.fighters;
  f.x=86;
  for(let i=0;i<60;i++){
    battle.step([{left:true},{}]);
    if(f.x===86&&rosterFrameIndex(f,i/60,book,rival).clip.startsWith('walk'))result.pinnedWalkTicks++;
  }
  for(const key of ['special','super']){
    const game=duel(id),[p,q]=game.fighters;
    p.x=600;q.x=710;p.meter=100;q.hp=1;
    for(let i=0;i<100&&game.winner===null;i++)game.step([{[key]:i===0},{}]);
    if(game.winner===0&&game.hitstop>0&&rosterFrameIndex(p,0,book,q).clip!=='idle')result.heldKoMoves++;
  }
}
for(const dir of [-1,1])for(const key of ['special','super']){
  const game=duel(3),[f,rival]=game.fighters,timeline=new SignatureTimeline();
  f.x=600;rival.x=f.x+110*dir;f.meter=100;
  for(let i=0;i<90;i++){
    game.step([{[key]:i===0},{}]);
    const {clip,index}=rosterFrameIndex(f,i/60,books[3],rival);
    const rect=books[3].clips[clip][index];
    timeline.advance();timeline.observe(0,f,{rect},i,607);
    for(const cue of timeline.cues.filter(c=>c.age===0)){
      result.reiSamples++;
      if(Math.abs(cue.x-f.x-f.facing*rect.contact[0])<.01)result.correctReiReleases++;
    }
  }
}
const view=fightFrame3D({x:86,y:0},{x:188,y:0});
result.leftMarginPx=Number((86*view.scale+view.x).toFixed(2));
const trace=createHash('sha256');
const buttons=['punch','kick','heavy','special','guard','super','up','throw'];
for(let id=0;id<4;id++){
  const game=duel(id);
  for(let frame=0;frame<600;frame++){
    const a=buttons[Math.floor(frame/28)%buttons.length];
    const b=buttons[(Math.floor(frame/34)+id)%buttons.length];
    game.step([{right:frame%120<85,[a]:frame%28===16},{left:frame%96<72,[b]:frame%34===20}]);
    trace.update(JSON.stringify([game.frame,game.hitstop,game.winner,game.remaining,
      ...game.fighters.map(f=>[f.x,f.y,f.vx,f.vy,f.pose,f.facing,f.hp,f.meter,f.action?.name,f.action?.frame])]));
  }
}
result.gameplaySha256=trace.digest('hex');
console.log(JSON.stringify(result,null,2));
