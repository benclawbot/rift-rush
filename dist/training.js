import {Combat} from './combat.js';

const KEYS=['left','right','up','down','punch','kick','heavy','special','guard','throw','super'];
const LABELS=['←','→','↑','↓','P','K','H','SP','G','TH','SA'];
const HISTORY_ROWS=6;
const bit=i=>1<<i;
const pack=input=>KEYS.reduce((n,key,i)=>input?.[key] ? n|bit(i) : n,0);

function mirror(mask) {
  return (mask&~3)|((mask&1)<<1)|((mask&2)>>1);
}
function unpack(mask) {
  const inputs={};
  for(let i=0;i<KEYS.length;i++)if(mask&bit(i))inputs[KEYS[i]]=true;
  return inputs;
}

export function moveTiming(combat, player=0){
  const action=combat?.fighters?.[player]?.action;
  if(!action)return {name:'',phase:'Ready',frame:0,duration:0,first:0,last:0,activeFrames:[]};
  const {name,frame,move}=action;
  const activeFrames=move.strikes.map(s=>s.frame);
  const first=activeFrames[0],last=activeFrames.at(-1);
  const phase=combat.hitstop?'Hit stop':frame<first?'Startup':
    activeFrames.includes(frame)?'Active':frame<last?'Between hits':'Recovery';
  const title=name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
  return {name:title,phase,frame,duration:move.duration,first,last,activeFrames};
}

// Advance only with the fight's fixed update clock. No requests or timers run
// behind the pause sheet, and no input (including Pause) can leak to the clip
// except the sampled combat buttons above.
export class TrainingLab {
  constructor({limit=480,preRoll=60}={}){
    this.limit=limit;
    this.preRoll=preRoll;
    this.hud=true;
    this.clear();
  }
  clear(){
    this.clip=[];
    this.mode='idle';
    this.countdown=0;
    this.cursor=0;
    this.resetHistory();
  }
  resetHistory(){this.history=[];this.lastMask=-1;}
  record(){
    this.clear();
    this.countdown=this.preRoll;
    this.mode='recording';
  }
  play(){
    if(!this.clip.length)return false;
    this.resetHistory();
    this.cursor=0;
    this.mode='loop';
    this.countdown=0;
    return true;
  }
  stop(){
    this.mode='idle';
    this.countdown=0;
    this.cursor=0;
    this.resetHistory();
  }
  log(mask) {
    if(mask===this.lastMask && this.history.length){
      this.history[0].frames=Math.min(999,this.history[0].frames+1);
      return;
    }
    this.lastMask=mask;
    // An idle line is useful once after releases, not on first opening.
    if(mask===0&&!this.history.length)return;
    const keys=LABELS.filter((_,i)=>mask&bit(i));
    this.history.unshift({keys,frames:1});
    if(this.history.length>HISTORY_ROWS)this.history.length=HISTORY_ROWS;
  }
  inputs(human, facing){
    const mask=pack(human);
    if(this.mode==='recording'){
      if(this.countdown>0){
        this.countdown--;
        return {player:{},dummy:{}};
      }
      // Store directions relative to the opponent. The same captured push
      // still takes a forward step after the fighters switch sides.
      this.clip.push(facing<0?mirror(mask):mask);
      this.log(mask);
      if(this.clip.length>=this.limit)this.stop();
      return {player:{},dummy:unpack(mask)};
    }
    this.log(mask);
    if(this.mode!=='loop')return {player:human};
    // One neutral tick re-arms held button edges before the clip repeats.
    if(this.cursor>=this.clip.length){
      this.cursor=0;
      return {player:human,dummy:{}};
    }
    const recorded=this.clip[this.cursor++];
    return {player:human,dummy:unpack(facing<0?mirror(recorded):recorded)};
  }
  snapshot(combat) {
    return {mode:this.mode,hud:this.hud,clipFrames:this.clip.length,countdown:this.countdown,
      limit:this.limit,remaining:this.limit-this.clip.length,history:this.hud?this.history:[],
      timing:this.hud?moveTiming(combat,this.mode==='recording'?1:0):null};
  }
}

// Training only, scoped to a single simulation tick. Arcade/versus use the
// original Combat class and the normal CPU routine stays the default here.
export class TrainingCombat extends Combat {
  stepPractice(lab,human){
    const frame=lab.inputs(human,this.fighters[1].facing);
    this.replayInput=frame.dummy;
    try {super.step([frame.player]);}
    finally {this.replayInput=undefined;}
  }
  cpuInput(){return this.replayInput ?? super.cpuInput();}
}
