export const roster = [
  {name:'Kai', color:'#ff641b', role:'Brawler', special:'Rift Burst', super:'Rift Storm', tip:'Send a fireball across the stage. Fire again in midair to catch a jump.'},
  {name:'Vesper', color:'#ff278e', role:'Kickboxer', special:'Afterimage', super:'Neon Cyclone', tip:'Close the gap with three rapid kicks. Chain the last hit into a super.'},
  {name:'Onyx', color:'#ffbe12', role:'Heavyweight', special:'Fault Line', super:'Fault Breaker', tip:'Power through a hit with an armored shoulder charge. Throw opponents who guard.'},
  {name:'Rei', color:'#19e9e5', role:'Shadow runner', special:'Mirage Step', super:'Phantom Rush', tip:'Slip past an incoming strike with a phasing dash and launch your opponent.'},
];
export const stages = ['Neon Heights','Ember Shrine','Storm Harbor'];
export const modes = {arcade:'Arcade',versus:'Local versus',training:'Training'};
export const actions = ['left','right','up','down','punch','kick','heavy','special','guard','throw','super','pause'];
export const actionNames = ['Left','Right','Jump','Crouch','Punch','Kick','Heavy','Special','Guard','Throw','Super','Pause'];
export const keysets = [
  ['KeyA','KeyD','KeyW','KeyS','KeyJ','KeyK','KeyL','KeyU','KeyI','KeyO','Space','Escape'],
  ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Numpad1','Numpad2','Numpad3','Numpad4','Numpad5','Numpad6','Numpad0','Escape'],
];
export const keyNames = [['A','D','W','S','J','K','L','U','I','O','Space','Esc'],['←','→','↑','↓','Num 1','Num 2','Num 3','Num 4','Num 5','Num 6','Num 0','Esc']];
export const padDefault = [14,15,12,13,2,0,3,1,4,5,7,9];
export const padNames = ['A','B','X','Y','LB','RB','LT','RT','View','Start','LS','RS','↑','↓','←','→'];
const paths = {
  arcade:'<circle cx="10" cy="5" r="3"/><path d="m10 8 2 8m-4-4H5l-3 5v4h20v-4l-3-5h-4M2 17h20m-6-3h2"/>',
  versus:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2m0-17a4 4 0 0 1 0 7m2 3a6 6 0 0 1 4 6v1"/>',
  training:'<path d="m3 10-2 2 10 10 2-2m-9-8 3-3 8 8-3 3M11 4l2-2 10 10-2 2m-1-2-3 3-8-8 3-3m-2 9 3-3m-1 5 3-3"/>',
  options:'<path d="m10 2-.7 2.5-2 .9L5 4.3 2.5 8.4l1.9 1.9v3.4l-1.9 1.9L5 19.7l2.3-1.1 2 .9L10 22h4l.7-2.5 2-.9 2.3 1.1 2.5-4.1-1.9-1.9v-3.4l1.9-1.9L19 4.3l-2.3 1.1-2-.9L14 2Z"/><circle cx="12" cy="12" r="3.5"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3zm13 0a4.5 4.5 0 0 1 0 6m3-9a8.5 8.5 0 0 1 0 12"/>',
  muted:'<path d="M3 9h4l5-4v14l-5-4H3zm13 1 5 5m0-5-5 5"/>',
  full:'<path d="M3 9V4h6m6 0h6v5M3 15v5h6m6 0h6v-5"/>',
  exit:'<path d="M3 9h6V4m6 0v5h6M3 15h6v5m6 0v-5h6"/>',
  pad:'<path d="M8 6h8q4 0 5 5l1.2 6q0 4-3.3 2L16 16H8l-2.9 3Q1.8 21 1.8 17L3 11q1-5 5-5Z"/><path d="M6 11h4M8 9v4m7-1h.2M18 10h.2"/>',
  pause:'<path stroke-width="4" d="M8 4v16m8-16v16"/>',
  back:'<path d="M19 12H5m6-6-6 6 6 6"/>',
  up:'<path d="M12 19V5m-6 6 6-6 6 6"/>', down:'<path d="M12 5v14m-6-6 6 6 6-6"/>',
  left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',
  check:'<path d="m4 12 5 5 11-11"/>',
};
export const icon = name => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
