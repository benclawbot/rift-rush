import {roster,stages,modes,actions,actionNames,keyNames,icon} from './catalog.js';
import {Input} from './input.js';
import {AudioEngine,combatCue,soundPreferences} from './audio.js';
import {Combat} from './combat.js';
import {Arena} from './arena.js';
import {matchFrameStatus,footPlant} from './roster-frames.js';
import {TrainingLab,TrainingCombat} from './training.js';
import {MatchUI,MenuPreview,rendererLabel,spotlight} from './game-ui.js';

const $=s=>document.querySelector(s), game=$('#game'), screen=$('#screen'), footer=$('#footer'), utility=$('#utility');
const practiceStyle=document.createElement('style');
practiceStyle.textContent=`
@media(pointer:coarse) and (orientation:landscape) and (min-width:741px){
  #utility[data-practice-active]{flex-direction:column;align-items:flex-start;gap:.25rem}
}
@media(pointer:coarse) and (orientation:landscape) and (max-width:570px){
  #utility[data-practice-active] [data-do="pause"]{display:none}
}
#utility [data-do="stop-practice"]{width:auto;min-height:44px;padding:0 .9em;font-weight:700}
`;
document.head.append(practiceStyle);
const graphicsModes=['auto','low','medium','high','canvas'];
const graphicsNames=['Auto','Performance','Balanced','Detail','Canvas 2D'];
const defaults={difficulty:3,graphics:'auto',shake:!matchMedia('(prefers-reduced-motion: reduce)').matches,swap:false};
let prefs={...defaults};
try {prefs={...prefs,...JSON.parse(localStorage.getItem('rift-options'))}}catch{}
Object.assign(prefs,soundPreferences(prefs));
// Preserve the old combined switch on first load, then store both independently.
if(typeof prefs.rumble!=='boolean')prefs.rumble=!!prefs.shake;
if(![0,1,2,3].includes(prefs.difficulty))prefs.difficulty=defaults.difficulty;
if(!graphicsModes.includes(prefs.graphics))prefs.graphics=defaults.graphics;
const save=()=>{try{localStorage.setItem('rift-options',JSON.stringify(prefs))}catch{}};
const audio=new AudioEngine();
const sound=()=>{audio.volume(prefs.music/10,prefs.effects/10);audio.mute(prefs.muted);paintAudioStatus()};
audio.onStatusChange=paintAudioStatus;
const arena=new Arena($('#battle'));
const matchUI=new MatchUI(game);
const menuPreview=new MenuPreview();
const query=new URLSearchParams(location.search);
const queryGraphics=query.get('render')==='2d'?'canvas':['low','medium','high'].includes(query.get('quality'))?query.get('quality'):null;
let activeGraphics=queryGraphics??prefs.graphics;
if(!queryGraphics&&activeGraphics!=='auto')void arena.setGraphics?.(activeGraphics);
menuPreview.locked=activeGraphics==='canvas';
function selectGraphics(choice){
  activeGraphics=prefs.graphics=choice;save();
  menuPreview.locked=choice==='canvas';
  if(menuPreview.locked)menuPreview.stop();
  void arena.setGraphics?.(choice);
}

function paintRendererStatus(){
  const {renderer,rendererReason}=arena.canvas.dataset;
  const mode=renderer==='loading-3d'&&arena.three?'ready-3d':renderer;
  const status=rendererLabel(mode,rendererReason,arena.three?.quality);
  game.querySelectorAll('[data-renderer-status]').forEach(block=>{
    block.dataset.tone=status.tone;
    block.querySelector('strong').textContent=status.name;
    const detail=block.querySelector('span');
    if(detail)detail.textContent=status.detail;
  });
}
const soundLabels={
  muted:['Sound muted','Unmute sound'],
  locked:['Music on · starts on tap','Play now'],
  interrupted:['Sound interrupted','Retry sound'],
  starting:['Starting sound…','Retry sound'],
  running:['Sound ready','Mute sound'],
  unavailable:['Web Audio unavailable',''],
};
function paintAudioStatus(){
  const state=prefs.muted?'muted':(audio.getStatus?.()??'locked');
  const silent=(state==='running'||state==='locked')&&prefs.music===0&&prefs.effects===0;
  const [label,action]=silent?['Volume levels are 0%','Open audio settings']:
    state==='locked'&&prefs.music===0?['Music off','Start sound']:(soundLabels[state]??soundLabels.locked);
  game.querySelectorAll('[data-audio-status]').forEach(block=>{
    block.dataset.audioState=state;
    const desc=block.querySelector('[data-audio-label]');
    if(desc.textContent!==label)desc.textContent=label;
    const button=block.querySelector('button');
    button.hidden=!action;
    if(button.textContent!==action)button.textContent=action;
    button.dataset.do=silent?'sound-options':'sound-enable';
  });
}
const rendererStatus=(compact=false)=>'<div '+(compact?'':'id="renderer-status" ')+'class="renderer-status" data-renderer-status role="status" aria-label="Current graphics renderer">'+(compact?'':'<b>Graphics renderer</b>')+'<strong></strong>'+(compact?'':'<span></span>')+'</div>';
const audioStatus=()=>'<div class="audio-status" data-audio-status><span data-audio-label role="status"></span><button data-do="sound-enable" type="button">Play now</button></div>';
const systemStatus=()=>'<aside class="system-status" aria-label="Graphics and sound">'+rendererStatus()+audioStatus()+'</aside>';
function refreshSystem(){
  paintRendererStatus();paintAudioStatus();
}
function primeAudio(e){
  if(!e.isTrusted||e.repeat||prefs.muted||e.target?.closest?.('[data-do="sound-enable"],[data-do="sound-options"],[data-do="mute"]'))return;
  const state=audio.getStatus?.();
  if(state==='running'||state==='unavailable')return;
  void audio.unlock(e);
}
function toggleMute(e){
  prefs.muted=!prefs.muted;sound();save();buttons();
  if(!prefs.muted)void audio.unlock(e);
}
function requestAudio(e){
  if(prefs.muted||audio.getStatus?.()==='running'){toggleMute(e);return;}
  void audio.unlock(e);paintAudioStatus();
}
new MutationObserver(paintRendererStatus).observe(arena.canvas,{attributes:true,attributeFilter:['data-renderer','data-renderer-reason']});
void arena.threeReady?.then(paintRendererStatus);
function activateFocusedButton(event){
  // Space is a gameplay control; keep the existing in-match Enter shortcut.
  if(view==='fight'&&event.code!=='Enter')return false;
  const focused=document.activeElement;
  if(!focused?.matches('button:focus-visible')||!game.contains(focused))return false;
  focused.click();return true;
}
const input=new Input({
  onFocusedButton:activateFocusedButton,
  onNav:nav, onDevice:()=>{buttons();if(view==='guide')guideContent()},
  onChange:(pads,lost)=>{
    notice(lost?'Controller disconnected':(pads.length===1?'Controller connected':'Two controllers connected'));
    if(lost && view==='fight')pause();
    if(view==='mapping'&&lost)guide(2);
    else if(view==='guide')guideContent();
    buttons();
  },
  onMap:saved=>{
    if(input.learning){audio.sfx('move');mapContent();return;}
    if(saved)audio.sfx('confirm');
    guide(2);
    notice(saved?'Controller mapping saved':'Mapping active but not saved. Reload resets it.');
  }
});
const names=['arcade','versus','training','options'];
const difficulties=['Easy','Normal','Hard','Beginner'];
const difficultyOrder=[3,0,1,2];
const difficultyTips=['Slower reactions','Standard opponent','Fast counters and longer combos','Recommended for a first run'];
const cycleDifficulty=d=>difficultyOrder[(difficultyOrder.indexOf(prefs.difficulty)+d+4)%4];
function setDifficulty(id){
  if(!difficultyOrder.includes(id))return;
  prefs.difficulty=id;save();
  if(mode==='arcade'&&combat)combat.difficulty=id;
  const picker=$('[data-difficulty-picker]');
  if(picker){
    picker.querySelectorAll('[data-difficulty]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.difficulty)===id)));
    picker.querySelector('[data-difficulty-hint]').textContent=difficultyTips[id];
  }
}
const difficultyPicker=()=>'<fieldset class="arcade-difficulty" data-difficulty-picker><legend>CPU difficulty</legend><div aria-label="CPU difficulty">'+difficultyOrder.map(id=>'<button type="button" data-difficulty="'+id+'" aria-pressed="'+(id===prefs.difficulty)+'">'+difficulties[id]+'</button>').join('')+'</div><small data-difficulty-hint>'+difficultyTips[prefs.difficulty]+'</small></fieldset>';

const dummyModes=['stand','guard','cpu'];
const training=new TrainingLab();
let pausePanel='main';
let view='home',mode='arcade',cursor=0,choices=[],picked=[0,1],picking=0,stage=0,ladder=[],bout=0,
    combat=null,wins=[0,0],round=1,frame=0,finish=0,best=0,dummy=0,tab=0,returnTo='home',returnIndex=0,homeIndex=0;
let lastTime=0,elapsed=0,noticeTimer,matchLoad=0;
const padMode=()=>input.device==='pad' && !!input.pads.length;
const swap=()=>mode==='versus' && prefs.swap;
const actionLabel=i=>input.device==='touch'?actionNames[i]:padMode()?input.padLabel(i,input.forPlayer(0,swap())||input.pads[0]):keyNames[0][i];
const esc=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
function notice(message){
  clearTimeout(noticeTimer);$('#notice').textContent=message;$('#notice').classList.add('on');
  noticeTimer=setTimeout(()=>$('#notice').classList.remove('on'),2350);
}
function wipe(){
  const w=$('#wipe');w.classList.remove('show');void w.offsetWidth;w.classList.add('show');
}
function setView(next,at=0){
  if(next!==view && ['select','stage','fight','home'].includes(next) && !['pause','guide','mapping','options'].includes(view))wipe();
  view=game.dataset.screen=next;cursor=at;choices=[];input.clear();
  if(!['select','stage'].includes(view))menuPreview.stop();
  if(view!=='fight')matchUI.hide();
  const showArena=['pause','result','fight'].includes(view)||(['guide','mapping'].includes(view)&&returnTo==='pause');
  $('#battle').hidden=!showArena;$('#touch').hidden=next!=='fight';screen.innerHTML='';
  if(view==='home')audio.music('menu');
  if(view==='select'||view==='stage')audio.music('select');
  if(view==='fight')audio.music('arena'+stage);
  if(view==='result')audio.music('off');
  if(view==='pause')audio.volume(prefs.music/33,prefs.effects/10);else sound();
  buttons();
}
const cmd=(doWhat,label,mark,cl='')=>'<button data-do="'+doWhat+'" aria-label="'+label+'" title="'+label+'" class="util '+cl+'">'+icon(mark)+(cl?'<span>'+label+'</span>':'')+'</button>';
function buttons(){
  const pad=padMode(), full=!!document.fullscreenElement;
  const hint=(type,keys,text,act)=>'<button class="hint '+type+'" data-do="'+act+'"><span class="buttons">'+keys.map(k=>'<kbd>'+k+'</kbd>').join('')+'</span>'+text+'</button>';
  const horizontal=['stage','guide','select'].includes(view);
  let left='';
  const custom=pad&&input.maps[input.pads[0].id];
  if(view!=='mapping'){
    left+=hint('nav',pad?['D-pad']:horizontal?[icon('left'),icon('right')]:[icon('up'),icon('down')],view==='guide'?'Tabs':'Navigate','next');
    left+=hint('select',[pad?custom?input.padLabel(4):input.pads[0].mapping?'A':'B1':'Enter'],'Select','ok');
  }
  if(view!=='home')left+=hint('back',[pad&&view!=='mapping'?custom?input.padLabel(5):input.pads[0].mapping?'B':'B2':'Esc'],'Back','back');
  const tools=cmd('mute',prefs.muted?'Unmute (M)':'Mute (M)',prefs.muted?'muted':'sound')+(document.fullscreenEnabled?cmd('full',full?'Exit fullscreen (F)':'Fullscreen (F)',full?'exit':'full'):'');
  footer.hidden=view==='fight';
  footer.innerHTML='<div class="hints">'+left+'</div><div class="tools">'+(!['guide','mapping'].includes(view)?cmd('controls','Controls','pad','label'):'')+tools+'</div>';
  const practiceActive=view==='fight'&&mode==='training'&&training.mode!=='idle';
  utility.toggleAttribute('data-practice-active',practiceActive);
  const practiceAction=practiceActive
    ? '<button data-do="stop-practice" class="util">'+(training.mode==='recording'?'Stop REC':'Stop loop')+'</button>':'';
  utility.innerHTML=view==='fight'?cmd('pause','Pause','pause','pause')+practiceAction:'';
}
function active(n,sfx=true){
  if(!choices.length)return;
  n=(n+choices.length)%choices.length;
  if(n!==cursor && sfx)audio.sfx('move');
  cursor=n;
  screen.querySelectorAll('[data-i]').forEach(el=>{
    const hit=Number(el.dataset.i)===cursor;el.classList.toggle('active',hit);
    if(hit){el.setAttribute('aria-current','true');if(el.closest('.rows'))el.scrollIntoView({block:'nearest'})}
    else el.removeAttribute('aria-current');
  });
  if(view==='select'){
    const f=roster[cursor];$('.selection-info .text').innerHTML='<div class="tag" style="color:'+f.color+'">'+f.role+' &nbsp;/&nbsp; '+f.special+'</div><p>'+f.tip+'</p>';
    menuPreview.select($('[data-selection-preview]'),'fighter',cursor);
  }else if(view==='stage'){
    menuPreview.select($('[data-selection-preview]'),'stage',cursor);
  }
}
function home(){
  combat=null;training.clear();setView('home',homeIndex);
  choices=names.map((name,i)=>()=>{homeIndex=i;if(name==='options')options();else{mode=name;dummy=0;pick(0)}});
  screen.innerHTML='<img class="logo" src="assets/logo.webp" alt="Rift Rush" draggable="false"><nav class="home-menu" aria-label="Main menu">'+names.map((name,i)=>'<button class="home-item" data-i="'+i+'">'+icon(name)+'<span>'+name+'</span></button>').join('')+'</nav><aside class="home-system" aria-label="Graphics and sound">'+rendererStatus(true)+audioStatus()+'</aside>';
  active(cursor,false);refreshSystem();
}
function head(label,title){return '<header><div class="kicker">'+label+'</div><h1>'+title+'</h1></header>'}
function pick(player){
  picking=player;setView('select',picked[player]);
  choices=roster.map((_,id)=>()=>{
    picked[player]=id;
    if(mode==='arcade'){
      const pool=[0,1,2,3].filter(j=>j!==id);
      for(let k=2;k>0;k--){const j=Math.floor(Math.random()*(k+1));[pool[k],pool[j]]=[pool[j],pool[k]]}
      ladder=pool;bout=0;picked[1]=pool[0];stage=0;beginMatch();
    }else if(player===0){picked[1]=(id+1)%4;pick(1)}else stageSelect();
  });
  const who=player===0?'Player 1':mode==='training'?'Opponent':'Player 2';
  screen.innerHTML='<section class="panel selection-panel">'+head(modes[mode]+' &nbsp;/&nbsp; '+who,player===1&&mode==='training'?'Choose opponent':'Choose fighter')+
    '<div class="selection-workbench">'+spotlight('fighter')+'<div class="selection-controls"><div class="picks">'+roster.map((f,i)=>'<button class="pick" data-i="'+i+'" style="--accent:'+f.color+'"><span class="portrait" style="--x:'+(i%2*100)+'%;--y:'+(i>1?100:0)+'%"></span>'+
      (player===1&&picked[0]===i?'<span class="number locked">P1</span>':'')+'<span class="name">'+f.name+'</span></button>').join('')+
    '</div>'+(mode==='arcade'?difficultyPicker():'')+'<div class="selection-info"><div class="text"></div><button class="cta" data-do="ok">'+(mode==='arcade'?'Start arcade':'Confirm')+'</button></div></div></div></section>';
  active(cursor,false);
}
function stageSelect(){
  setView('stage',stage);
  if(picked.every(id=>Number.isInteger(id)&&roster[id]))void arena.prewarm?.(picked[0],picked[1],stage);
  choices=stages.map((s,i)=>()=>{stage=i;beginMatch()});
  screen.innerHTML='<section class="panel selection-panel stage-panel">'+head(modes[mode],'Choose stage')+'<div class="selection-workbench">'+spotlight('stage')+'<div class="selection-controls"><div class="picks stages">'+
    stages.map((name,i)=>'<button class="pick stage" style="--accent:#ff641a" data-i="'+i+'"><span class="stage-bg" style="background-image:url(assets/stage-previews/stage-'+i+'.webp),url(assets/arena'+i+'.webp)"></span><span class="name">'+name+'</span></button>').join('')+
    '</div><div class="selection-info"><h2>'+roster[picked[0]].name+' <span style="color:var(--orange)">vs</span> '+roster[picked[1]].name+'</h2><button class="cta" data-do="ok">Fight</button></div></div></div></section>';
  active(cursor,false);
}
function rows(label,title,items,extra='',shade=false){
  choices=items;
  screen.innerHTML='<section class="panel '+(shade?'shade':'')+'">'+head(label,title)+'<div class="rows scroll">'+items.map(([name,,value],i)=>'<button data-i="'+i+'" class="row">'+name+(value!==undefined?'<span class="value"><span data-step="-1">'+icon('left')+'</span>'+value+'<span data-step="1">'+icon('right')+'</span></span>':'')+'</button>').join('')+'</div>'+extra+'</section>';
  active(cursor,false);
}
function options(at=0){
  setView('options',at);
  const adjust=(name,fn)=>d=>{prefs[name]=fn(prefs[name],d);save();options(cursor)};
  const level=(v,d)=>Math.max(0,Math.min(10,v+d));
  rows('System','Options',[
    ['CPU difficulty',d=>{setDifficulty(cycleDifficulty(d));options(cursor)},difficulties[prefs.difficulty]],
    ['Music',adjust('music',level),prefs.music*10+'%'],
    ['Sound effects',adjust('effects',level),prefs.effects*10+'%'],
    ['Screen shake',adjust('shake',v=>!v),prefs.shake?'On':'Off'],
    ['Controller rumble',adjust('rumble',v=>!v),prefs.rumble?'On':'Off'],
    ['Graphics quality',d=>{selectGraphics(graphicsModes[((graphicsModes.indexOf(activeGraphics)<0?(d===1?-1:0):graphicsModes.indexOf(activeGraphics))+d+graphicsModes.length)%graphicsModes.length]);options(cursor)},graphicsNames[graphicsModes.indexOf(activeGraphics)]??'Balanced'],
    ['First stick in versus',adjust('swap',v=>!v),prefs.swap?'Player 2':'Player 1'],
    ['Controls & moves',()=>openGuide() ],
    ['Main menu',home],
  ],systemStatus());
  refreshSystem();
}
function openGuide(){
  if(view==='fight')pause();
  if(view==='mapping'||view==='guide')return;
  returnTo=view;returnIndex=cursor;guide(0);
}
function guide(t){
  tab=t;setView('guide');
  screen.innerHTML='<section class="panel guide '+(returnTo==='pause'?'shade':'')+'"><h1>Controls</h1><div class="tabs">'+
    ['Inputs','Combos','Controller'].map((s,i)=>'<button class="'+(i===tab?'active':'')+'" data-tab="'+i+'">'+s+'</button>').join('')+
    '</div><div class="scroll" id="guide-content"></div></section>';
  guideContent();
}
function guideContent(){
  if(view!=='guide')return;
  const container=$('#guide-content');
  if(tab===0){
    container.innerHTML='<div class="binding head"><span>Action</span><span>P1</span><span>P2</span><span>Stick</span></div>'+
      actions.map((a,i)=>'<div class="binding"><span>'+actionNames[i]+'</span><kbd>'+keyNames[0][i]+'</kbd><kbd>'+keyNames[1][i]+'</kbd><kbd>'+input.padLabel(i)+'</kbd></div>').join('')+
      '<p>Double-tap left or right to dash. Hold Guard and crouch to block low.</p>';
  }else if(tab===1){
    const route=(title,seq,caption)=>'<div class="combo"><h3>'+title+'</h3><div>'+seq.map(k=>'<kbd>'+k.split('+').map(n=>actionLabel(Number(n))).join(' + ')+'</kbd>').join(' › ')+'<p>'+caption+'</p></div></div>';
    container.innerHTML='<div class="combos">'+route('Rush chain',['4','5','6','7','10'],'Punch, kick, heavy, special, then super with a full meter. Press the next button as each hit lands.')+
    route('Air juggle',['3+6','2','5'],'Crouch and hit heavy, then jump as you connect. Catch them with a kick in the air.')+
    route('Low sweep',['3+5'],'Use a crouching kick to knock down an opponent who guards high.')+
    route('Throw',['9'],'Get close and throw to beat a guard. Throw at the same time to break a grab.')+
    roster.map(f=>'<div class="combo"><h3 style="color:'+f.color+'">'+f.name+'</h3><div>'+f.special+' <b> / </b> '+f.super+'<p>'+f.tip+'</p></div></div>').join('')+'</div>';
  }else{
    container.innerHTML='<h2>'+(input.pads.length?input.pads.length+' connected':'Connect your stick')+'</h2>'+
      '<p>Plug in a USB joystick or gamepad, then press a button. Use the stick or D-pad to move. Standard pads use A to select and B to go back.</p>'+
      (input.pads.length?'<div class="rows" style="max-width:100%;margin:auto">'+input.pads.map((p,i)=>'<button class="row" data-i="'+i+'">Map controller '+(i+1)+'<span class="value">'+(input.maps[p.id]?'Custom':'Default')+'</span></button>').join('')+
        '<button class="row" data-i="'+input.pads.length+'">Restore defaults</button></div><p>'+input.pads.map(p=>esc(p.id)).join(' · ')+'</p>':'')+
      '<p>In Options, assign the first controller to Player 2 for keyboard vs. stick. Two controllers work side by side. For smaller sticks, skip Throw or Super during mapping. Use Guard + Punch for Throw and Guard + Special for Super.</p><p><a href="assets/sfx/CREDITS.txt" target="_blank" rel="noopener">Audio credits</a></p>';
    choices=input.pads.map(p=>()=>{input.learning={seq:[],index:p.index};setView('mapping');mapContent()});
    if(input.pads.length)choices.push(()=>{
      input.maps={};
      const saved=input.persistMappings();
      guide(2);notice(saved?'Defaults restored':'Defaults active but not saved. Reload resets them.');
    });
    active(0,false);
  }
}
function mapContent(){
  const i=input.learning.seq.length;
  screen.innerHTML='<section class="panel shade">'+head('Button '+(i+1)+' of 8','Controller setup')+'<div class="map-prompt"><p class="note">Press a different button for each action</p><h2>'+actionNames[i+4]+'</h2><p class="note">After setup, Punch selects and Kick goes back.</p>'+(i>=5?'<button class="cta" data-do="skip">Skip button</button>':'')+'</div></section>';
}
function back(){
  if(view==='loading'){matchLoad++;home();return;}
  audio.sfx('back');
  switch(view){
    case 'home': break;
    case 'options': home();break;
    case 'select': picking?pick(0):home();break;
    case 'stage':pick(1);break;
    case 'mapping':input.learning=null;guide(2);break;
    case 'guide':
      if(returnTo==='options')options(returnIndex);
      else if(returnTo==='pause')pause(returnIndex);
      else if(returnTo==='select'){pick(picking);active(returnIndex,false)}
      else if(returnTo==='stage'){stageSelect();active(returnIndex,false)}
      else if(returnTo==='result')result(returnIndex);
      else home();
      break;
    case 'pause':if(pausePanel==='training')pause(1);else if(pausePanel==='audio')pause();else resume();break;
    case 'result':home();break;
  }
}
function perform(i=cursor,delta=1){
  const choice=choices[i];if(!choice)return;
  cursor=i;
  const row=Array.isArray(choice);
  audio.sfx(row && choice[2]!==undefined?'move':'confirm');
  if(row)choice[1](delta);else choice();
}
function nav(n,e){
  if(n==='mute'){toggleMute(e);return}
  if(n==='full'){fullscreen();return}
  if(n==='controls'){openGuide();return}
  if(view==='fight'){
    if(n==='stop-practice'&&mode==='training'){stopPractice();buttons();}
    else if(['pause','escape','start'].includes(n))pause();
    else if(n==='reset'&&mode==='training'){training.stop();startRound();}
    return;
  }
  if(['escape','back'].includes(n))return back();
  if(view==='pause'&&['pause','start'].includes(n))return resume();
  if(view==='mapping'){if(n==='skip'||n==='ok')input.learn(-1);return}
  if(n==='ok'||n==='start'){
    if(view==='guide'&&tab!==2){audio.sfx('move');guide(tab+1);return}
    if(view==='guide'&&!choices.length){guide(0);return}
    return perform();
  }
  if(!['left','right','up','down','next'].includes(n))return;
  const d=(n==='up'||n==='left')?-1:1;
  const side=n==='left'||n==='right';
  if(view==='guide'){
    if(side||n==='next'){audio.sfx('move');guide((tab+d+3)%3)}
    else if(tab===2&&choices.length)active(cursor+d);
    else $('#guide-content').scrollBy({top:d*130,behavior:'smooth'});
    return;
  }
  if(side && choices[cursor]?.[2]!==undefined)return perform(cursor,d);
  active(cursor+d);
}
async function fullscreen(){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await game.requestFullscreen()}catch{notice('Fullscreen is unavailable in this window')}
  buttons();
}
document.addEventListener('fullscreenchange',buttons);
for(const type of ['pointerdown','touchend','pointerup','click','keydown'])window.addEventListener(type,primeAudio,{capture:true,passive:true});
game.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||(!e.movementX&&!e.movementY))return;
  const el=e.target.closest('[data-i]');if(el)active(+el.dataset.i);
});
game.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  if(button.dataset.i!==undefined){
    const i=Number(button.dataset.i);
    if((view==='select'||view==='stage')&&i!==cursor){active(i);return;}
    const step=e.target.closest('[data-step]');perform(i,Number(step?.dataset.step)||1);
  }
  else if(button.dataset.difficulty!==undefined){setDifficulty(Number(button.dataset.difficulty));audio.sfx('move');}
  else if(button.dataset.do==='sound-enable')requestAudio(e);
  else if(button.dataset.do==='mute')toggleMute(e);
  else if(button.dataset.do==='sound-options'){
    if(view==='pause')pausedAudioOptions();else options(1);
  }
  else if(button.dataset.tab!==undefined){audio.sfx('move');guide(+button.dataset.tab)}
  else if(button.dataset.do)nav(button.dataset.do);
});

async function beginMatch(){
  const id=++matchLoad, fighters=picked.slice(), stageId=stage;
  wins=[0,0];round=1;best=0;
  const loading=arena.prewarm(fighters[0],fighters[1],stageId);
  const update=()=>{
    const meter=$('#fighter-load-meter'),label=$('#fighter-load-detail');
    if(!meter||!label)return;
    const p=matchFrameStatus(fighters);
    meter.max=Math.max(1,p.total);
    meter.value=Math.min(p.loaded,meter.max);
    const text='Animation sheets: '+p.loaded+' / '+p.total;
    if(label.textContent!==text)label.textContent=text;
  };
  const pending=!matchFrameStatus(fighters).done;
  let interval=0;
  if(pending){
    setView('loading');
    screen.innerHTML='<section class="panel"><header><div class="kicker">'+
      esc(roster[fighters[0]].name)+' vs '+esc(roster[fighters[1]].name)+
      '</div><h1>Loading fighters</h1></header><div class="fighter-load-box">'+
      '<progress id="fighter-load-meter" value="0" max="1" aria-label="Fighter animation sheets"></progress>'+
      '<p id="fighter-load-detail" role="status">Preparing frame packs…</p>'+
      '<button class="cta" data-do="back">Cancel</button></div></section>';
    update();interval=setInterval(update,130);
  }
  const results=await loading;
  if(interval)clearInterval(interval);
  if(id!==matchLoad||(pending&&view!=='loading'))return;
  if(!arena.portraits.complete)await Promise.race([arena.portraits.decode(),new Promise(resolve=>setTimeout(resolve,1100))]).catch(()=>{});
  if(id!==matchLoad||(pending&&view!=='loading'))return;
  startRound();
  if(results.some(ok=>!ok))notice('Animation pack unavailable · still art in use');
}
function startRound(){
  frame=mode==='training'?38:-84;finish=0;
  const Simulation=mode==='training'?TrainingCombat:Combat;
  combat=new Simulation({p1:picked[0],p2:picked[1],mode,difficulty:prefs.difficulty,bout:mode==='arcade'?bout:0,onEvent:onCombat});
  if(mode==='training')training.resetHistory();
  combat.dummy=dummyModes[dummy];
  arena.reset(stage);
  setView('fight');
  if(frame<0)audio.sfx('round',{round:round<=3?round:0});
  draw();
}
function onCombat(e){
  arena.effect(e);
  const cue=combatCue(e);
  audio.sfx(cue.name,cue.options);
  if(e.owner===0 && e.combo)best=Math.max(best,e.combo);
  if((e.type==='hit'||e.type==='throw')&&prefs.rumble){
    try{
      const pad=input.forPlayer(e.target,swap());
      if(e.target===0||mode==='versus')pad?.vibrationActuator?.playEffect?.('dual-rumble',{startDelay:0,duration:e.super?170:80,weakMagnitude:.3,strongMagnitude:e.super?.65:.26})?.catch(()=>{});
    }catch{}
  }
}
function step(){
  frame++;arena.tick();const inputs=input.sample(swap(),mode!=='versus');
  if(frame<0)return;
  if(frame===0)audio.sfx('fight');
  const before=combat.frame;
  if(mode==='training'){
    const was=training.mode;
    combat.stepPractice(training,inputs[0]);
    if(training.mode!==was){
      buttons();
      notice('Recording saved · eight seconds');
    }
  }else combat.step(inputs);
  if(combat.frame!==before&&!combat.hitstop&&combat.winner===null){
    for(const [slot,f] of combat.fighters.entries()){
      const x=footPlant(f);
      if(x!==null)audio.sfx('step',{slot,pan:Math.max(-.85,Math.min(.85,x/640-1))});
    }
  }
  if(combat.winner!==null){
    if(++finish===1 && combat.winner!==2)wins[combat.winner]++;
    if(finish>152){
      if(Math.max(...wins)>=2){
        audio.sfx(wins[0]===2||mode==='versus'?'victory':'lose');result();
      }else{round++;startRound()}
    }
  }
}
function draw(){
  const snapshot=mode==='training'?training.snapshot(combat):null;
  const hud=matchUI.update(combat,{round,training:snapshot,dummy:dummyModes[dummy],best,label:actionLabel,visible:view==='fight'});
  arena.draw(combat,{frame,finish,wins,round,stage,bout,mode,shake:prefs.shake,dummy:dummyModes[dummy],labels:[4,5,6,7,10].map(actionLabel),best,training:snapshot,...hud});
}
function pause(at=0){
  if(!combat)return;
  if(view==='fight')audio.sfx('pause');
  pausePanel='main';
  setView('pause',at);
  const opts=[['Resume',resume]];
  if(mode==='training')opts.push(['Training controls',()=>trainingMenu()]);
  if(mode==='arcade')opts.push(['CPU difficulty',d=>{setDifficulty(cycleDifficulty(d));pause(cursor)},difficulties[prefs.difficulty]]);
  opts.push(['Controls & moves',openGuide]);
  opts.push([mode==='training'?'Reset positions':'Restart match',()=>{training.stop();beginMatch()}],
    ['Change fighters',()=>{training.clear();pick(0)}],['Main menu',home]);
  rows(stages[stage],'Paused',opts,systemStatus(),true);refreshSystem();
}
function pausedAudioOptions(at=0){
  pausePanel='audio';setView('pause',at);
  const slider=(key,d)=>{prefs[key]=Math.max(0,Math.min(10,prefs[key]+d));audio.volume(prefs.music/33,prefs.effects/10);save();pausedAudioOptions(cursor)};
  rows('System','Audio',[
    ['Music',d=>slider('music',d),prefs.music*10+'%'],
    ['Sound effects',d=>slider('effects',d),prefs.effects*10+'%'],
    ['Back to pause',()=>pause()],
  ],systemStatus(),true);refreshSystem();
}
function stopPractice(){
  const recording=training.mode==='recording';
  training.stop();
  if(recording)notice(training.clip.length?'Dummy recording saved':'Stopped before any input was recorded');
  else notice('Dummy loop stopped');
}
function trainingMenu(at=0){
  pausePanel='training';
  setView('pause',at);
  const rec=training.mode==='recording',loop=training.mode==='loop';
  rows('Training','Practice setup',[
    ['Dummy behavior',d=>{dummy=(dummy+d+3)%3;combat.dummy=dummyModes[dummy];trainingMenu(cursor)},['Stand','Guard','CPU'][dummy]],
    [rec?'Stop recording':'Record dummy',()=>{
      if(rec){stopPractice();trainingMenu(cursor);return;}
      training.record();startRound();
      notice('Your controls move the dummy · stop to save');
    }],
    [loop?'Stop loop':'Play recording',()=>{
      if(loop){stopPractice();trainingMenu(cursor);return;}
      if(training.play()){resume();notice('Dummy replay loops until you stop it');}
      else notice('Record the dummy first');
    }],
    ['Input & frame HUD',()=>{training.hud=!training.hud;draw();trainingMenu(cursor)},training.hud?'On':'Off'],
    ['Back to pause',()=>pause(1)],
  ],'<p class="note">'+(training.clip.length ? (training.clip.length/60).toFixed(1)+' s recorded. Replaying uses the current position.' :
    'Record up to 8 seconds from reset positions using your normal controls.')+'</p>',true);
}
function resume(){setView('fight');elapsed=0;lastTime=performance.now()}
function result(at=0){
  setView('result',at);
  const winner=wins[0]>wins[1]?0:1, f=roster[picked[winner]];
  const cleared=mode==='arcade'&&winner===0&&bout===2;
  const next=mode==='arcade'&&winner===0&&!cleared;
  const title=cleared?'Arcade clear':mode==='versus'?'P'+(winner+1)+' · '+f.name+' wins':winner===0?'Victory':'Defeat';
  const opt=next?['Next fight',()=>{bout++;stage=bout;picked[1]=ladder[bout];beginMatch()}]:[mode==='versus'?'Rematch':cleared?'New run':'Retry',cleared?()=>pick(0):beginMatch];
  const label=(mode==='versus'?'Local versus':'Arcade '+(bout+1)+' / 3')+' &nbsp; · &nbsp; '+wins.join(' – ');
  rows(label,title,[opt,['Change fighters',()=>pick(0)],['Main menu',home]],'<p class="note">'+(next?'Up next · '+roster[ladder[bout+1]].name+' at '+stages[bout+1]:mode==='versus'?stages[stage]:'Best combo · '+best+' hits')+'</p>',true);
}
function render(time){
  const dt=Math.max(0,Math.min(100,time-lastTime));lastTime=time;
  input.poll();
  if(view==='fight'){
    elapsed+=dt;
    while(elapsed>=1000/60 && view==='fight'){elapsed-=1000/60;step()}
    if(view==='fight')draw();
  }else {
    elapsed=0;
    if(view==='select'||view==='stage')menuPreview.tick(time);
  }
  requestAnimationFrame(render);
}
window.addEventListener('blur',()=>{if(view==='fight')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden && view==='fight')pause()});
$('#embers').innerHTML=Array.from({length:39},()=>'<b style="left:'+Math.random()*99+'%;top:'+(15+Math.random()*104)+'%;--len:'+(2+Math.random()**3*16)+'px;--d:'+(3+Math.random()*6)+'s;--delay:-'+Math.random()*10+'s"></b>').join('');
const legacyArt=new URL(location.href);
if(legacyArt.searchParams.has('art')){
  legacyArt.searchParams.delete('art');
  history.replaceState(history.state,'',legacyArt.href);
}
sound();home();requestAnimationFrame(render);
