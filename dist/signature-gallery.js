import {Arena} from './arena.js';
import {signatureReels, makeSignatureReel, replayInput, reelFinalFrame} from './signature-replay.js';

const canvas=document.querySelector('#reel');
const play=document.querySelector('#play'), slow=document.querySelector('#slow');
const status=document.querySelector('#status'), detail=document.querySelector('#detail');
const choices=[...document.querySelectorAll('[data-reel]')];
const arena=new Arena(canvas);
const step=1000/60;
let selection=0, generation=0, battle, state, frame=-1, paused=true, half=false;
let clock=0, prev=null, raf=0;

function reset(){
  const reel=signatureReels[selection];
  arena.reset(reel.stage);frame=-1;clock=0;prev=null;
  state={frame:20,finish:0,wins:[0,0],round:1,stage:reel.stage,mode:'versus',shake:false,dummy:'stand',labels:[],best:0};
  battle=makeSignatureReel(selection,event=>arena.effect(event));
}
function draw(){
  arena.draw(battle,state);
  const message=canvas.dataset.fighterArt==='baked'?'In-game replay':'Fighter animation unavailable; using still art.';
  if(status.textContent!==message)status.textContent=message;
}
function halt(){
  paused=true;cancelAnimationFrame(raf);prev=null;
  play.textContent=frame>=reelFinalFrame?'Replay move':frame<0?'Play move':'Resume';
}
function animate(now){
  if(paused)return;
  clock+=Math.min(100,now-(prev??now))*(half?.5:1);prev=now;
  for(let i=0;clock>=step&&i<6&&frame<reelFinalFrame;i++){
    clock-=step;++frame;arena.tick();++state.frame;battle.step(replayInput(frame));
  }
  draw();
  if(frame>=reelFinalFrame)halt();
  else raf=requestAnimationFrame(animate);
}
async function choose(i){
  const token=++generation;
  halt();selection=i;play.disabled=true;slow.disabled=true;
  for(const [index,button] of choices.entries())button.setAttribute('aria-pressed',String(index===i));
  const reel=signatureReels[i];detail.textContent=reel.detail;status.textContent='Loading fight art…';
  if(canvas.width===1280)canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  try{
    await Promise.allSettled([arena.threeReady,arena.portraits.decode(),arena.bg[reel.stage].decode(),document.fonts.ready]);
    if(token!==generation)return;
    await arena.prewarm(reel.fighter,reel.opponent,reel.stage);
    if(token!==generation)return;
    reset();draw();play.textContent='Play move';play.disabled=false;slow.disabled=false;
  }catch{
    if(token===generation)status.textContent='Could not prepare this move. Select it again to retry.';
  }
}
for(const [i,button] of choices.entries())button.addEventListener('click',()=>void choose(i));
play.addEventListener('click',()=>{
  if(!paused){halt();return;}
  if(frame>=reelFinalFrame)reset();
  paused=false;play.textContent='Pause';raf=requestAnimationFrame(animate);
});
slow.addEventListener('click',()=>{half=!half;slow.setAttribute('aria-pressed',String(half));});
document.addEventListener('visibilitychange',()=>{if(document.hidden)halt();});
void choose(0);
