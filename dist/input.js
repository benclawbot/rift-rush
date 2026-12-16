import {actions,keysets,padDefault,padNames,actionNames} from './catalog.js';

const empty = () => Object.fromEntries(actions.map(k=>[k,false]));
const axes=actions.slice(0,4);
const opposite={left:'right',right:'left',up:'down',down:'up'};
const primaryDevice=()=>window.matchMedia?.('(pointer: coarse)')?.matches?'touch':'keys';
const down = b => b?.pressed || b?.value > .5;
export function readPad(pad, mapping) {
  const v = empty();
  if (!pad) return v;
  actions.forEach((action,i)=>v[action] = !!down(pad.buttons[mapping?.[i] ?? padDefault[i]]));
  const [x=0,y=0] = pad.axes;
  v.left ||= x < -.42; v.right ||= x > .42; v.up ||= y < -.42; v.down ||= y > .42;
  // Common unstandardized USB arcade encoders expose the POV hat as axis 9.
  if (!pad.mapping && pad.axes.length >= 10) {
    const h = Math.round((pad.axes[9]+1)*3.5);
    if (h>=0 && h<8 && Math.abs(pad.axes[9] - (h / 3.5 - 1)) < .045) {
      v.up ||= [7,0,1].includes(h); v.right ||= [1,2,3].includes(h);
      v.down ||= [3,4,5].includes(h); v.left ||= [5,6,7].includes(h);
    }
  }
  // Five-button layouts can use guard as a modifier for throw and super.
  if (v.guard && v.punch && !pad.buttons[mapping?.[9] ?? padDefault[9]])v.throw=true;
  if (v.guard && v.special && !pad.buttons[mapping?.[10] ?? padDefault[10]])v.super=true;
  return v;
}
export class Input {
  constructor({onNav,onChange,onDevice,onMap,onFocusedButton}) {
    Object.assign(this,{onNav,onChange,onDevice,onMap,onFocusedButton});
    this.keys=new Set(); this.tap=new Set(); this.pads=[]; this.prev=new Map(); this.padTaps=new Map();
    this.touch=empty(); this.touchTap=empty(); this.device=primaryDevice();
    try {this.maps=JSON.parse(localStorage.getItem('rift-maps'))||{};} catch {this.maps={};}
    window.addEventListener('keydown', e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.code==='Tab')return;
      if([...keysets.flat(),'Enter','Backspace','KeyM','KeyF','KeyP','KeyC','KeyR','NumpadEnter'].includes(e.code))e.preventDefault();
      if(e.repeat)return;
      // Switching from a pad can redraw the footer and replace the focused node.
      // Resolve keyboard activation first, without leaking Space into the next round.
      if(['Enter','NumpadEnter','Space'].includes(e.code)&&this.onFocusedButton?.(e)){
        this.changeDevice('keys');return;
      }
      this.changeDevice('keys');this.keys.add(e.code);this.tap.add(e.code);
      const n={KeyW:'up',KeyA:'left',KeyS:'down',KeyD:'right',ArrowUp:'up',ArrowDown:'down',ArrowRight:'right',ArrowLeft:'left',Enter:'ok',NumpadEnter:'ok',Space:'ok',KeyJ:'ok',KeyK:'back',Escape:'escape',Backspace:'back',KeyM:'mute',KeyF:'full',KeyP:'pause',KeyC:'controls',KeyR:'reset'}[e.code];
      if(n)this.onNav(n,e);
    });
    window.addEventListener('keyup', e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>this.clear());
    // A rotated dock must never inherit a pointer from the previous layout.
    window.matchMedia?.('(orientation: portrait)')?.addEventListener?.('change',()=>this.clear());
    this.bindTouch();
  }
  changeDevice(next) {
    if (next!==this.device){this.device=next;this.onDevice(next);}
  }
  clear() {
    this.keys.clear();this.tap.clear();this.padTaps.clear();
    this.cancelTouch?.();this.touch=empty();this.touchTap=empty();
    document.querySelectorAll('#touch .pressed').forEach(el=>el.classList.remove('pressed'));
    document.querySelector('#knob').style.transform='';
  }
  poll() {
    let list;
    try {list=Array.from(navigator.getGamepads?.()||[]).filter(p=>p&&p.connected!==false).slice(0,2);}catch{list=[];}
    const old=this.pads;this.pads=list;
    if(old.map(p=>p.index).join()!==list.map(p=>p.index).join()){
      const lost=old.some(p=>!list.some(q=>q.index===p.index));
      if(!list.length && this.device==='pad')this.changeDevice(primaryDevice());
      for(const p of old)if(!list.some(q=>q.index===p.index))this.padTaps.delete(p.index);
      if(this.learning && lost)this.learning=null;
      this.onChange(list,lost);
    }
    const next=new Map();
    for(const p of list) {
      const prior=this.prev.get(p.index)||{buttons:[],state:{}};
      const state=readPad(p,this.maps[p.id]);
      const buttons=p.buttons.map(b=>!!down(b));
      next.set(p.index,{state,buttons});
      const btn=buttons.findIndex((v,i)=>v&&!prior.buttons[i]);
      if(this.learning) {
        if(btn!==-1 && this.learning.index===p.index){
          this.learn(btn);
        }
        continue;
      }
      const edge=k=>state[k]&&!prior.state[k];
      // Polls can outnumber simulation steps at 90/120 Hz. Hold a rising edge
      // until a step consumes it, even if the player already released the pad.
      const pressed=actions.filter(edge);
      if(pressed.length){
        const pending=this.padTaps.get(p.index)||new Set();
        for(const k of pressed)pending.add(k);
        this.padTaps.set(p.index,pending);
      }
      const direction=['up','down','left','right'].find(edge);
      const mapped=this.maps[p.id];
      const nav=direction || (edge('pause')?'start':btn===(mapped?.[4]??0)?'ok':btn===(mapped?.[5]??1)?'back':null);
      if(nav || btn>=0)this.changeDevice('pad');
      if(nav)this.onNav(nav);
    }
    this.prev=next;
  }
  persistMappings(){
    try{
      const value=Object.keys(this.maps).length?JSON.stringify(this.maps):null;
      if(value===null)localStorage.removeItem('rift-maps');
      else localStorage.setItem('rift-maps',value);
      return localStorage.getItem('rift-maps')===value;
    }catch{return false;}
  }
  learn(btn){
    const m=this.learning;
    if(!m || (btn<0 && m.seq.length<5) || (btn>=0 && m.seq.includes(btn)))return;
    m.seq.push(btn);
    const p=this.pads.find(p=>p.index===m.index);
    if(m.seq.length===8 && p){
      this.maps[p.id]=padDefault.slice(0,4).concat(m.seq);
      const saved=this.persistMappings();
      this.learning=null;
      this.onMap(saved);return;
    }
    this.onMap();
  }
  forPlayer(i,swap=false) {return this.pads[swap?1-i:i];}
  sample(swap,solo=false) {
    const result=[0,1].map(i=>{
      const p=this.forPlayer(i,swap);
      const out=readPad(p,this.maps[p?.id]);
      actions.forEach((key,j)=>{
        const code=keysets[i][j];
        out[key] ||= this.keys.has(code)||this.tap.has(code)||this.padTaps.get(p?.index)?.has(key)||(!i&&(this.touch[key]||this.touchTap[key]));
        if(solo && !i && j<4)out[key] ||= this.keys.has(keysets[1][j])||this.tap.has(keysets[1][j]);
      });
      return out;
    });
    this.tap.clear();this.padTaps.clear();this.touchTap=empty();this.consumeTouch?.();
    return result;
  }
  padLabel(i,p=this.pads[0]) {
    const n=this.maps[p?.id]?.[i]??padDefault[i];
    if(p && (n<0 || !p.buttons[n]) && i>=9){
      if(i===11)return 'Esc';
      return this.padLabel(8,p)+' + '+this.padLabel(i===10?7:4,p);
    }
    return p && !p.mapping && i>=4 ? 'B'+(n+1) : padNames[n]||'B'+(n+1);
  }
  bindTouch(){
    const root=document.querySelector('#touch');
    root.innerHTML='<div id="stick"><span id="knob"></span></div><div id="taps">'+[7,8,9,10,4,5,6].map(i=>'<button data-hit="'+actions[i]+'">'+actionNames[i]+'</button>').join('')+'</div>';
    const stick=document.querySelector('#stick'),knob=stick.firstElementChild;
    let active=null;
    let serial=0;
    const buttons=new Map();
    const capture=(el,id)=>{
      try{el.setPointerCapture(id)}catch{} // an already-ended pointer cannot be captured
    };
    const release=(el,id)=>{
      try{if(el.hasPointerCapture(id))el.releasePointerCapture(id)}catch{}
    };
    const steer=e=>{
      if(active!==e.pointerId)return;
      const b=stick.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*2-1,y=(e.clientY-b.top)/b.height*2-1;
      const distance=Math.max(1,Math.hypot(x,y));
      knob.style.transform='translate('+(x/distance*68)+'%,'+(y/distance*68)+'%)';
      const next={left:x/distance<-.32,right:x/distance>.32,up:y/distance<-.5,down:y/distance>.44};
      for(const k of axes)if(next[k]&&!this.touch[k]){
        this.touchTap[k]=true;
        this.touchTap[opposite[k]]=false;
      }
      Object.assign(this.touch,next);
    };
    function endStick(input,id,cancelled) {
      if(active!==id)return;
      active=null;
      knob.style.transform='';
      for(const k of axes){
        input.touch[k]=false;
        if(cancelled)input.touchTap[k]=false;
      }
      release(stick,id);
    }
    stick.onpointerdown=e=>{
      if(active!==null || e.button>0)return;
      this.changeDevice('touch');
      active=e.pointerId;capture(stick,active);steer(e);
    };
    stick.onpointermove=steer;
    stick.onpointerup=e=>endStick(this,e.pointerId,false);
    stick.onpointercancel=stick.onlostpointercapture=e=>endStick(this,e.pointerId,true);
    root.querySelectorAll('button').forEach(b=>{
      const k=b.dataset.hit;
      const held=new Map(),pending=new Set();
      buttons.set(b,{held,pending,k});
      b.onpointerdown=e=>{
        if(e.button>0 || held.has(e.pointerId))return;
        this.changeDevice('touch');
        const token=++serial;
        held.set(e.pointerId,token);pending.add(token);capture(b,e.pointerId);
        this.touch[k]=this.touchTap[k]=true;b.classList.add('pressed');
      };
      const finish=(e,cancelled)=>{
        const token=held.get(e.pointerId);
        if(token===undefined)return;
        held.delete(e.pointerId);
        if(cancelled)pending.delete(token);
        this.touch[k]=held.size>0;this.touchTap[k]=pending.size>0;
        b.classList.toggle('pressed',this.touch[k]);release(b,e.pointerId);
      };
      b.onpointerup=e=>finish(e,false);
      b.onpointercancel=b.onlostpointercapture=e=>finish(e,true);
    });
    this.consumeTouch=()=>{for(const {pending} of buttons.values())pending.clear()};
    this.cancelTouch=()=>{
      if(active!==null)endStick(this,active,true);
      for(const [b,{held,pending}] of buttons){
        const ids=[...held.keys()];
        held.clear();pending.clear();
        for(const id of ids)release(b,id);
      }
    };
  }
}
