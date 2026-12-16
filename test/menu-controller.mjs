import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as catalog from '../dist/catalog.js';
import {soundPreferences} from '../dist/audio.js';

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const game=read('game.js');
const chunk=(start,end)=>{
  const a=game.indexOf(start),b=game.indexOf(end,a);
  assert.ok(a!==-1&&b>a,start);
  return game.slice(a,b);
};
const source=[
  read('input.js').replace(/^import .*$/gm,'').replaceAll('export ',''),
  'Input.prototype.bindTouch=function(){};',
  chunk('const graphicsModes=', 'const audio=new AudioEngine'),
  chunk('function activateFocusedButton(', 'function setDifficulty('),
  chunk('function options(', 'function openGuide('),
  chunk('function onCombat(', 'function step('),
  chunk('function draw(', 'function pause('),
  'this.ui={input,prefs,options,onCombat,draw};'
].join('\n');
const noop=()=>{};
function storage(){
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
}
function menu(localStorage=storage()){
  const handlers={},commands=[],notices=[],sounds=[],rumble=[],screens=[];
  const ctx={...catalog,soundPreferences,localStorage,view:'home',document:{},matchMedia:()=>({matches:false}),
    window:{addEventListener:(name,fn)=>handlers[name]=fn},game:{contains:()=>true},
    nav:cmd=>commands.push(cmd),buttons:()=>{ctx.document.activeElement=null;},
    guideContent:noop,guide:noop,mapContent:noop,notice:text=>notices.push(text),
    audio:{sfx:id=>sounds.push(id)},activeGraphics:'auto',cursor:0,home:noop,
    setView:noop,systemStatus:noop,refreshSystem:noop,rows:(_title,_header,items)=>ctx.items=items,
    arena:{effect:noop,draw:(_,state)=>screens.push(state.shake)},swap:()=>false,combatCue:()=>({}),
    mode:'arcade',matchUI:{update:()=>({})},combat:{},frame:0,finish:0,wins:[],round:1,
    stage:0,bout:0,dummy:0,dummyModes:[],best:0,actionLabel:noop};
  vm.runInNewContext(source,ctx);
  const {input}=ctx.ui;
  input.pads=[{id:'Arcade',index:0,vibrationActuator:{playEffect:name=>rumble.push(name)}}];
  function key(code,repeat=false){
    let prevented=false;
    handlers.keydown({code,repeat,preventDefault(){prevented=true;}});
    return prevented;
  }
  return {ctx,...ctx.ui,commands,notices,sounds,rumble,screens,key};
}

for(const code of ['Space','NumpadEnter','Enter'])test(code+' activates Tab-focused Options only once, ahead of redraw',()=>{
  const m=menu();m.input.device='pad';
  assert.equal(m.key('Tab'),false);
  let selected=0;
  m.ctx.document.activeElement={matches:selector=>selector==='button:focus-visible',click:()=>selected++};
  assert.equal(m.key(code),true);assert.equal(m.key(code,true),true);
  assert.equal(selected,1);assert.deepEqual(m.commands,[]);
  assert.equal(m.input.tap.has(code),false);
});
test('no focus keeps normal menu selection; in a match Space remains available',()=>{
  const m=menu();
  m.key('NumpadEnter');assert.deepEqual(m.commands,['ok']);
  m.ctx.view='fight';m.ctx.document.activeElement={matches:()=>true,click:()=>assert.fail('unintended click')};
  m.key('Space');assert.equal(m.input.tap.has('Space'),true);
});

function map(m){
  m.input.learning={index:0,seq:[]};
  for(const n of [5,3,0,4,7,8,10,11])m.input.learn(n);
  assert.equal(m.input.learning,null);
  assert.equal(m.input.maps.Arcade[4],5);
}
test('mapping survives a reload only after a verified write; defaults can be restored',()=>{
  const local=storage(),m=menu(local);map(m);
  assert.deepEqual(m.notices,['Controller mapping saved']);
  assert.equal(menu(local).input.maps.Arcade[4],5);
  m.input.maps={};assert.equal(m.input.persistMappings(),true);
  assert.equal(menu(local).input.maps.Arcade,undefined);
});
test('blocked and silently dropped mapping writes keep active controls without a success confirmation',()=>{
  for(const setItem of [()=>{throw Error('denied')},noop]){
    const m=menu({...storage(),setItem});map(m);
    assert.match(m.notices.at(-1),/not saved.*reload/i);
    assert.equal(m.sounds.includes('confirm'),false);
  }
});
test('a change to controller preferences keeps explicit mute and zero music after reload',()=>{
  const local=storage();
  const fresh=menu(local).prefs;
  assert.equal(fresh.music,5);
  assert.equal(fresh.muted,false);
  local.setItem('rift-options',JSON.stringify({music:0,muted:true,shake:false}));
  const m=menu(local);
  m.options();
  m.ctx.items.find(([name])=>name==='Controller rumble')[1](1);
  const saved=menu(local).prefs;
  assert.equal(saved.music,0);
  assert.equal(saved.muted,true);
  assert.equal(saved.rumble,true);
  assert.equal(saved.shake,false);
});
for(const shake of [true,false])for(const rumble of [true,false])test('shake '+shake+', rumble '+rumble+' persist and drive independent outputs',()=>{
  const local=storage();
  local.setItem('rift-options',JSON.stringify({shake:false}));
  const m=menu(local);
  assert.equal(m.prefs.rumble,false,'legacy opt-out remains off');
  m.options();
  const toggle=label=>m.ctx.items.find(([name])=>name===label)[1](1);
  if(shake)toggle('Screen shake');
  if(rumble)toggle('Controller rumble');
  const next=menu(local);
  next.onCombat({type:'hit',target:0});next.draw();
  assert.deepEqual(next.screens,[shake]);
  assert.deepEqual(next.rumble,rumble?['dual-rumble']:[]);
});
