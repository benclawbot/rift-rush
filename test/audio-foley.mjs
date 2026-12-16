import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioEngine, combatCue} from '../dist/audio.js';

test('combat events distinguish counter, heavy, guard, super, and launch cues', () => {
  const event = {type: 'hit', x: 1280, damage: 17, combo: 2, counter: true, move: 'kick'};
  const counter = combatCue(event);
  assert.equal(counter.name, 'counter');
  assert.equal(counter.options.pan, 0.85);
  assert.equal(counter.options.combo, 2);
  assert.equal(counter.options.move, 'kick');
  assert.equal(counter.options.counter, true);
  assert.equal(combatCue({...event, super:true}).name, 'super-hit');
  assert.equal(combatCue({...event, counter:false}).name, 'heavy');
  assert.equal(combatCue({...event, counter:false, damage:3}).name, 'hit');
  for (const type of ['block','swing','land','clash','throwtech','dash','super']) {
    assert.equal(combatCue({type}).name, type);
  }
  assert.equal(combatCue({type:'timeout'}).name, 'ko');
});

function mixed(t) {
  const original = globalThis.document;
  globalThis.document = {hidden: false};
  t.after(() => { globalThis.document = original; });
  const mixer = new AudioEngine(), voices = [], automation = [], nodes = [];
  mixer.context = {currentTime:1, state:'running'};
  mixer.effectsBus = {};
  mixer.actionDuck = {gain:{
    cancelAndHoldAtTime(time) { automation.push(['hold',time]); },
    setTargetAtTime(value,time,constant) { automation.push(['target',value,time,constant]); },
  }};
  mixer.tone = (bus, t, length, opts) => voices.push({kind:'tone',t,length,...opts});
  mixer.noise = (bus, t, length, opts) => voices.push({kind:'noise',t,length,...opts});
  mixer.playSample = (name,t,gain,pan) => { voices.push({kind:'sample',name,t,gain,pan}); return {}; };
  mixer.track = {source:{stop() { assert.fail('effects must never stop the fight track'); }}};
  return {mixer,voices,automation,nodes};
}

test('a miss is air and cloth; a super release never replays a hit sample', t => {
  const {mixer,voices,automation} = mixed(t);
  mixer.samples.set('heavy-1',{});
  mixer.sfx('swing',{move:'kick'});
  assert.deepEqual(voices.map(v=>v.kind),['noise','noise']);
  assert.deepEqual(automation,[]);
  voices.length = 0;
  mixer.sfx('super');
  assert.ok(voices.some(v=>v.kind==='tone' && v.frequency<100));
  assert.ok(!voices.some(v=>v.kind==='sample'));
  assert.equal(automation.at(-2)[1],0.55);
  voices.length = 0;
  mixer.sfx('super-hit');
  assert.ok(voices.some(v=>v.kind==='sample' && v.name==='heavy-1'));
});

test('guard, heavy and counter differ in sound and preserve spatial pan', t => {
  const {mixer,voices,automation} = mixed(t);
  mixer.sfx('block',{pan:-0.7});
  assert.ok(voices.every(v=>v.pan===-0.7));
  assert.ok(voices.some(v=>v.kind==='tone'&&v.frequency>=1100));
  assert.ok(voices.some(v=>v.kind==='noise'&&v.frequency>2500));
  assert.equal(automation.length,0);
  voices.length = 0;
  mixer.sfx('heavy',{pan:0.6});
  assert.ok(voices.some(v=>v.kind==='tone'&&v.frequency<200));
  assert.deepEqual(automation.at(-2).slice(0,3),['target',0.83,1]);
  voices.length = 0;
  mixer.context.currentTime=1.007;
  mixer.sfx('counter',{pan:0.6});
  assert.ok(voices.some(v=>v.kind==='tone'&&v.frequency>2000&&v.pan===0.6));
  assert.deepEqual(automation.at(-2).slice(0,3),['target',0.72,1.007]);
  assert.equal(automation.at(-1)[1],1);
});

test('a rapid follow-up cannot unduck an active super or stop music', t => {
  const {mixer,automation} = mixed(t);
  mixer.sfx('super');
  const release = automation.at(-1)[2];
  mixer.context.currentTime = 1.035;
  mixer.sfx('heavy');
  assert.equal(automation.at(-2)[1],0.55);
  assert.equal(automation.at(-1)[2],release);
  mixer.context.currentTime = 1.42;
  mixer.sfx('heavy');
  assert.equal(automation.at(-2)[1],0.83);
  mixer.resetDucking();
  assert.equal(automation.at(-1)[1],1);
  assert.equal(mixer.impactDuckUntil,0);
});

test('landing texture varies by stage; muted, zero FX and hidden tabs stay quiet', t => {
  const {mixer,voices,automation} = mixed(t);
  for(const [index, grit] of [1160,690,2090].entries()) {
    mixer.scene='arena'+index;
    voices.length=0;
    mixer.sfx('land');
    assert.ok(voices.some(v=>v.kind==='noise'&&v.frequency===grit));
  }
  voices.length=0;
  mixer.mute = value => { mixer.muted = value; };
  mixer.mute(true);
  mixer.sfx('super');
  mixer.mute(false);
  mixer.effectsVolume=0;
  mixer.sfx('super');
  mixer.effectsVolume=1;
  document.hidden=true;
  mixer.sfx('super');
  assert.deepEqual(voices,[]);
  assert.deepEqual(automation,[]);
});

test('ambient bed is one stage-owned voice group and stops on exit', t => {
  const {mixer,nodes} = mixed(t);
  const param=()=>({value:1,setTargetAtTime(value){this.value=value;}});
  const node=kind=>{
    const n={
      kind,gain:param(),frequency:param(),Q:param(),playbackRate:param(),
      connect(dst){this.connectedTo=dst;},
      disconnect(){this.disconnected=true;},
      start(time){this.started=time;},
      stop(time){this.stopped=time;},
    };
    nodes.push(n);
    return n;
  };
  Object.assign(mixer.context,{
    createGain:()=>node('gain'),
    createBufferSource:()=>node('buffer'),
    createBiquadFilter:()=>node('filter'),
    createOscillator:()=>node('osc'),
  });
  mixer.noiseBuffer={duration:1};
  mixer.syncAmbience('arena0');
  const initial=mixer.ambience;
  assert.equal(initial.scene,'arena0');
  assert.equal(initial.wash.loop,true);
  assert.equal(initial.bus.connectedTo,mixer.effectsBus);
  mixer.syncAmbience('arena0');
  assert.equal(mixer.ambience,initial);
  mixer.syncAmbience('arena1');
  assert.equal(initial.wash.stopped,1.24);
  assert.equal(initial.lfo.stopped,1.24);
  assert.ok(initial.hums.every(([osc])=>osc.stopped===1.24));
  initial.wash.onended();
  assert.equal(initial.bus.disconnected,true);
  assert.equal(mixer.ambience.scene,'arena1');
  const shrine=mixer.ambience;
  mixer.stopAmbience(true);
  assert.equal(shrine.wash.stopped,1);
  assert.equal(shrine.bus.disconnected,true);
  assert.equal(mixer.ambience,null);
  assert.equal(nodes.filter(n=>n.kind==='buffer').length,2);
});

test('footfalls use the floor material, independent cadence caps, and never replay on resume',t=>{
  const {mixer,voices,automation}=mixed(t);
  const textures=new Set();
  for(const scene of ['arena0','arena1','arena2']){
    mixer.scene=scene;
    mixer.context.currentTime+=.2;
    voices.length=0;
    mixer.sfx('step',{slot:0,pan:-.76});
    mixer.sfx('step',{slot:0,pan:-.76});
    mixer.sfx('step',{slot:1,pan:.4});
    assert.deepEqual(voices.map(v=>v.kind),['tone','noise','tone','noise']);
    assert.deepEqual(voices.map(v=>v.pan),[-.76,-.76,.4,.4]);
    textures.add(voices[1].frequency);
  }
  assert.equal(textures.size,3);
  assert.equal(automation.length,0);
  mixer.resumePending=true;mixer.context.state='suspended';
  mixer.sfx('heavy');mixer.sfx('step');
  assert.equal(mixer.pendingEffect.name,'heavy');
});
