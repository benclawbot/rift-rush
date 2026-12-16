const FLOOR = 607;
const LEFT = 86;
const RIGHT = 1194;
const ROUND_FRAMES = 99 * 60;
const GRAVITY = 0.82;
const INPUT_BUFFER = 10;
const DASH_WINDOW = 13;
const BUTTONS = ['throw', 'super', 'special', 'heavy', 'kick', 'punch'];
const COMBO_SCALING = [1, 0.9, 0.8, 0.7, 0.62, 0.55, 0.5, 0.46];

const FIGHTERS = [
  { speed: 6.5, jump: 16.7, reach: 0, power: 1, special: 'riftBurst', super: 'riftStorm' },
  { speed: 7.2, jump: 17.2, reach: 7, power: 0.97, special: 'afterimage', super: 'neonCyclone' },
  { speed: 5.6, jump: 15.7, reach: 13, power: 1.13, special: 'faultLine', super: 'faultBreaker' },
  { speed: 7.8, jump: 18.2, reach: -5, power: 0.94, special: 'mirageStep', super: 'phantomRush' },
];

function strike(frame, damage, reach, height, options = {}) {
  return { frame, damage, reach, height, stun: 20, push: 3, stop: 5, ...options };
}

const MOVES = {
  punch: {
    pose: 'punch', duration: 20, rank: 1,
    strikes: [strike(8, 5, 157, [68, 172], { stun: 18, stop: 4 })],
  },
  kick: {
    pose: 'kick', duration: 26, rank: 2, drive: [3, 12, 1.8],
    strikes: [strike(10, 7, 190, [48, 172], { stun: 24, stop: 5 })],
  },
  heavy: {
    pose: 'heavy', duration: 34, rank: 3, drive: [5, 15, 2.7],
    strikes: [strike(14, 11, 202, [54, 214], { stun: 31, push: 5, stop: 8 })],
  },
  sweep: {
    pose: 'sweep', duration: 32, rank: 3, drive: [4, 15, 2.2],
    strikes: [strike(13, 8, 199, [0, 65], { low: true, knockdown: true, push: 6, stop: 7 })],
  },
  uppercut: {
    pose: 'uppercut', duration: 32, rank: 3, drive: [5, 14, 1.8],
    strikes: [strike(12, 9, 160, [52, 320], { launch: 15.4, stun: 40, push: 1.6, stop: 7 })],
  },
  airPunch: {
    pose: 'airkick', duration: 19, rank: 1, air: true,
    strikes: [strike(7, 5, 150, [-51, 95], { overhead: true, stun: 21, push: 2 })],
  },
  airKick: {
    pose: 'airkick', duration: 24, rank: 2, air: true,
    strikes: [strike(9, 8, 181, [-61, 96], { overhead: true, stun: 26, push: 3.4, stop: 6 })],
  },
  airHeavy: {
    pose: 'airkick', duration: 29, rank: 3, air: true,
    strikes: [strike(11, 11, 187, [-82, 86], { overhead: true, knockdown: true, push: 5, stop: 7 })],
  },
  throw: {
    pose: 'throw', duration: 28, rank: 0,
    strikes: [strike(9, 13, 130, [0, 215], { throw: true, knockdown: true, push: 10, stop: 9 })],
  },
  riftBurst: {
    pose: 'special', duration: 37, rank: 4, air: true, projectile: 14,
    strikes: [strike(14, 12, 0, [-42, 42], { stun: 30, push: 5, stop: 7, chip: 2 })],
  },
  afterimage: {
    pose: 'special', duration: 37, rank: 4, air: true, drive: [2, 23, 3.6],
    strikes: [
      strike(11, 5, 183, [-32, 154], { stun: 22, push: 1, stop: 4, chip: 1 }),
      strike(17, 5, 195, [-34, 182], { stun: 22, push: 1, stop: 4, chip: 1 }),
      strike(24, 8, 205, [-43, 211], { stun: 31, launch: 10, push: 4, stop: 7, chip: 1 }),
    ],
  },
  faultLine: {
    pose: 'special', duration: 41, rank: 4, armor: [4, 18], drive: [3, 19, 7],
    strikes: [strike(17, 15, 166, [31, 209], { stun: 31, launch: 8.8, push: 7, stop: 9, chip: 3 })],
  },
  mirageStep: {
    pose: 'special', duration: 36, rank: 4, air: true, phase: [2, 13], drive: [2, 13, 13.4],
    strikes: [strike(15, 12, 182, [-64, 205], { stun: 29, launch: 8, push: 2, stop: 7, chip: 2 })],
  },
  riftStorm: {
    pose: 'super', duration: 51, rank: 5, air: true, projectile: 19,
    strikes: [strike(19, 29, 0, [-110, 121], { stun: 41, knockdown: true, push: 11, stop: 13, chip: 6 })],
  },
  neonCyclone: {
    pose: 'super', duration: 49, rank: 5, air: true, drive: [4, 31, 5.7],
    strikes: [
      strike(16, 8, 207, [-56, 247], { stun: 26, push: 1, stop: 5, chip: 2 }),
      strike(21, 7, 215, [-56, 252], { stun: 26, push: 1, stop: 5, chip: 2 }),
      strike(26, 7, 215, [-56, 252], { stun: 26, push: 1, stop: 5, chip: 2 }),
      strike(32, 13, 226, [-70, 268], { knockdown: true, push: 10, stop: 12, chip: 2 }),
    ],
  },
  faultBreaker: {
    pose: 'super', duration: 51, rank: 5, armor: [4, 22], drive: [5, 21, 5.8],
    strikes: [strike(21, 33, 242, [0, 267], { knockdown: true, push: 13, stop: 14, chip: 7 })],
  },
  phantomRush: {
    pose: 'super', duration: 48, rank: 5, air: true, phase: [3, 14], drive: [3, 14, 17],
    strikes: [
      strike(17, 10, 226, [-82, 238], { stun: 29, push: 1, stop: 6, chip: 2 }),
      strike(23, 9, 236, [-82, 249], { stun: 29, push: 1, stop: 6, chip: 2 }),
      strike(30, 14, 236, [-94, 260], { knockdown: true, push: 10, stop: 12, chip: 3 }),
    ],
  },
};

// Character-specific normals: [startup, duration, reach, stun, drive speed?].
const NORMAL_TUNING = [
  {},
  {punch:[7,19,150,19],kick:[9,25,195,26,2],heavy:[14,33,192,30],sweep:[12,30,205,20],uppercut:[11,31,154,39]},
  {punch:[9,22,152,21],kick:[11,29,177,27,1.65],heavy:[16,38,207,35,2.9],sweep:[15,36,197,20],uppercut:[13,35,162,42]},
  {punch:[6,17,146,17],kick:[9,23,177,23,2.3],heavy:[12,31,191,29,2.2],sweep:[11,29,182,20],uppercut:[10,29,156,38]},
];
const ACTIVE_FRAMES={punch:2,kick:3,heavy:3,sweep:3,uppercut:2,airPunch:2,airKick:3,airHeavy:3};
const FIGHTER_MOVES=NORMAL_TUNING.map(tuning=>{
  const result={};
  for(const [name,active] of Object.entries(ACTIVE_FRAMES)){
    const base=MOVES[name],hit=base.strikes[0];
    const [frame,duration,reach,stun,driveSpeed]=tuning[name]||[hit.frame,base.duration,hit.reach,hit.stun];
    result[name]={...base,duration,...(driveSpeed===undefined?{}:{drive:[base.drive[0],base.drive[1],driveSpeed]}),
      strikes:[{...hit,frame,active,reach,stun}]};
  }
  return result;
});
export function getMoveData(id,name){
  const config=FIGHTERS[id]||FIGHTERS[0], slot=name==='special'||name==='super'?config[name]:name;
  return FIGHTER_MOVES[id]?.[slot]||MOVES[slot];
}
const CANCEL={
  punch:{hit:['kick','heavy','uppercut','special','super'],block:['kick','special'],after:7},
  kick:{hit:['heavy','uppercut','special','super'],block:['special'],after:8},
  heavy:{hit:['special','super'],block:['special'],after:9},
  sweep:{hit:[],block:[],after:0},
  uppercut:{hit:['special','super','jump'],block:[],after:8},
  airPunch:{hit:['airKick','airHeavy','special','super'],block:[],after:6},
  airKick:{hit:['airHeavy','special','super'],block:[],after:6},
  airHeavy:{hit:['super'],block:[],after:6},
  special:{hit:['super'],block:[],after:10,finisher:true},
};
function cancelRoute(fighter,destination){
  const a=fighter.action;
  if(!a)return false;
  const policy=CANCEL[a.name===fighter.config.special?'special':a.name];
  if(!policy||(policy.finisher&&!a.resolvedAll))return false;
  const last=a.move.strikes.at(-1), opened=policy.finisher?last.frame:(a.contactFrame??last.frame);
  if(a.frame<opened||a.frame-opened>policy.after)return false;
  return (a.connected&&policy.hit.includes(destination))||(a.blocked&&!a.connected&&policy.block.includes(destination));
}

export const BEGINNER_DIFFICULTY=3;
const PRACTICE_AI={
  // Warning before attack animation, then a pause after authored recovery.
  introduction:{warning:19,warningJitter:9,rest:31,restJitter:13,guard:.045,wait:.10,heavy:0},
  beginner:{warning:15,warningJitter:8,rest:26,restJitter:11,guard:.075,wait:.09,heavy:.06},
  easy:{warning:6,warningJitter:7,rest:10,restJitter:11,guard:.17,wait:.06,heavy:.26},
};

const AI_LEVELS = [
  { delay: 18, jitter: 12, guard: 0.27, combo: 0.38, jump: 0.12, dash: 0.08 },
  { delay: 12, jitter: 8, guard: 0.53, combo: 0.72, jump: 0.19, dash: 0.14 },
  { delay: 7, jitter: 7, guard: 0.73, combo: 0.9, jump: 0.23, dash: 0.2 },
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const direction = (delta) => delta < 0 ? -1 : 1;
const inFrames = (frame, range) => range && frame >= range[0] && frame <= range[1];

function attackProgress({ frame, move }) {
  const { strikes, duration } = move;
  if (strikes.length === 1) return frame / duration;
  const first = strikes[0].frame;
  if (frame <= first) return (frame / first) * 0.4;
  for (let index = 1; index < strikes.length; index += 1) {
    const start = strikes[index - 1].frame;
    const end = strikes[index].frame;
    if (frame > end) continue;
    const beat = (frame - start) / (end - start);
    if (beat < 0.3) return 0.4 + beat * 0.77;
    if (beat < 0.65) return 0.63 - (beat - 0.3) * 1.26;
    return 0.19 + (beat - 0.65) * 0.6;
  }
  const last = strikes[strikes.length - 1].frame;
  return 0.4 + ((frame - last) / (duration - last)) * 0.6;
}

function createFighter(id, index, mirror) {
  const config = FIGHTERS[id];
  return {
    id, alt: index === 1 && mirror, x: index === 0 ? 400 : 880, y: 0,
    vx: 0, facing: index === 0 ? 1 : -1, pose: 'idle', t: 0, grounded: true,
    hp: 100, meter: 0, combo: 0, bestCombo: 0, config,
    vy: 0, slide: 0, action: null, dash: null, reaction: null, guard: null,
    lastInput: {}, command: null, jumpBuffer: -Infinity, dashBuffer: null,
    leftTap: -Infinity, rightTap: -Infinity, comboUntil: 0, healAt: 0,
    juggle: 0, airUsed: false, poseFrames: 0, throwGrace: 0,
    walkDistance: 0, walkDelta: 0, finishPose: null,
  };
}

export class Combat {
  constructor({ p1 = 0, p2 = 1, mode = 'arcade', difficulty = BEGINNER_DIFFICULTY, bout = 0, onEvent = () => {}, seed } = {}) {
    this.mode = mode;
    this.difficulty=clamp(Math.round(difficulty)||0,0,BEGINNER_DIFFICULTY);
    this.bout=Math.max(0,Math.trunc(bout)||0);
    this.onEvent = onEvent;
    this.fighters = [createFighter(p1, 0, p1 === p2), createFighter(p2, 1, p1 === p2)];
    this.projectiles = [];
    this.time = 99;
    this.winner = null;
    this.dummy = 'stand';
    this.hitstop = 0;
    this.frame = 0;
    this.remaining = ROUND_FRAMES;
    this.endFrames = 0;
    this.projectileId = 0;
    this.ai = { next: 0, intent: {}, action: null, decision: null };
    this.seed = (seed ?? Math.floor(Math.random() * 4294967296)) >>> 0;
    if (mode === 'training') {
      for (const fighter of this.fighters) fighter.meter = 100;
    }
  }

  step(inputs = []) {
    if (this.winner !== null) {
      this.stepEnd();
      return;
    }
    const p2Input = this.mode === 'versus' ? inputs[1] : this.cpuInput();
    const frameInputs = [inputs[0] || {}, p2Input || {}];
    this.readInput(this.fighters[0], frameInputs[0]);
    this.readInput(this.fighters[1], frameInputs[1]);
    if (this.hitstop > 0) {
      this.hitstop -= 1;
      return;
    }
    this.frame += 1;
    const x0=this.fighters[0].x, x1=this.fighters[1].x;
    this.tickFighter(this.fighters[0], this.fighters[1], frameInputs[0], 0);
    this.tickFighter(this.fighters[1], this.fighters[0], frameInputs[1], 1);
    this.resolveSpacing();
    // Presentation odometer: use post-spacing travel, never requested speed,
    // collision pushback or time spent pressing against a wall.
    for(let i=0;i<2;i++){
      const f=this.fighters[i], travel=f.x-(i?x1:x0);
      const walking=f.pose==='walk' && f.grounded;
      f.walkDelta=walking && travel*f.vx>0 ? travel : 0;
      f.walkDistance=walking ? f.walkDistance+Math.abs(f.walkDelta) : 0;
    }
    this.tickProjectiles();
    this.resolveStrikes();

    if (this.mode === 'training') {
      for (const fighter of this.fighters) {
        fighter.meter = 100;
        if (!fighter.reaction && this.frame >= fighter.healAt) {
          fighter.hp = Math.min(100, fighter.hp + 1.8);
        }
      }
      return;
    }
    this.remaining -= 1;
    this.time = Math.ceil(this.remaining / 60);
    const [one, two] = this.fighters;
    if (one.hp === 0 || two.hp === 0 || this.remaining === 0) {
      this.finish(one.hp === two.hp ? 2 : Number(two.hp > one.hp));
    }
  }

  readInput(fighter, input) {
    const previous = fighter.lastInput;
    const pressed = BUTTONS.find((button) => input[button] && !previous[button]);
    if (pressed) {
      const buffer = pressed === 'super' ? 15 : INPUT_BUFFER;
      fighter.command = { button: pressed, down: Boolean(input.down), expires: this.frame + buffer };
    }
    if (input.up && !previous.up) fighter.jumpBuffer = this.frame + INPUT_BUFFER;
    for (const side of ['left', 'right']) {
      if (input[side] && !previous[side]) {
        const key = `${side}Tap`;
        if (this.frame - fighter[key] <= DASH_WINDOW) {
          fighter.dashBuffer = { direction: side === 'left' ? -1 : 1, expires: this.frame + INPUT_BUFFER };
          fighter[key] = -Infinity;
        } else {
          fighter[key] = this.frame;
        }
      }
    }
    fighter.lastInput = { ...input };
  }

  tickFighter(fighter, opponent, input, owner) {
    fighter.poseFrames += 1;
    if (fighter.throwGrace > 0) fighter.throwGrace -= 1;
    if (fighter.command?.expires < this.frame) fighter.command = null;
    if (fighter.dashBuffer?.expires < this.frame) fighter.dashBuffer = null;
    if (fighter.combo && (fighter.comboUntil < this.frame || (!opponent.reaction && opponent.grounded))) {
      fighter.combo = 0;
    }
    if (fighter.reaction) {
      fighter.reaction.remaining -= 1;
      if (fighter.reaction.remaining <= 0 && (fighter.grounded || fighter.reaction.pose !== 'down')) {
        if (fighter.reaction.pose !== 'guard' && fighter.reaction.pose !== 'lowguard') fighter.throwGrace = 8;
        fighter.reaction = null;
      }
    }
    if (fighter.action) {
      fighter.action.frame += 1;
      if (fighter.action.frame >= fighter.action.move.duration) fighter.action = null;
    }
    if (fighter.dash) {
      fighter.dash.frame += 1;
      if (fighter.dash.frame >= 16) fighter.dash = null;
    }
    if (!fighter.action && !fighter.reaction && !fighter.dash) {
      fighter.facing = direction(opponent.x - fighter.x);
    }

    const horizontal = Number(Boolean(input.right)) - Number(Boolean(input.left));
    fighter.guard = null;
    let movement = 0;
    if (!fighter.reaction) {
      const canJump = !fighter.dash && (!fighter.action || (cancelRoute(fighter, 'jump')));
      if (fighter.grounded && fighter.jumpBuffer >= this.frame && canJump) {
        fighter.action = null;
        fighter.jumpBuffer = -Infinity;
        fighter.grounded = false;
        fighter.vy = fighter.config.jump;
        fighter.airUsed = false;
        this.emit('jump', owner, fighter.x, 0);
      }
      this.tryAttack(fighter, owner);
      if (!fighter.action && !fighter.dash && fighter.dashBuffer && fighter.grounded) {
        const facing = fighter.dashBuffer.direction;
        fighter.dash = { frame: 0, direction: facing, back: facing !== fighter.facing };
        fighter.dashBuffer = null;
        this.emit('dash', owner, fighter.x, fighter.y, { facing });
      }
      if (fighter.action) {
        const { frame, move, facing } = fighter.action;
        if (inFrames(frame, move.drive)) movement += move.drive[2] * facing;
        if (!fighter.grounded) movement += horizontal * fighter.config.speed * 0.66;
      } else if (fighter.dash) {
        movement = fighter.dash.direction * (fighter.dash.back ? 9.1 : 12.8) * (1 - fighter.dash.frame / 22);
      } else if (fighter.grounded && input.guard) {
        fighter.guard = input.down ? 'lowguard' : 'guard';
      } else if (!fighter.grounded || !input.down) {
        movement = horizontal * fighter.config.speed * (fighter.grounded ? (horizontal === fighter.facing ? 1 : 0.77) : 1.17);
      }
    }

    fighter.vx = movement + fighter.slide;
    fighter.x = clamp(fighter.x + fighter.vx, LEFT, RIGHT);
    fighter.slide *= fighter.grounded ? 0.73 : 0.95;
    if (Math.abs(fighter.slide) < 0.12) fighter.slide = 0;
    if (!fighter.grounded) this.fall(fighter, owner);
    if (fighter.action) {
      this.setPose(fighter, fighter.action.move.pose, attackProgress(fighter.action));
    } else if (fighter.reaction) {
      this.setPose(fighter, fighter.reaction.pose, 1 - fighter.reaction.remaining / fighter.reaction.duration);
    } else if (fighter.dash) {
      this.setPose(fighter, 'dash', fighter.dash.frame / 16);
    } else if (!fighter.grounded) {
      this.setPose(fighter, 'jump', clamp((fighter.config.jump - fighter.vy) / (2 * fighter.config.jump), 0, 1));
    } else if (fighter.guard) {
      this.setPose(fighter, fighter.guard);
    } else if (input.down) {
      this.setPose(fighter, 'crouch');
    } else if (Math.abs(movement) > 0) {
      this.setPose(fighter, 'walk');
    } else {
      this.setPose(fighter, 'idle');
    }
  }

  tryAttack(fighter, owner) {
    if (!fighter.command) return;
    const { button, down } = fighter.command;
    let name = button;
    if (button === 'special' || button === 'super') name = fighter.config[button];
    if (fighter.grounded && down && button === 'kick') name = 'sweep';
    if (fighter.grounded && down && button === 'heavy') name = 'uppercut';
    if (!fighter.grounded && ['punch', 'kick', 'heavy'].includes(button)) {
      name = `air${button[0].toUpperCase()}${button.slice(1)}`;
    }
    const move=getMoveData(fighter.id,name);
    const action=fighter.action;
    const canCancel=cancelRoute(fighter,button==='special'||button==='super'?button:name);
    if (action && !canCancel) return;
    if (fighter.dash && (fighter.dash.back || fighter.dash.frame < 5)) return;
    if (!fighter.grounded && (!move.air || (fighter.airUsed && !canCancel))) return;
    if (button === 'super' && fighter.meter < 100) return;
    fighter.command = null;
    fighter.dash = null;
    fighter.action = { name, move, frame: 0, facing: fighter.facing, connected: false, blocked: false, resolvedAll: false, spent: 0, contactFrame: null, armorSpent: false };
    if (!fighter.grounded) fighter.airUsed = true;
    if (button === 'special') {
      this.emit('special', owner, fighter.x, fighter.y + 124, { move: name, facing: fighter.facing });
    }
    if (button === 'super') {
      fighter.meter = 0;
      this.hitstop = 11;
      this.emit('super', owner, fighter.x, fighter.y + 124, { move: name, facing: fighter.facing });
    }
  }

  fall(fighter, owner) {
    fighter.y += fighter.vy;
    fighter.vy -= GRAVITY;
    if (fighter.y > 0) return;
    fighter.y = 0;
    fighter.vy = 0;
    fighter.grounded = true;
    fighter.juggle = 0;
    fighter.airUsed = false;
    if (fighter.action?.move.air && fighter.action.move.rank < 4) fighter.action = null;
    if (fighter.reaction?.pose === 'down') {
      fighter.reaction.remaining = Math.max(fighter.reaction.remaining, 18);
      fighter.reaction.duration = Math.max(fighter.reaction.duration, fighter.reaction.remaining);
    }
    this.emit('land', owner, fighter.x, 0, {knockdown:fighter.reaction?.pose==='down'});
  }

  setPose(fighter, pose, progress) {
    if (fighter.pose !== pose) fighter.poseFrames = 0;
    fighter.pose = pose;
    fighter.t = progress === undefined ? (fighter.poseFrames % 36) / 36 : clamp(progress, 0, 1);
  }

  resolveSpacing() {
    const [one, two] = this.fighters;
    const phased = (fighter) => inFrames(fighter.action?.frame, fighter.action?.move.phase);
    if (Math.abs(one.y - two.y) < 105 && !phased(one) && !phased(two)) {
      const [left, right] = one.x <= two.x ? [one, two] : [two, one];
      const gap = 102 - (right.x - left.x);
      if (gap > 0) {
        left.x = clamp(left.x - gap / 2, LEFT, RIGHT);
        right.x = clamp(right.x + gap / 2, LEFT, RIGHT);
        if (right.x - left.x < 102) {
          left.x = clamp(right.x - 102, LEFT, RIGHT);
          right.x = clamp(left.x + 102, LEFT, RIGHT);
        }
      }
    }
    for (const [fighter, opponent] of [[one, two], [two, one]]) {
      if (fighter.action?.move.phase) fighter.facing = direction(opponent.x - fighter.x);
    }
  }

  tickProjectiles() {
    for (const projectile of this.projectiles) {
      projectile.previousX = projectile.x;
      projectile.x += projectile.vx;
      projectile.ttl -= 1;
    }
    this.projectiles = this.projectiles.filter((projectile) => projectile.x > LEFT - 130 && projectile.x < RIGHT + 130 && projectile.ttl > 0);
  }

  resolveStrikes() {
    const contacts = [];
    for (const [owner, fighter] of this.fighters.entries()) {
      const action = fighter.action;
      if (!action) continue;
      const strikeIndex=action.move.strikes.findIndex(candidate=>action.frame>=candidate.frame&&action.frame<candidate.frame+(candidate.active||1));
      if(strikeIndex<0)continue;
      const hit=action.move.strikes[strikeIndex];
      if(strikeIndex===action.move.strikes.length-1&&action.frame>=hit.frame+(hit.active||1)-1)action.resolvedAll=true;
      if(action.spent&(1<<strikeIndex))continue;
      const opponent = this.fighters[1 - owner];
      if (action.move.projectile === action.frame) {
        this.spawnProjectile(owner, fighter, action, hit);
        continue;
      }
      const late=action.frame-hit.frame, reach=hit.reach+fighter.config.reach-late*4;
      const y=Math.max(45,fighter.y+(hit.height[0]+hit.height[1])/2);
      if(!late)this.emit('swing',owner,fighter.x+reach*.63*fighter.facing,y,{move:action.name,facing:fighter.facing,activeFrames:hit.active||1});
      const delta=(opponent.x-fighter.x)*fighter.facing;
      if(Math.abs(delta)>reach||delta < -22||!this.inHeight(opponent,fighter.y,hit))continue;
      const contact=this.prepareContact(owner,action,hit,fighter.x,clamp(y,opponent.y+18,opponent.y+this.hurtHeight(opponent)));
      if(contact){
        action.spent|=1<<strikeIndex;
        if(strikeIndex===action.move.strikes.length-1)action.resolvedAll=true;
        contacts.push(contact);
      }
    }

    this.clashProjectiles();
    for (const projectile of this.projectiles) {
      if (projectile.ttl <= 0) continue;
      const { owner, hit, action, y, radius } = projectile;
      const opponent = this.fighters[1 - owner];
      const minX = Math.min(projectile.previousX, projectile.x) - radius;
      const maxX = Math.max(projectile.previousX, projectile.x) + radius;
      if (opponent.x > minX && opponent.x < maxX && this.inHeight(opponent, y, hit)) {
        const sourceX = opponent.x - projectile.facing * Math.max(1, Math.abs(opponent.x - projectile.x));
        const contact = this.prepareContact(owner, action, hit, sourceX, y, projectile);
        if (contact) {
          projectile.ttl = 0;
          contacts.push(contact);
        }
      }
    }
    this.projectiles = this.projectiles.filter((projectile) => projectile.ttl > 0);

    if (contacts.length === 2 && contacts.every((contact) => contact.hit.throw)) {
      for (const contact of contacts) {
        contact.attacker.slide = contact.attacker.facing * -8;
        contact.attacker.action = null;
        this.react(contact.attacker, 'guard', 12);
      }
      this.hitstop = 7;
      this.emit('throwtech', contacts[0].owner, (contacts[0].attacker.x + contacts[1].attacker.x) / 2, 110);
      return;
    }
    for (const contact of contacts) this.applyContact(contact);
  }

  hurtHeight(opponent){
    const crouched=opponent.pose==='crouch'||opponent.guard==='lowguard'||opponent.reaction?.pose==='lowguard';
    return crouched?145:244;
  }
  inHeight(opponent,y,hit){
    return y+hit.height[1]>=opponent.y+18&&y+hit.height[0]<=opponent.y+this.hurtHeight(opponent);
  }

  spawnProjectile(owner, fighter, action, hit) {
    const superMove = action.move.rank === 5;
    const projectile = {
      id: ++this.projectileId, owner, fighterId: fighter.id, action, hit, facing: fighter.facing,
      x: fighter.x + fighter.facing * 104, y: fighter.y + 126, radius: superMove ? 96 : 59,
      vx: (superMove ? 22 : 15.5) * fighter.facing, ttl: 80, super: superMove,
    };
    projectile.previousX = fighter.x;
    this.projectiles.push(projectile);
    this.emit('projectile', owner, projectile.x, projectile.y, {
      id: projectile.id, move: action.name, facing: projectile.facing, super: superMove,
    });
  }

  clashProjectiles() {
    for (const one of this.projectiles) {
      if (one.owner !== 0 || one.ttl <= 0) continue;
      for (const two of this.projectiles) {
        if (two.owner !== 1 || two.ttl <= 0) continue;
        if (Math.abs(one.y - two.y) < 70 && Math.abs(one.x - two.x) < one.radius + two.radius - 38) {
          if (!one.super || two.super) one.ttl = 0;
          if (!two.super || one.super) two.ttl = 0;
          this.emit('clash', 0, (one.x + two.x) / 2, (one.y + two.y) / 2);
          if (one.ttl <= 0) break;
        }
      }
    }
  }

  prepareContact(owner, action, hit, sourceX, y, projectile = null) {
    const attacker = this.fighters[owner];
    const target = this.fighters[1 - owner];
    if (target.reaction?.pose === 'down' || (!target.grounded && target.juggle >= 4 && action.move.rank < 5)) return null;
    if (target.dash?.back && target.dash.frame < 5) return null;
    if (hit.throw && (!target.grounded || !attacker.grounded || target.reaction || target.throwGrace)) return null;
    const facing = direction(sourceX - target.x);
    const guard = target.guard || target.reaction?.pose;
    const blocked = !hit.throw && target.grounded && target.facing === facing &&
      (guard === 'guard' || guard === 'lowguard') && (!hit.low || guard === 'lowguard') &&
      (!hit.overhead || guard === 'guard');
    const targetAction = target.action;
    const armored = !blocked && !hit.throw && action.move.rank < 5 && targetAction && !targetAction.armorSpent &&
      inFrames(targetAction.frame, targetAction.move.armor);
    const counter = Boolean(!blocked && targetAction && targetAction.frame < targetAction.move.strikes[0].frame);
    return { owner, attacker, target, action, hit, y, pushDirection: -facing, guard, blocked, armored, counter, projectile };
  }

  applyContact({ owner, attacker, target, action, hit, y, pushDirection, guard, blocked, armored, counter, projectile }) {
    const { rank } = action.move;
    const metadata = {
      target: 1 - owner, move: action.name, facing: pushDirection,
      projectile: projectile?.id, super: rank === 5,
    };
    action.contactFrame=action.frame;
    if (blocked) {
      action.blocked = true;
      attacker.combo = 0;
      const chip = Math.min(hit.chip || 0, Math.max(0, target.hp - 1));
      target.hp -= chip;
      target.healAt = this.frame + 72;
      target.slide = pushDirection * hit.push * 0.62;
      this.react(target, guard, rank >= 4 ? 17 : 12);
      this.gain(attacker, rank >= 4 ? 4 : 3);
      this.gain(target, 4);
      this.hitstop = Math.max(this.hitstop, Math.floor(hit.stop * 0.67));
      this.emit('block', owner, target.x - pushDirection * 50, y, { ...metadata, damage: chip });
      return;
    }

    action.connected = true;
    attacker.combo += 1;
    attacker.bestCombo = Math.max(attacker.combo, attacker.bestCombo);
    attacker.comboUntil = this.frame + 75;
    const scale = COMBO_SCALING[Math.min(COMBO_SCALING.length - 1, attacker.combo - 1)];
    const damage = Math.max(1, Math.round(hit.damage * attacker.config.power * scale * (counter ? 1.12 : 1) * (armored ? 0.7 : 1)));
    target.hp = Math.max(this.mode === 'training' ? 1 : 0, target.hp - damage);
    target.healAt = this.frame + 72;
    this.gain(attacker, rank === 5 ? 0 : rank === 4 ? 7 : hit.throw ? 16 : 8 + rank * 2);
    this.gain(target, 6 + Math.round(damage * 0.45));
    if (armored && target.action) {
      target.action.armorSpent = true;
    } else {
      target.action = null;
      target.dash = null;
      target.guard = null;
      target.facing = -pushDirection;
      target.slide = pushDirection * hit.push;
      if (hit.knockdown) {
        if (hit.throw || hit.launch) {
          target.vy = hit.launch || 8.4;
          target.grounded = false;
        } else if (!target.grounded) {
          target.vy = -8;
        }
        this.react(target, 'down', 28);
      } else {
        if (hit.launch || !target.grounded) {
          target.juggle += 1;
          target.vy = hit.launch || Math.max(target.vy, 5.7 - target.juggle);
          target.grounded = false;
        }
        this.react(target, 'hurt', hit.stun + (counter ? 5 : 0));
      }
    }
    if (!projectile && (target.x === LEFT || target.x === RIGHT)) attacker.slide = -pushDirection * hit.push * 0.6;
    this.hitstop = Math.max(this.hitstop, hit.stop + Number(counter));
    this.emit(hit.throw ? 'throw' : 'hit', owner, target.x - pushDirection * 42, Math.max(32, y), {
      ...metadata, damage, combo: attacker.combo, counter, armored, launch: Boolean(hit.launch), knockdown: Boolean(hit.knockdown),
    });
  }

  gain(fighter, points) {
    fighter.meter = Math.min(100, fighter.meter + points);
  }

  react(fighter, pose, duration) {
    fighter.reaction = { pose, duration, remaining: duration };
    this.setPose(fighter, pose, 0);
  }

  emit(type, owner, x, y, details = {}) {
    this.onEvent({ type, owner, x, y, fighterId: owner === 0 || owner === 1 ? this.fighters[owner].id : null, ...details });
  }

  finish(winner) {
    this.winner = winner;
    const target = winner === 2 ? null : this.fighters[1 - winner];
    const timeOut = this.remaining === 0 && this.fighters.every((fighter) => fighter.hp > 0);
    this.projectiles = [];
    // Keep only a renderer reference during the final freeze. The simulation
    // still clears all live moves, so there are no extra hits or cancels.
    if (!timeOut && target && this.hitstop > 0) {
      const victor = this.fighters[winner];
      victor.finishPose = victor.action;
    }
    for (const fighter of this.fighters) {
      fighter.action = null;
      fighter.dash = null;
      fighter.vx = 0;
    }
    this.emit(timeOut ? 'timeout' : 'ko', winner, target?.x ?? 640, (target?.y ?? 0) + FLOOR / 4, {
      winner, target: winner === 2 ? null : 1 - winner,
    });
  }

  stepEnd() {
    if (this.hitstop > 0) {
      this.hitstop -= 1;
      return;
    }
    this.endFrames += 1;
    for (const [owner, fighter] of this.fighters.entries()) {
      fighter.finishPose = null;
      fighter.poseFrames += 1;
      if (!fighter.grounded) {
        fighter.x = clamp(fighter.x + fighter.slide, LEFT, RIGHT);
        fighter.slide *= 0.88;
        this.fall(fighter, owner);
      }
      if (this.winner === owner) {
        const pose = !fighter.grounded ? 'jump' : this.endFrames < 20 ? 'idle' : 'win';
        this.setPose(fighter, pose, clamp((this.endFrames - 20) / 54, 0, 1));
      } else {
        this.setPose(fighter, fighter.grounded ? 'down' : 'hurt', clamp(this.endFrames / 34, 0, 1));
      }
    }
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  // Accessible levels do not read the player's input. They choose one move,
  // show its intent, commit, and leave a real time window to punish recovery.
  practiceInput(fighter,opponent){
    const ai=this.ai, frame=this.frame;
    const easy=this.difficulty===0;
    const tune=easy?PRACTICE_AI.easy:this.bout===0?PRACTICE_AI.introduction:PRACTICE_AI.beginner;
    const roll=(low,range)=>low+Math.floor((range+1)*this.random());
    const distance=Math.abs(fighter.x-opponent.x);
    const toward=fighter.x<opponent.x?'right':'left';
    if(fighter.reaction){
      ai.softPlan=null;ai.softGuardUntil=0;
      ai.softWait=frame+(easy?6:13);
      return {};
    }
    if(fighter.action){
      if(ai.softAction!==fighter.action){
        ai.softAction=fighter.action;
        ai.softWait=frame+fighter.action.move.duration+roll(tune.rest,tune.restJitter);
      }
      return {};
    }
    if(!fighter.grounded||opponent.reaction?.pose==='down'){
      ai.softPlan=null;ai.softGuardUntil=0;
      return {};
    }
    if(frame<(ai.softGuardUntil||0))return {guard:true};
    if(ai.softPlan){
      const plan=ai.softPlan;
      if(frame<plan.at)return {};
      ai.softPlan=null;
      if(distance>plan.reach+51){ai.softWait=frame+7;return {};}
      return {[plan.button]:true};
    }
    if(frame<(ai.softWait||0))return {};

    const punch=getMoveData(fighter.id,'punch').strikes[0].reach+fighter.config.reach;
    const kick=getMoveData(fighter.id,'kick').strikes[0].reach+fighter.config.reach;
    if(distance>Math.max(punch+4,kick-14))return {[toward]:true};

    const choice=this.random();
    if(choice<tune.guard){
      ai.softGuardUntil=frame+roll(9,6);
      ai.softWait=ai.softGuardUntil+7;
      return {guard:true};
    }
    if(choice<tune.guard+tune.wait){ai.softWait=frame+roll(9,8);return {};}
    const button=choice>1-tune.heavy?'heavy':
      distance>punch-12||choice>.72?'kick':'punch';
    const reach=getMoveData(fighter.id,button).strikes[0].reach+fighter.config.reach;
    const duration=roll(tune.warning,tune.warningJitter);
    ai.softPlan={button,reach,at:frame+duration};
    this.emit('telegraph',1,fighter.x,fighter.y+137,{move:button,duration,facing:fighter.facing});
    return {};
  }

  cpuInput() {
    if (this.mode === 'training' && this.dummy !== 'cpu') {
      return this.dummy === 'guard' ? { guard: true } : {};
    }
    const ai = this.ai;
    if (this.hitstop) return ai.last || {};
    const [opponent, fighter] = this.fighters;
    if(ai.lastDifficulty!==undefined&&ai.lastDifficulty!==this.difficulty){
      ai.next=this.frame;ai.intent={};ai.action=null;ai.decision=null;
      ai.softPlan=null;ai.softWait=0;ai.softGuardUntil=0;ai.softAction=null;
    }
    ai.lastDifficulty=this.difficulty;
    if(this.difficulty===0||this.difficulty===BEGINNER_DIFFICULTY){
      ai.last=this.practiceInput(fighter,opponent);
      return ai.last;
    }
    const tuning = AI_LEVELS[this.difficulty];
    const distance = Math.abs(opponent.x - fighter.x);
    const toward = opponent.x < fighter.x ? 'left' : 'right';
    const away = toward === 'left' ? 'right' : 'left';
    const action = fighter.action;
    if(action?.connected&&ai.decision!==action){
      const candidates=fighter.grounded?['kick','heavy','special','super']:['airKick','airHeavy','special','super'];
      const next=candidates.filter(name=>cancelRoute(fighter,name)&&(name!=='super'||fighter.meter>=100));
      if(next.length){
        ai.decision=action;
        if(distance<245&&this.random()<tuning.combo){
          const preferred=next[0],selected=next.includes('super')&&action.move.rank>=3?'super':preferred;
          ai.action=selected==='airKick'?'kick':selected==='airHeavy'?'heavy':selected;
        }
      }
    }
    if (fighter.reaction) {
      ai.next = Math.min(ai.next, this.frame + tuning.delay);
      ai.last = {};
      return ai.last;
    }
    if (!action && this.frame >= ai.next) {
      ai.next = this.frame + tuning.delay + Math.floor(this.random() * tuning.jitter);
      ai.intent = {};
      const incoming = opponent.action;
      const threat = incoming && incoming.frame > 2 && incoming.frame <= incoming.move.strikes[0].frame && distance < 260;
      const fireball = this.projectiles.find((projectile) => projectile.owner === 0 &&
        Math.abs(projectile.x - fighter.x) < 264 && (fighter.x - projectile.x) * projectile.facing >= 0);
      const defend = (threat || fireball) && this.random() < tuning.guard;
      const choice = this.random();
      if (defend && !incoming?.move.strikes[0].throw) {
        if (fireball && choice < tuning.jump && distance > 200) ai.intent = { [toward]: true, up: true };
        else ai.intent = { guard: true, down: Boolean(incoming?.move.strikes[0].low) };
      } else if (!fighter.grounded) {
        ai.intent = { [toward]: true };
        if (distance < 225) ai.action = choice < 0.35 ? 'heavy' : 'kick';
      } else if (distance > 236) {
        ai.intent = { [toward]: true };
        if (fighter.id === 0 && distance > 335 && choice < 0.2) ai.action = fighter.meter >= 100 ? 'super' : 'special';
        else if (distance < 430 && choice < tuning.jump) ai.intent.up = true;
        else if (choice < tuning.jump + tuning.dash) {
          ai.intent[toward] = false;
          ai.dash = { toward, start: this.frame };
        }
      } else if (opponent.y > 50 && distance < 175 && choice < 0.7) {
        ai.intent.down = true;
        ai.action = 'heavy';
      } else if (distance > 181 && choice > 0.42) {
        ai.intent = { [toward]: true };
        if (choice > 0.83) ai.action = 'special';
      } else if (fighter.meter >= 100 && choice > 0.66) {
        ai.action = 'super';
      } else if (distance < 133 && (opponent.guard || choice < 0.12)) {
        ai.action = 'throw';
      } else if (choice < 0.15) {
        ai.intent.down = true;
        ai.action = 'kick';
      } else if (choice < 0.45 && distance < 155) {
        ai.action = 'punch';
      } else if (choice < 0.65) {
        ai.action = 'kick';
      } else if (choice < 0.83) {
        ai.action = 'heavy';
      } else {
        ai.action = 'special';
      }
      if (opponent.reaction?.pose === 'down' && choice < 0.62) {
        ai.action = null;
        ai.intent = distance < 148 ? { [away]: true } : {};
      }
    }
    const result = { ...ai.intent };
    if (ai.dash) {
      const elapsed = this.frame - ai.dash.start;
      result[ai.dash.toward] = elapsed === 1 || elapsed > 2;
      if (elapsed > 3) ai.dash = null;
    }
    if (ai.action && !ai.last?.[ai.action]) {
      result[ai.action] = true;
      ai.action = null;
    }
    ai.last = result;
    return result;
  }
}
