import test from 'node:test';
import assert from 'node:assert/strict';
import {contactCamera,contactGrade,contactStyle,contactImpulse} from '../dist/contact-presentation.js';
test('camera motion follows contact direction, settles, and respects reduced motion',()=>{
  const a=contactCamera(3,8,1), b=contactCamera(3,8,-1);
  assert.ok(a[0]>0); assert.equal(a[0],-b[0]);assert.equal(a[1],b[1]);
  assert.ok(Math.abs(contactCamera(12,8,1)[0])<Math.abs(a[0]));
  assert.deepEqual(contactCamera(14,8,1),[0,0]);assert.deepEqual(contactCamera(2,8,1,true),[0,0]);
});
test('hit light preserves texture; guard and heavy contact are distinct',()=>{
  assert.ok(contactGrade(5).brightness<1.25);assert.equal(contactGrade(0),null);assert.equal(contactGrade(5,true),null);
  assert.ok(contactStyle('hit',true).reach>contactStyle('block').reach);
  assert.ok(contactStyle('block').maximum<contactStyle('hit').maximum);
  assert.equal(contactStyle('hit',true,true).count,0);
});

test('powerful contacts kick more, even if an activation whiffs, but ordinary motion does not',()=>{
  assert.ok(contactImpulse({type:'super'})>0);
  assert.equal(contactImpulse({type:'special'}),0);
  assert.ok(contactImpulse({type:'hit',super:true})>contactImpulse({type:'hit',damage:14}));
  assert.ok(contactImpulse({type:'hit',damage:14})>contactImpulse({type:'hit',damage:6}));
  assert.ok(contactImpulse({type:'block',super:true})<contactImpulse({type:'hit',super:true}));
  assert.equal(contactImpulse({type:'land'}),0);
});
