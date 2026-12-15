import {Combat} from './combat.js';

export const signatureReels = Object.freeze([
  {fighter:0, opponent:1, stage:0, move:'Rift Storm', key:'riftStorm', detail:'Fire rolls behind Kai as he charges, flares on contact, then breaks into smoke and embers.'},
  {fighter:1, opponent:2, stage:1, move:'Neon Cyclone', key:'neonCyclone', detail:'Ink coils through the combo, then tears into smoke.'},
  {fighter:2, opponent:3, stage:2, move:'Fault Breaker', key:'faultBreaker', detail:'A ground-level burst scatters grit and glowing fragments.'},
  {fighter:3, opponent:0, stage:1, move:'Phantom Rush', key:'phantomRush', detail:'Split-color flashes and fast trails snap across the screen.'},
].map(Object.freeze));
export const reelFinalFrame=145;
export const replayInput=frame=>[{super:frame===25},{}];

export function makeSignatureReel(index,onEvent){
  const reel=signatureReels[index];
  const battle=new Combat({p1:reel.fighter,p2:reel.opponent,mode:'versus',seed:7,onEvent});
  [battle.fighters[0].x,battle.fighters[1].x]=[516,764];
  battle.fighters[0].meter=100;
  return battle;
}
