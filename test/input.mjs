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
