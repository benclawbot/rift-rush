import assert from 'node:assert/strict';
import test from 'node:test';
import { Combat } from '../dist/combat.js';

function match(options = {}) {
  const events = [];
  const combat = new Combat({ mode: 'versus', seed: 18625, onEvent: (event) => events.push(event), ...options });
  return { combat, events, one: combat.fighters[0], two: combat.fighters[1] };
}

function tick(combat, frames, one = {}, two = {}) {
  for (let frame = 0; frame < frames; frame += 1) combat.step([one, two]);
}

function until(combat, predicate, max = 360, one = {}, two = {}) {
  for (let frame = 0; frame < max; frame += 1) {
    if (predicate()) return;
    combat.step([one, two]);
  }
  assert.ok(predicate(), `Condition did not occur within ${max} frames`);
}

function close({ one, two }, gap = 106) {
  one.x = 580;
  two.x = 580 + gap;
}

function hit(events, start = 0) {
  return events.slice(start).find((event) => event.type === 'hit' && event.owner === 0);
}

test('the basic chain accepts hitstop-buffered inputs for all four fighters', () => {
  const signatures = [
    ['riftBurst', 'riftStorm'], ['afterimage', 'neonCyclone'],
    ['faultLine', 'faultBreaker'], ['mirageStep', 'phantomRush'],
  ];
  for (const [p1, [special, superMove]] of signatures.entries()) {
    const state = match({ p1, mode: 'training' });
    const { combat, events, two } = state;
    close(state);
    tick(combat, 1, { punch: true });
    until(combat, () => hit(events));
    for (const button of ['kick', 'heavy', 'special']) {
      const start = events.length;
      tick(combat, 1, { [button]: true });
      until(combat, () => hit(events, start));
    }
    until(combat, () => combat.fighters[0].action?.resolvedAll);
    assert.ok(events.some((event) => event.type === 'special' && event.move === special));
    tick(combat, 1, { super: true });
    const start = events.length;
    until(combat, () => hit(events, start));
    assert.equal(hit(events, start).move, superMove);
    assert.ok(hit(events, start).combo >= 5, JSON.stringify(events));
    until(combat, () => combat.fighters[0].action?.resolvedAll);
    assert.ok(two.hp <= 68, `${superMove} left ${two.hp} HP`);
  }
});

test('uppercut jump-cancels into a true air juggle', () => {
  for (const p1 of [0, 1, 2, 3]) {
    const state = match({ p1 });
    const { combat, events, one, two } = state;
    close(state);
    tick(combat, 1, { down: true, heavy: true });
    until(combat, () => hit(events));
    assert.equal(hit(events).move, 'uppercut');
    assert.ok(hit(events).launch);
    tick(combat, 1, { up: true, kick: true, right: true });
    until(combat, () => events.some((event) => event.move === 'airKick' && event.type === 'hit'), 50, { right: true });
    assert.ok(one.y > 0 && two.y > 0);
    assert.equal(events.find((event) => event.move === 'airKick' && event.type === 'hit').combo, 2);
    until(combat, () => one.grounded && two.grounded, 100);
    assert.ok(events.some((event) => event.type === 'land' && event.owner === 0));
  }
});

test('guard blocks standing attacks and only low guard blocks sweeps', () => {
  for (const [attack, down, shouldBlock] of [
    [{ punch: true }, false, true], [{ punch: true }, true, true],
    [{ down: true, kick: true }, false, false], [{ down: true, kick: true }, true, true],
  ]) {
    const state = match();
    const { combat, events, two } = state;
    close(state);
    const defense = { guard: true, down };
    tick(combat, 1, attack, defense);
    tick(combat, 24, {}, defense);
    if (shouldBlock) {
      assert.equal(two.hp, 100);
      assert.ok(events.some((event) => event.type === 'block'));
    } else {
      assert.equal(two.pose, 'down');
      assert.ok(two.hp < 100);
    }
  }
});

test('jump-ins catch low guard and lose to standing guard', () => {
  for (const down of [false, true]) {
    const state = match();
    const { combat, events, two } = state;
    close(state, 122);
    const defense = { guard: true, down };
    tick(combat, 1, { up: true, kick: true }, defense);
    tick(combat, 24, {}, defense);
    assert.ok(events.some((event) => event.type === (down ? 'hit' : 'block') && event.move === 'airKick'));
    assert.equal(two.hp < 100, down);
  }
});

test('throws beat guard, exchange throws tech, and jump avoids a grab', () => {
  for (const [input, outcome] of [[{ guard: true }, 'throw'], [{ throw: true }, 'throwtech'], [{ up: true }, 'swing']]) {
    const state = match();
    const { combat, events, two } = state;
    close(state);
    tick(combat, 1, { throw: true }, input);
    tick(combat, 21, {}, input);
    assert.ok(events.some((event) => event.type === outcome));
    assert.equal(two.hp < 100, outcome === 'throw');
  }
});

test('dash requires a second tap and travels farther than walking', () => {
  const state = match();
  const { combat, events, one } = state;
  tick(combat, 1, { right: true });
  tick(combat, 2);
  tick(combat, 4, { right: true });
  assert.equal(one.pose, 'dash');
  assert.ok(one.x > 445);
  assert.equal(events.filter((event) => event.type === 'dash').length, 1);
});

test('Rift Burst hits across the stage and mirrors clash', () => {
  let state = match();
  tick(state.combat, 1, { special: true });
  until(state.combat, () => hit(state.events));
  const contact = hit(state.events);
  assert.ok(contact.projectile);
  assert.equal(contact.move, 'riftBurst');
  assert.ok(state.two.x > 880 || state.two.hp < 100);

  state = match({ p2: 0 });
  assert.equal(state.two.alt, true);
  tick(state.combat, 1, { special: true }, { special: true });
  until(state.combat, () => state.events.some((event) => event.type === 'clash'));
  assert.equal(state.combat.projectiles.length, 0);
  assert.equal(state.one.hp, 100);
  assert.equal(state.two.hp, 100);
});

test('Onyx can absorb one normal during Fault Line and still strike', () => {
  const state = match({ p1: 2 });
  const { combat, events, one } = state;
  close(state);
  tick(combat, 1, { special: true }, { punch: true });
  until(combat, () => hit(events));
  assert.ok(events.some((event) => event.type === 'hit' && event.owner === 1 && event.armored));
  assert.ok(one.hp < 100);
  assert.equal(hit(events).move, 'faultLine');
});

test('training replenishes health and meter without a round end', () => {
  const state = match({ mode: 'training' });
  const { combat, events, one, two } = state;
  close(state);
  combat.dummy = 'guard';
  tick(combat, 1, { super: true });
  until(combat, () => events.some((event) => event.type === 'block'));
  assert.equal(one.meter, 100);
  assert.ok(two.hp < 100);
  tick(combat, 6200);
  assert.equal(two.hp, 100);
  assert.equal(combat.time, 99);
  assert.equal(combat.winner, null);
});

test('timer decides a tie and knockouts produce savable victory poses', () => {
  let state = match();
  tick(state.combat, 99 * 60 - 1);
  assert.equal(state.combat.winner, null);
  tick(state.combat, 1);
  assert.equal(state.combat.time, 0);
  assert.equal(state.combat.winner, 2);
  assert.equal(state.events.at(-1).type, 'timeout');

  state = match();
  close(state);
  state.two.hp = 4;
  tick(state.combat, 1, { punch: true });
  until(state.combat, () => state.combat.winner !== null);
  assert.equal(state.combat.winner, 0);
  assert.equal(state.events.at(-1).type, 'ko');
  tick(state.combat, 100);
  assert.equal(state.one.pose, 'win');
  assert.equal(state.two.pose, 'down');
});

test('every difficulty can approach and finish against an idle opponent', () => {
  for (const difficulty of [0, 1, 2]) {
    for (const p2 of [0, 1, 2, 3]) {
      const state = match({ mode: 'arcade', p2, difficulty, seed: 17 + p2 });
      const { combat, events } = state;
      until(combat, () => combat.winner !== null, 1400);
      assert.equal(combat.winner, 1);
      assert.ok(events.some((event) => event.type === 'hit' && event.owner === 1));
      assert.ok(combat.time > 76);
    }
  }
});

test('seeded CPU opponents finish active bouts and use specials and defense', () => {
  let defense = 0;
  let specials = 0;
  let endedByKO = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const state = match({ p1: seed % 4, p2: (seed + 1) % 4, difficulty: seed % 3, seed, mode: 'arcade' });
    const { combat, events, one, two } = state;
    for (let frame = 0; frame < 6300 && combat.winner === null; frame += 1) {
      const threat = two.action && two.action.frame > 3 && two.action.frame < 24 && Math.abs(one.x - two.x) < 250;
      const input = threat && frame % 19 < 10 ? { guard: true } : { [one.x < two.x ? 'right' : 'left']: true };
      if (!input.guard && frame % 13 === 0) input[frame % 5 === 0 ? 'special' : frame % 3 === 0 ? 'kick' : 'punch'] = true;
      combat.step([input]);
      for (const fighter of [one, two]) {
        assert.ok(fighter.x >= 86 && fighter.x <= 1194);
        assert.ok(fighter.y >= 0);
        assert.ok(fighter.t >= 0 && fighter.t <= 1);
        assert.ok(fighter.hp >= 0 && fighter.hp <= 100);
        assert.ok(fighter.meter >= 0 && fighter.meter <= 100);
      }
    }
    assert.notEqual(combat.winner, null);
    defense += events.filter((event) => event.type === 'block' && event.owner === 0).length;
    specials += events.filter((event) => event.type === 'special' && event.owner === 1).length;
    endedByKO += Number(events.at(-1).type === 'ko');
  }
  assert.ok(defense > 5);
  assert.ok(specials > 10);
  assert.ok(endedByKO >= 18);
});

test('Rei crosses through a close opponent and strikes from the new side', () => {
  const state = match({ p1: 3 });
  const { combat, events, one, two } = state;
  close(state);
  tick(combat, 1, { special: true });
  until(combat, () => hit(events));
  assert.equal(hit(events).move, 'mirageStep');
  assert.ok(one.x > two.x);
  assert.equal(one.facing, -1);
  assert.equal(two.facing, 1);
});

test('a super pressed during the first hit completes a multi-hit cancel', () => {
  const state = match({ mode: 'training', p1: 1 });
  const { combat, events } = state;
  close(state);
  tick(combat, 1, { special: true });
  until(combat, () => hit(events));
  tick(combat, 1, { super: true });
  until(combat, () => events.some((event) => event.type === 'hit' && event.move === 'neonCyclone'));
  assert.equal(events.filter((event) => event.type === 'hit' && event.move === 'afterimage').length, 3);
});

test('both sides can trade on the same frame and score a double knockout', () => {
  const state = match({ p2: 0 });
  const { combat, events, one, two } = state;
  close(state);
  one.hp = 5;
  two.hp = 5;
  tick(combat, 1, { punch: true }, { punch: true });
  until(combat, () => combat.winner !== null);
  assert.equal(one.hp, 0);
  assert.equal(two.hp, 0);
  assert.equal(combat.winner, 2);
  assert.equal(events.filter((event) => event.type === 'hit').length, 2);
});

test('hard CPUs consistently beat easy CPUs across all fighter pairings', () => {
  let hardWins = 0;
  for (let seed = 1; seed <= 32; seed += 1) {
    const hardSide = match({
      mode: 'arcade', p1: seed % 4, p2: (seed + Math.floor(seed / 4)) % 4, difficulty: 2, seed: seed * 31,
    });
    const { combat, events, one, two } = hardSide;
    const easySide = new Combat({ difficulty: 0, seed: seed * 77 });
    // Mirror the same ring into the second CPU's point of view.
    easySide.fighters = [two, one];
    for (let frame = 0; frame < 2200 && combat.winner === null; frame += 1) {
      easySide.frame = combat.frame;
      easySide.hitstop = combat.hitstop;
      easySide.projectiles = combat.projectiles.map((projectile) => ({ ...projectile, owner: 1 - projectile.owner }));
      combat.step([easySide.cpuInput()]);
    }
    assert.equal(events.at(-1).type, 'ko');
    hardWins += Number(combat.winner === 1);
  }
  assert.ok(hardWins >= 24, `Hard won ${hardWins} of 32 bouts`);
});

test('fighters have distinct normal attack timing, reach and recovery',()=>{
  for(const name of ['punch','kick','heavy']){
    const data=[0,1,2,3].map(p1=>{
      const {combat,one}=match({p1});
      tick(combat,1,{[name]:true});
      const {move}=one.action,hit=move.strikes[0];
      assert.ok(hit.active>=2&&hit.frame+hit.active<move.duration);
      return [hit.frame,hit.reach+one.config.reach,move.duration].join('/');
    });
    assert.equal(new Set(data).size,4,name);
  }
});

test('late active contact emits one hit and one swing',()=>{
  const state=match();const {combat,one,two,events}=state;
  close(state,180);tick(combat,1,{punch:true});
  until(combat,()=>events.some(e=>e.type==='swing'));
  assert.equal(hit(events),undefined);
  assert.equal(events.find(e=>e.type==='swing').activeFrames,2);
  two.x=one.x+147;tick(combat,1);
  assert.equal(one.action.frame,9);
  assert.equal(hit(events)?.move,'punch');
  tick(combat,40);
  assert.equal(events.filter(e=>e.type==='hit').length,1);
  assert.equal(events.filter(e=>e.type==='swing').length,1);
});

test('block cancels follow authored routes, not rank; whiffs do not grant hit routes',()=>{
  for(const [gap,defense,button,expected] of [
    [106,{guard:true},'heavy','punch'],[106,{guard:true},'kick','kick'],
    [106,{guard:true},'super','punch'],[210,{},'special','punch'],
  ]){
    const state=match();const {combat,one,events}=state;
    one.meter=100;close(state,gap);tick(combat,1,{punch:true},defense);
    until(combat,()=>events.some(e=>e.type==='swing'),30,{},defense);
    tick(combat,1,{[button]:true},defense);tick(combat,4,{},defense);
    assert.equal(one.action.name,expected);
  }
});

test('a late queued normal starts after recovery, not as an expired cancel',()=>{
  const state=match();const {combat,one,events}=state;close(state);
  tick(combat,1,{punch:true});until(combat,()=>hit(events));
  until(combat,()=>one.action?.frame===16);
  tick(combat,1,{heavy:true});assert.equal(one.action.name,'punch');
  until(combat,()=>one.action?.name==='heavy');assert.equal(one.action.frame,0);
});

test('beginner opens with a warning, real attacks, and a learnable recovery gap',()=>{
  for(let p2=0;p2<4;p2++){
    const events=[];let c;
    c=new Combat({p2,difficulty:3,seed:29+p2,onEvent:e=>events.push({...e,tick:c.frame})});
    c.fighters[0].x=520;c.fighters[1].x=626;
    until(c,()=>events.filter(e=>e.type==='hit'&&e.owner===1).length>=2,470);
    const cue=events.find(e=>e.type==='telegraph');
    const swings=events.filter(e=>e.type==='swing'&&e.owner===1);
    assert.ok(cue.duration>=19);
    assert.ok(swings[0].tick-cue.tick>=cue.duration+6);
    assert.ok(swings[1].tick-swings[0].tick>=49);
    assert.ok(swings.every(s=>s.move==='punch'||s.move==='kick'));
    assert.ok(c.fighters[0].hp<100);
    until(c,()=>c.winner!==null,2400);
    assert.equal(c.winner,1);
  }
});

test('sparse approach-and-punch input can beat beginner across the roster',()=>{
  for(const p1 of [0,1,2,3])for(const p2 of [0,1,2,3])for(const bout of [0,2]){
    const c=new Combat({p1,p2,bout,difficulty:3,seed:89+91*bout+27*p1+74*p2});
    const [p,e]=c.fighters;
    for(let i=0;i<4000&&c.winner===null;i++){
      const toward=p.x<e.x?'right':'left';
      c.step([{[toward]:Math.abs(p.x-e.x)>131,punch:i%67===0}]);
    }
    assert.equal(c.winner,0,'beginner '+[p1,p2,bout]);
  }
});
