import {Arena} from './arena.js';
import {Combat} from './combat.js';
import {lastReplayTick,replayStartX,replayControls} from './vesper-replay.js';

const canvas=document.querySelector('#replay'),play=document.querySelector('#play');
const slow=document.querySelector('#slow'),status=document.querySelector('#status'),effects=document.querySelector('#effects');
const q=new URLSearchParams(location.search);
if(!['vesper-baked','vesper-v8'].includes(q.get('art'))){
  q.set('art','vesper-baked');
  history.replaceState(null,'','?'+q);
}
const baked=q.get('art')==='vesper-baked';
document.querySelector(baked?'#baked':'#live').setAttribute('aria-current','page');
const arena=new Arena(canvas),step=1000/60,lastTick=lastReplayTick,stage=0;
let effectsOn=q.get('fx')!=='off';
function effectLabel(){effects.textContent='Hit effects '+(effectsOn?'on':'off');effects.setAttribute('aria-pressed',String(effectsOn));}
effectLabel();
let battle,state,index=-1,paused=true,acc=0,prev=null,handle=0,half=false;
function reset(){
  arena.reset(stage);index=-1;prev=null;acc=0;
  state={frame:20,finish:0,wins:[0,0],round:1,stage,mode:'versus',shake:false,dummy:'stand',labels:[],best:0};
  battle=new Combat({p1:1,p2:2,mode:'versus',seed:8,onEvent:e=>arena.effect(e)});
  [battle.fighters[0].x,battle.fighters[1].x]=replayStartX;
}
function setStatus(){
  const model=canvas.dataset.vesperModel;
  const text=model==='baked'?'Baked sprite frames active':model==='skinned'?'Previous live rig active':
    baked?'Sprite preview unavailable on this renderer':'Live rig unavailable on this renderer';
  if(status.textContent!==text)status.textContent=text;
}
function draw(){
  arena.draw(battle,state);setStatus();
}
function pause(){
  paused=true;cancelAnimationFrame(handle);prev=null;
  play.textContent=index>=lastTick?'Replay':index<0?'Play sequence':'Resume';
}
function frame(now){
  if(paused)return;
  const delta=Math.min(100,now-(prev??now));prev=now;acc+=delta*(half?.5:1);
  for(let loop=0;acc>=step&&loop<6&&index<lastTick;loop++){
    acc-=step;index++;arena.tick();state.frame++;battle.step(replayControls(index));
  }
  draw();
  if(index>=lastTick){pause();return}
  handle=requestAnimationFrame(frame);
}
play.addEventListener('click',()=>{
  if(!paused){pause();return;}
  if(index>=lastTick)reset();
  paused=false;play.textContent='Pause';handle=requestAnimationFrame(frame);
});
slow.addEventListener('click',()=>{half=!half;slow.setAttribute('aria-pressed',String(half));});
effects.addEventListener('click',()=>{effectsOn=!effectsOn;effectLabel();if(paused)draw();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
async function boot(){
  await Promise.allSettled([arena.threeReady,arena.portraits.decode(),...arena.bg.map(im=>im.decode()),document.fonts.ready]);
  const warming=arena.prewarm(1,2,stage);
  await Promise.resolve(warming??arena.three?.prewarm(1,2,stage)).catch(()=>{});
  const renderer=arena.three;
  if(renderer){
    const original=renderer.render.bind(renderer);
    renderer.render=(...args)=>{
      if(!effectsOn&&args[6])args[6]={...args[6],energy:0};return original(...args);
    };
  }
  const drawEffects=arena.drawEffects.bind(arena);
  arena.drawEffects=(...args)=>{if(effectsOn)drawEffects(...args);};
  reset();draw();play.disabled=false;slow.disabled=false;effects.disabled=false;
}
boot().catch(()=>{status.textContent='Could not prepare the replay. Try reloading.';});
