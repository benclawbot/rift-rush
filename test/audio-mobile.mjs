import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioEngine,soundPreferences} from '../dist/audio.js';

const touch = (type, isTrusted=true) => ({type,isTrusted,pointerType:'touch'});
const audioParam=()=>({value:1,setTargetAtTime(v){this.value=v;},cancelScheduledValues(){}});
const node=()=>({gain:audioParam(),connect(dest){this.destination=dest;},disconnect(){this.destination=null;}});

function mobile(t) {
  const original={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch};
  const documentEvents=new Map(),windowEvents=new Map();
  globalThis.document={hidden:false,addEventListener:(name,fn)=>documentEvents.set(name,fn)};
  globalThis.window={addEventListener:(name,fn)=>windowEvents.set(name,fn)};
  const mixer=new AudioEngine(),states=[];
  mixer.onStatusChange=s=>states.push(s);
  t.after(()=>{
    mixer.stopTrack(true);
    Object.assign(globalThis,original);
  });
  return {mixer,states,documentEvents,windowEvents};
}

test('music defaults on at 50%; a saved zero or explicit mute is never treated as missing',()=>{
  assert.deepEqual(soundPreferences(),{music:5,effects:8,muted:false});
  assert.deepEqual(soundPreferences({music:0,effects:0,muted:true}),{music:0,effects:0,muted:true});
  assert.deepEqual(soundPreferences({music:null,effects:12}),{music:5,effects:8,muted:false});
  assert.equal(soundPreferences({music:3}).music,3);
});

test('an ordinary first tap starts the queued menu score once, while saved mute stays silent', async t=>{
  const {mixer}=mobile(t);
  let contexts=0;
  const beats=[];
  window.AudioContext=class {
    constructor(){contexts++;this.state='suspended';this.currentTime=0;}
    resume(){this.state='running';return Promise.resolve();}
    createGain(){return node();}
  };
  mixer.createMixer=()=>{mixer.musicBus=node();mixer.musicBus.gain.value=mixer.musicVolume;};
  mixer.loadSamples=async()=>{};
  mixer.playBeat=track=>beats.push(track.score);
  mixer.music('menu');
  assert.equal(mixer.musicVolume,.5);
  assert.equal(contexts,0);
  mixer.mute(soundPreferences({muted:true}).muted);
  assert.equal(await mixer.unlock(touch('pointerup')),false);
  assert.equal(contexts,0);
  assert.equal(beats.length,0);
  mixer.mute(false);
  assert.equal(await mixer.unlock(touch('pointerup')),true);
  const first=mixer.track;
  assert.equal(mixer.musicBus.gain.value,.5);
  assert.equal(beats.length,1);
  assert.equal(beats[0].bpm,115);
  assert.equal(await mixer.unlock(touch('click')),true);
  assert.equal(mixer.track,first);
  assert.equal(contexts,1);
  assert.equal(beats.length,1);
});

test('pre-activation touch down and scripted clicks cannot create a locked audio graph',async t=>{
  const {mixer,states}=mobile(t);
  let created=0,resumeCalls=0,primeStarts=0;
  window.webkitAudioContext=class {
    constructor(){ created++; this.state='suspended'; this.sampleRate=48000; this.destination={}; }
    resume(){ resumeCalls++;this.state='running';return Promise.resolve(); }
    createBuffer(){ return {} }
    createBufferSource(){ return {...node(),start(){primeStarts++;}}; }
  };
  mixer.createMixer=()=>{};
  mixer.loadSamples=async()=>{};
  mixer.startTrack=()=>{};
  assert.equal(mixer.getStatus(),'locked');
  assert.equal(await mixer.unlock(touch('pointerdown')),false);
  assert.equal(await mixer.unlock(touch('click',false)),false);
  assert.equal(created,0);
  assert.equal(await mixer.unlock(touch('touchend')),true);
  assert.equal(await mixer.unlock(touch('click')),true);
  assert.equal(created,1);
  assert.equal(resumeCalls,1);
  assert.equal(primeStarts,1);
  assert.equal(mixer.getStatus(),'running');
  assert.equal(states.at(-1),'running');
});

test('a trusted mobile release supersedes an unresolved automatic resume', async t=>{
  const {mixer}=mobile(t);
  let releaseOld,calls=0;
  mixer.startTrack=()=>{};
  const ctx=mixer.context={
    state:'suspended',
    resume(){
      if (++calls===1) return new Promise(resolve=>{releaseOld=resolve;});
      ctx.state='running';
      return Promise.resolve();
    },
  };
  const old=mixer.resume();
  assert.equal(mixer.getStatus(),'starting');
  assert.equal(await mixer.unlock(touch('pointerup')),true);
  assert.equal(calls,2);
  releaseOld();
  await old;
  assert.equal(mixer.getStatus(),'running');
});

test('rejecting an interrupted resume does not consume the next trusted tap',async t=>{
  const {mixer,states}=mobile(t);
  let calls=0;
  mixer.startTrack=()=>{};
  mixer.everRunning=true;
  const ctx=mixer.context={
    state:'interrupted',
    resume(){
      if (++calls===1) return Promise.reject(new Error('blocked'));
      ctx.state='running';
      return Promise.resolve();
    },
  };
  assert.equal(await mixer.unlock(touch('touchend')),false);
  assert.equal(mixer.getStatus(),'interrupted');
  assert.equal(await mixer.unlock(touch('touchend')),true);
  assert.equal(mixer.getStatus(),'running');
  assert.ok(states.includes('interrupted'));
});

test('a stalled arena decode starts its original fallback promptly',async t=>{
  const {mixer}=mobile(t);
  mixer.musicBus=node();
  mixer.context={state:'running',currentTime:1,createGain:node};
  const scores=[];
  mixer.playBeat=track=>scores.push(track.score);
  globalThis.fetch=()=>new Promise(()=>{});
  mixer.music('arena0');
  await new Promise(resolve=>setTimeout(resolve,330));
  assert.equal(scores.length,1);
  assert.ok(mixer.timer);
  assert.equal(mixer.track.source,undefined);
});

test('callback-only WebKit decoding is supported without changing the arena loop',async t=>{
  const {mixer}=mobile(t);
  let decoded=0,source;
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(64)});
  mixer.musicBus=node();
  mixer.context={
    state:'running',currentTime:3,createGain:node,
    createBufferSource(){
      return source={...node(),start(when,off){this.offset=off},stop(){}};
    },
    decodeAudioData(bytes,ok){
      ++decoded;
      queueMicrotask(()=>ok({duration:100}));
    },
  };
  mixer.music('arena1');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(decoded,1);
  assert.equal(source.loop,true);
  assert.equal(source.offset,.1);
  assert.equal(mixer.timer,null);
});

test('after a closed context, a real tap clears the dead track and rebuilds audio',async t=>{
  const {mixer}=mobile(t);
  const deadTrack=node();
  mixer.context={state:'closed',currentTime:3};
  mixer.track={bus:deadTrack,source:{stop(){}},origin:0,period:12};
  mixer.everRunning=true;
  let builds=0;
  mixer.createMixer=()=>{};
  mixer.loadSamples=async()=>{};
  mixer.startTrack=()=>{mixer.track={bus:node()};builds++;};
  window.AudioContext=class {
    constructor(){this.state='suspended';}
    resume(){this.state='running';return Promise.resolve();}
  };
  assert.equal(await mixer.unlock(touch('click')),true);
  assert.equal(builds,1);
  assert.notEqual(mixer.track.bus,deadTrack);
  assert.equal(deadTrack.destination,null);
});
