import test from 'node:test';
import assert from 'node:assert/strict';
import {newGauge,updateGauge} from '../dist/health-gauge.js';
import {Combat} from '../dist/combat.js';

test('health moves on the hit; only the echo lags, even during combos',()=>{
  const g=newGauge();
  updateGauge(g,78,12);
  assert.equal(g.hp,78);
  assert.equal(g.trail,100);
  updateGauge(g,78,19);
  assert.equal(g.trail,100);
  updateGauge(g,78,25);
  assert.ok(g.trail<100 && g.trail>78);
  const tail=g.trail;
  updateGauge(g,51,25);
  assert.equal(g.hp,51);
  assert.equal(g.trail,tail);
  for(let i=26;i<=55;i++){
    const before=g.trail;
    updateGauge(g,51,i);
    assert.ok(g.trail>=g.hp && g.trail<=before);
  }
  assert.equal(g.trail,g.hp);
});

test('gauge is independent of draw frequency, pause repaint and frame drops',()=>{
  const a=newGauge(),b=newGauge();
  for(let t=1;t<30;t++){
    const hp=t>=17?8:45;
    updateGauge(a,hp,t);
    if(t===1||t===17||t===29){
      updateGauge(b,hp,t);
      for(let i=0;i<25;i++)updateGauge(b,hp,t);
      assert.deepEqual(a,b);
    }
  }
  updateGauge(a,0,30);
  assert.equal(a.hp,0);
  updateGauge(a,0,300);
  assert.equal(a.trail,0);
});

test('reduced motion immediately clears running effects; recovery replaces damage',()=>{
  const g=newGauge();
  updateGauge(g,18,1);
  updateGauge(g,19.8,6);
  assert.equal(g.trail,19.8);
  assert.equal(g.heal,6);
  assert.equal(g.hit,-Infinity);
  updateGauge(g,10,7);
  updateGauge(g,10,8,true);
  assert.equal(g.trail,10);
  assert.equal(g.hit,-Infinity);
  assert.equal(g.heal,-Infinity);
  updateGauge(g,21,9,true);
  assert.equal(g.heal,-Infinity);
  updateGauge(g,21,10);
  assert.equal(g.trail,21);
  assert.equal(g.heal,-Infinity);
});

test('real training damage and fractional regeneration stay exact on both sides',()=>{
  const battle=new Combat({mode:'training',seed:16});
  const gauges=[newGauge(),newGauge()];
  battle.fighters[0].x=580;battle.fighters[1].x=686;
  let sawHit=false,sawHeal=false;
  for(let tick=1;tick<300;tick++){
    battle.step([{heavy:tick===1},{}]);
    for(let i=0;i<2;i++){
      const g=gauges[i],hp=battle.fighters[i].hp;
      updateGauge(g,hp,tick);
      assert.equal(g.hp,hp);
      if(i===0)assert.deepEqual(g,newGauge());
      if(g.hit===tick)sawHit=true;
      if(g.heal===tick)sawHeal=true;
    }
  }
  assert.ok(sawHit&&sawHeal);
  assert.equal(gauges[1].hp,100);
});
