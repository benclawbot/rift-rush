import {useBakedVesper,preloadBakedVesper,drawBakedMenu} from './vesper-baked.js';
import {roster,stages,actions,actionNames} from './catalog.js';

const clamp=(n)=>Math.max(0,Math.min(100,Number.isFinite(n)?n:0));
const title=s=>String(s??'').replace(/([A-Z])([A-Z][a-z])/g,'$1 $2').replace(/([a-z])([A-Z])/g,'$1 $2');
const reasonLabels={
  selected:'Requested 2D mode.', 'webgl2-unavailable':'This browser does not offer WebGL 2.',
  'renderer-load-error':'The 3D renderer could not load.', 'context-lost':'The browser interrupted the 3D graphics context.',
  'render-error':'The 3D view stopped and switched to Canvas.',
};
const practiceAliases={'←':'left','→':'right','↑':'up','↓':'down',P:'punch',K:'kick',H:'heavy',SP:'special',G:'guard',TH:'throw',SA:'super'};
const showMeter=(s)=>Math.round(clamp(s))+'%';
const clock=(time,training)=>training?'∞':String(Math.max(0,Math.floor(Number.isFinite(time)?time:0))).padStart(2,'0');

export function rendererLabel(renderer,reason='',quality=''){
  const tier=['low','medium','high'].includes(quality)?quality[0].toUpperCase()+quality.slice(1):'';
  if(renderer==='webgl3d')return {name:'WebGL 3D',detail:tier?tier+' profile':'Mesh fighters and 3D scenery',tone:'live'};
  if(renderer==='ready-3d')return {name:'WebGL 3D ready',detail:tier?tier+' profile · starts in a match':'Starts in a match.',tone:'live'};
  if(renderer==='loading-3d')return {name:'Checking graphics',detail:'The game will use Canvas if 3D is unavailable.',tone:'waiting'};
  if(renderer==='canvas-fallback')return {name:'Canvas compatibility',detail:reasonLabels[reason]||'WebGL 3D could not start or was interrupted.',tone:'fallback'};
  if(renderer==='canvas'||renderer==='canvas-2d')return {name:'Canvas',detail:reasonLabels[reason]||'2D renderer selected.',tone:'fallback'};
  return {name:'Canvas',detail:reasonLabels[reason]||'2D renderer selected.',tone:'fallback'};
}

export function hudModel(battle,{training=false,round=1}={}){
  return {
    timer:clock(battle?.time,training),round:training?'Practice':'Round '+round,
    danger:!training&&battle?.time<=10,
    sides:(battle?.fighters??[]).map((f,i)=>({
      name:roster[f.id]?.name||'Fighter '+(i+1),hp:clamp(f.hp),superMeter:clamp(f.meter),
      hpText:showMeter(f.hp),meterText:f.meter>=100?'Super ready':'Super '+showMeter(f.meter),
    })),
  };
}

export function practiceModel(snapshot,{dummy='stand',best=0,label}={}){
  const chosen=typeof label==='function'?label:(i)=>actionNames[i];
  const describe=key=>{const idx=actions.indexOf(practiceAliases[key]??key);return idx<0?title(key):chosen(idx)};
  const source=snapshot??{},phase=source.hud===false?null:source.timing;
  const status=source.mode==='recording'?(source.countdown>0?'Record in '+Math.ceil(source.countdown/60):'Recording · '+source.clipFrames+'f'):source.mode==='loop'?'Dummy loop · '+source.clipFrames+'f':'';
  const timing=phase?.name?title(phase.name)+' · '+title(phase.phase)+' '+phase.frame+'/'+phase.duration:(source.hud===false?'':'Try a move to see its timing');
  const history=source.hud===false?[]:(source.history??[]).slice(0,4).map(item=>{
    const keys=(item.keys??[]).map(describe).join(' + ');
    return (keys||'Neutral')+' · '+item.frames+'f';
  });
  return {status,timing,history,summary:'Dummy: '+title(dummy)+' · Best: '+Math.max(0,best),enabled:source.hud!==false||Boolean(status)};
}

function setText(node,text){if(node.textContent!==text)node.textContent=text;}
function setValue(el,value,label){
  if(el.getAttribute('aria-valuenow')!==String(value))el.setAttribute('aria-valuenow',String(value));
  if(el.getAttribute('aria-valuetext')!==label)el.setAttribute('aria-valuetext',label);
  const fill=el.firstElementChild, scale='scaleX('+(value/100)+')';
  if(fill.style.transform!==scale)fill.style.transform=scale;
}

export class MatchUI {
  constructor(game){
    this.game=game;
    this.touch=matchMedia('(pointer: coarse)');
    this.hud=document.createElement('section');
    this.hud.id='fight-hud';this.hud.setAttribute('aria-label','Match status');this.hud.hidden=true;
    this.hud.innerHTML=[0,1].map(i=>'<div class="fight-status-side fight-status-'+i+'"><div class="fight-fighter-line"><strong data-hud-name></strong><span data-hud-hp></span></div><div class="fight-health" role="meter" aria-label="Player '+(i+1)+' health" aria-valuemin="0" aria-valuemax="100"><i></i></div><div class="fight-super" role="meter" aria-label="Player '+(i+1)+' Super" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>'+(!i?'<div class="fight-clock"><strong data-hud-clock></strong><span data-hud-round></span></div>':'')).join('');
    this.practice=document.createElement('section');this.practice.id='practice-hud';this.practice.hidden=true;
    this.practice.setAttribute('aria-label','Training frame and input readout');
    this.practice.innerHTML='<div class="practice-info"><strong data-practice-status role="status"></strong><span data-practice-timing></span><small data-practice-summary></small></div><div class="practice-history" aria-label="Recent controls">'+Array.from({length:4},()=>'<span hidden></span>').join('')+'</div>';
    game.append(this.hud,this.practice);
    this.clock=this.hud.querySelector('[data-hud-clock]');
    this.round=this.hud.querySelector('[data-hud-round]');
    this.sides=[...this.hud.querySelectorAll('.fight-status-side')].map(el=>({
      name:el.querySelector('[data-hud-name]'),hp:el.querySelector('[data-hud-hp]'),
      meter:el.querySelector('.fight-health'),superMeter:el.querySelector('.fight-super'),
    }));
    this.practiceRows={
      timing:this.practice.querySelector('[data-practice-timing]'),
      summary:this.practice.querySelector('[data-practice-summary]'),
      status:this.practice.querySelector('[data-practice-status]'),
      items:[...this.practice.querySelectorAll('.practice-history span')],
    };
  }
  hide(){
    this.hud.hidden=this.practice.hidden=true;
    this.game.removeAttribute('data-match-dom');this.game.removeAttribute('data-practice-dom');
  }
  update(battle,{training=null,dummy,best,round,label,visible=true}={}){
    const mobileHUD=Boolean(visible&&this.touch.matches);
    const trainingDOM=Boolean(visible&&training);
    this.hud.hidden=!mobileHUD;
    this.game.toggleAttribute('data-match-dom',mobileHUD);
    if(mobileHUD){
      const model=hudModel(battle,{training:Boolean(training),round});
      setText(this.clock,model.timer);setText(this.round,model.round);
      this.clock.classList.toggle('danger',model.danger);
      model.sides.forEach((s,i)=>{
        const ui=this.sides[i];
        setText(ui.name,s.name);setText(ui.hp,s.hpText);
        setValue(ui.meter,s.hp,s.hpText);setValue(ui.superMeter,s.superMeter,s.meterText);
        ui.superMeter.classList.toggle('ready',s.superMeter>=100);
      });
    }
    const info=trainingDOM?practiceModel(training,{dummy,best,label}):null;
    this.practice.hidden=!info?.enabled;
    this.game.toggleAttribute('data-practice-dom',Boolean(info?.enabled));
    if(info?.enabled){
      setText(this.practiceRows.timing,info.timing);setText(this.practiceRows.summary,info.summary);
      if(this.practiceRows.status.textContent!==info.status){
        // Preserve the on-screen countdown without announcing every new frame.
        setText(this.practiceRows.status,info.status.replace(/ · \d+f$/,''));
      }
      this.practiceRows.items.forEach((el,i)=>{el.hidden=!info.history[i];if(info.history[i])setText(el,info.history[i]);});
    }
    return {mobileHUD,trainingDOM};
  }
}
export function spotlight(kind){
  const fighter=kind==='fighter';
  return '<figure class="select-spotlight '+kind+'" data-selection-preview="'+kind+'"><div class="spotlight-art"><canvas width="'+(fighter?300:576)+'" height="'+(fighter?300:324)+'" aria-hidden="true" hidden></canvas></div><figcaption><strong data-preview-title></strong><span data-preview-kind>'+ (fighter?'Roster art':'Stage artwork') +'</span></figcaption></figure>';
}

export class MenuPreview {
  constructor(){
    this.ticket=0;this.renderer=null;
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
    this.locked=new URLSearchParams(location.search).get('render')==='2d';
  }
  select(host,kind,id){
    if(!host)return;
    const title=kind==='fighter'?roster[id]?.name:stages[id];
    if(!title)return;
    setText(host.querySelector('[data-preview-title]'),title);
    const art=host.querySelector('.spotlight-art'),canvas=art.querySelector('canvas');
    if(kind==='fighter'){
      art.style.backgroundImage='url(assets/portraits.webp)';
      art.style.backgroundPosition=(id%2*100)+'% '+(id>1?100:0)+'%';
      host.style.setProperty('--preview-accent',roster[id].color);
    }else{
      art.style.backgroundImage='url(assets/stage-previews/stage-'+id+'.webp), url(assets/arena'+id+'.webp)';
      art.style.backgroundPosition='50% 50%';
    }
    if(this.host===host&&this.kind===kind&&this.id===id)return;
    this.host=host;this.kind=kind;this.id=id;
    this.active=null;canvas.hidden=true;
    setText(host.querySelector('[data-preview-kind]'),kind==='fighter'?'Roster art':'Stage artwork');
    const ticket=++this.ticket;
    if(kind==='fighter'&&id===1&&useBakedVesper()){
      this.renderer?.clear();const label=host.querySelector('[data-preview-kind]');
      setText(label,'Loading frames…');
      void preloadBakedVesper().then(ok=>{
        if(ticket!==this.ticket||!host.isConnected)return;
        if(!ok){setText(label,'Preview unavailable');return;}
        this.active={host,kind,canvas,baked:true,started:performance.now(),last:-Infinity};
        this.tick(this.active.started);
      });
      return;
    }
    if(this.locked)return;
    this.load??=import('./menu-preview3d.js');
    void this.load.then(async({Preview3D})=>{
      if(ticket!==this.ticket||!host.isConnected)return;
      this.renderer??=new Preview3D();
      const ok=await this.renderer.select({kind,id,canvas});
      if(ok&&ticket===this.ticket&&host.isConnected){this.active={host,kind,canvas};this.tick(performance.now());}
    }).catch(()=>{if(ticket===this.ticket)this.stop(false)});
  }
  tick(now){
    const a=this.active;
    if(!a||!a.host.isConnected||document.hidden)return;
    try{
      if(a.baked){
        if(this.reduced.matches&&a.last!==-Infinity||now-a.last<50)return;
        a.last=now;
        a.canvas.hidden=!drawBakedMenu(a.canvas.getContext('2d'),Math.max(0,now-a.started)/1000);
        setText(a.host.querySelector('[data-preview-kind]'),'Baked frames');
        return;
      }
      if(this.renderer.draw(now,this.reduced.matches)){
        a.canvas.hidden=false;
        setText(a.host.querySelector('[data-preview-kind]'),a.kind==='fighter'?'Animated 3D':'Live stage');
      }
    }catch{
      a.canvas.hidden=true;
      setText(a.host.querySelector('[data-preview-kind]'),a.kind==='fighter'?'Roster art':'Stage artwork');
      this.stop(false);
    }
  }
  stop(reset=true){
    ++this.ticket;
    this.renderer?.dispose();
    this.renderer=null;this.active=null;
    if(reset){this.host=null;this.kind=null;this.id=null;}
  }
}
