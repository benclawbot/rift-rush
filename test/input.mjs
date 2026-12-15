import test from 'node:test';
import assert from 'node:assert/strict';
import {Input,readPad} from '../dist/input.js';
import {padDefault} from '../dist/catalog.js';
function stick(mapping='standard',count=16) {
  return {mapping,axes:[0,0],buttons:Array.from({length:count},()=>({pressed:false,value:0}))};
}
test('D-pad, analog dead zone, diagonals and triggers',()=>{
  const p=stick();p.axes=[.23,-.2];
  assert.equal(Object.values(readPad(p)).some(Boolean),false);
  p.buttons[14].pressed=true;p.buttons[12].pressed=true;
  assert.ok(readPad(p).left && readPad(p).up);
  p.axes=[.84,-.92];p.buttons[14].pressed=false;p.buttons[7].value=.61;
  const v=readPad(p);assert.ok(v.up && v.right && !v.left && v.super);
});
test('raw hat switch ignores centered and out-of-range axes',()=>{
  const p=stick('');p.axes=Array(10).fill(0);
  for(const n of [0,3.2857]){p.axes[9]=n;assert.equal(Object.values(readPad(p)).some(Boolean),false)}
  p.axes[9]=-.7142857;const v=readPad(p);
  assert.ok(v.right && v.up && !v.left && !v.down);
});
test('button learning, optional throw and super, swap and menu controls',()=>{
  const p=stick('',5);p.id='stick';p.index=0;
  const driver=Object.assign(Object.create(Input.prototype),{pads:[p],learning:{seq:[],index:0},maps:{},onMap:()=>{}});
  for(const i of [3,1,2,0,4,-1,-1,-1])driver.learn(i);
  assert.equal(driver.learning,null);
  assert.equal(driver.forPlayer(1,true),p);
  assert.equal(driver.padLabel(4),'B4');
  p.buttons[3].pressed=true;p.buttons[4].pressed=true;
  assert.equal(readPad(p,driver.maps.stick).throw,true);
  p.buttons[3].pressed=false;p.buttons[0].pressed=true;
  assert.equal(readPad(p,driver.maps.stick).super,true);
  assert.equal(driver.padLabel(10),'B5 + B1');
  assert.equal(driver.padLabel(11),'Esc');
});
test('all standard attacks resolve separately',()=>{
  for(const [i,name] of ['punch','kick','heavy','special','guard','throw','super','pause'].entries()){
    const p=stick();p.buttons[padDefault[4+i]].pressed=true;
    const held=Object.entries(readPad(p)).filter(([,v])=>v).map(([k])=>k);
    assert.deepEqual(held,[name]);
  }
});

function withDriver(run,coarse=true) {
  const old=['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  const element=()=>({
    captures:new Set(),style:{},
    classList:{add(){},remove(){},toggle(){}},
    setPointerCapture(id){this.captures.add(id)},
    hasPointerCapture(id){return this.captures.has(id)},
    releasePointerCapture(id){this.captures.delete(id)},
    getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
  });
  const joy=element(),knob=joy.firstElementChild=element();
  const names=['punch','kick','heavy','special','guard','throw','super'];
  const keys=Object.fromEntries(names.map(name=>[name,Object.assign(element(),{dataset:{hit:name}})]));
  const root={innerHTML:'',querySelectorAll:()=>Object.values(keys)};
  let pads=[];const media=new Map();
  Object.defineProperties(globalThis,{
    window:{configurable:true,value:{addEventListener(){},matchMedia:query=>({matches:coarse,addEventListener:(_,listener)=>media.set(query,listener)})}},
    document:{configurable:true,value:{
      querySelector:s=>({'#touch':root,'#stick':joy,'#knob':knob})[s],
      querySelectorAll:()=>[],
    }},
    navigator:{configurable:true,value:{getGamepads:()=>pads}},
  });
  const input=new Input({onNav(){},onChange(){},onDevice(){},onMap(){}});
  try{return run({input,joy,keys,pads:v=>{pads=v},rotate:()=>media.get('(orientation: portrait)')?.(),p:(pointerId,x=90,y=50)=>({pointerId,clientX:x,clientY:y,button:0})})}
  finally{
    for(const [name,descriptor] of old){
      if(descriptor)Object.defineProperty(globalThis,name,descriptor);
      else delete globalThis[name];
    }
  }
}

test('brief gamepad inputs survive extra render polls and are consumed only once',()=>{
  withDriver(({input,pads})=>{
    const pad=Object.assign(stick(),{id:'test-pad',index:3,connected:true});
    pads([pad]);input.poll();assert.equal(input.device,'touch');
    pad.buttons[2].pressed=true;pad.buttons[13].pressed=true;input.poll();
    pad.buttons[2].pressed=false;pad.buttons[13].pressed=false;input.poll();
    const [one,two]=input.sample(true);
    assert.equal(one.punch,false);
    assert.equal(two.punch,true);
    assert.equal(two.down,true);
    assert.equal(input.sample(true)[1].punch,false);
    pads([]);input.poll();assert.equal(input.device,'touch');
  });
});

test('clear and controller disconnect discard unconsumed gamepad presses',()=>{
  withDriver(({input,pads})=>{
    const pad=Object.assign(stick(),{id:'test-pad',index:3,connected:true});
    pads([pad]);input.poll();pad.buttons[2].pressed=true;input.poll();
    pad.buttons[2].pressed=false;input.poll();
    input.clear();assert.equal(input.sample()[0].punch,false);
    pad.buttons[2].pressed=true;input.poll();pads([]);input.poll();
    pad.buttons[2].pressed=false;pads([pad]);input.poll();
    assert.equal(input.sample()[0].punch,false);
  });
});

test('a quick touch attack or stick flick fires once even after normal pointer release',()=>{
  withDriver(({input,joy,keys,p})=>{
    const finger=p(1),weapon=p(2),attack=keys.heavy;
    joy.onpointerdown(finger);attack.onpointerdown(weapon);
    joy.onpointerup(finger);attack.onpointerup(weapon);
    // Native lostpointercapture normally follows pointerup and is a no-op now.
    joy.onlostpointercapture(finger);attack.onlostpointercapture(weapon);
    const pressed=input.sample()[0];
    assert.equal(pressed.right,true);assert.equal(pressed.heavy,true);
    const released=input.sample()[0];
    assert.equal(released.right,false);assert.equal(released.heavy,false);
  },false);
});

test('only the owning joystick pointer can steer; clear cancels its capture',()=>{
  withDriver(({input,joy,p})=>{
    const one=p(1),two=p(2,0);
    joy.onpointerdown(one);joy.onpointerdown(two);joy.onpointermove(two);
    assert.deepEqual([...joy.captures],[1]);
    assert.equal(input.sample()[0].right,true);
    assert.equal(input.sample()[0].left,false);
    input.clear();assert.equal(joy.captures.size,0);
    joy.onpointermove(one);assert.equal(input.sample()[0].right,false);
    joy.onpointerdown(two);joy.onlostpointercapture(one);
    assert.equal(input.sample()[0].left,true);
    joy.onpointercancel(two);assert.equal(input.sample()[0].left,false);
  });
});

test('separate fingers drive different controls or share an attack without losing the held input',()=>{
  withDriver(({input,joy,keys,p})=>{
    const one=p(1),two=p(2),three=p(3),four=p(4);
    joy.onpointerdown(one);keys.guard.onpointerdown(two);
    keys.heavy.onpointerdown(three);keys.heavy.onpointerdown(four);
    const first=input.sample()[0];
    assert.ok(first.right&&first.heavy&&first.guard);
    keys.heavy.onpointercancel(four);
    assert.equal(input.sample()[0].heavy,true);
    keys.heavy.onpointerup(three);
    assert.equal(input.sample()[0].heavy,false);
    assert.equal(input.sample()[0].guard,true);
    keys.guard.onlostpointercapture(two);
    assert.equal(input.sample()[0].guard,false);
  });
});

test('cancelled taps are discarded while another valid tap on the same button survives',()=>{
  withDriver(({input,keys,joy,p})=>{
    const one=p(1),two=p(2),three=p(3),attack=keys.punch;
    attack.onpointerdown(one);attack.onpointercancel(one);
    assert.equal(input.sample()[0].punch,false);
    joy.onpointerdown(three);joy.onpointercancel(three);
    assert.equal(input.sample()[0].right,false);
    attack.onpointerdown(one);attack.onpointerup(one);
    attack.onpointerdown(two);attack.onlostpointercapture(two);
    assert.equal(input.sample()[0].punch,true);
    attack.onpointerdown(two);input.clear();
    assert.equal(input.sample()[0].punch,false);
    assert.equal(attack.captures.size,0);
  });
});


test('rotation cancels pending commands and releases all old touch captures',()=>{
  withDriver(({input,keys,joy,rotate,p})=>{
    const axis=p(1),hit=p(2);
    joy.onpointerdown(axis);keys.special.onpointerdown(hit);
    rotate();
    assert.equal(joy.captures.size,0);
    assert.equal(keys.special.captures.size,0);
    joy.onpointermove(axis);
    const step=input.sample()[0];
    assert.equal(step.right,false);
    assert.equal(step.special,false);
  });
});
