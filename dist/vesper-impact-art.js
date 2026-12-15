// Original hand-inked contact ornament for Vesper's Neon Cyclone.
// Impact-only: the regular charge/kicking trail, guard effects, and generic
// central impact marker remain in their respective renderers.
const MAX_REACH = 71;

export function drawVesperFinisher(c, shot, frame){
  if(shot.variant!==1||shot.impact!=='super'||shot.guard||
     shot.contact!=='hit'||shot.move!=='neonCyclone'||!shot.knockdown||
     frame.reduced===true||shot.reduced===true) return false;

  const {u, r, gain}=frame;
  if(!Number.isFinite(u)||!Number.isFinite(r)||!Number.isFinite(gain)||
    u<0||u>=.82||r<=0||gain<=0) return false;

  // All art is local to the resolved contact: +x aims away from Vesper.
  // Saturated paint expands; the little ivory edge decays sooner.
  const t=Math.min(1,u);
  const s=Math.min(MAX_REACH,r)*(.70+.3*(1-(1-t)**2))/63;
  const strength=Math.min(1,gain)*(1-t)**.95;
  const peak=Math.max(0,1-t*2.15);
  c.save();
  c.scale(s,s);
  c.translate(3+11*t,-4*t);
  c.rotate(-.13-.16*t);
  const alpha=c.globalAlpha;

  // Crescent from above the contact, hooked around the leading side.
  c.globalAlpha=alpha*strength*.9;
  c.fillStyle='#f3529a';
  c.beginPath();
  c.moveTo(-46,-35);
  c.bezierCurveTo(-16,-60,43,-57,67,-30);
  c.bezierCurveTo(84,-9,65,20,19,27);
  c.bezierCurveTo(47,15,57,-.5,46,-16);
  c.bezierCurveTo(32,-42,-12,-49,-46,-35);
  c.fill();

  // Frayed inside edge: it appears only on the initial, solid connection.
  c.globalAlpha=alpha*strength*peak;
  c.fillStyle='#ffe9dd';
  c.beginPath();
  c.moveTo(-15,-38);
  c.bezierCurveTo(25,-49,57,-37,64,-20);
  c.bezierCurveTo(71,-6,59,7,38,16);
  c.bezierCurveTo(53,2,50,-9,39,-20);
  c.bezierCurveTo(23,-36,8,-38,-15,-38);
  c.fill();

  // Lower counter-curving cut has darker edges so bright particles stay legible.
  c.globalAlpha=alpha*strength*.73;
  c.fillStyle='#cc3a91';
  c.beginPath();
  c.moveTo(-43,21);
  c.bezierCurveTo(-14,32,11,37,41,27);
  c.bezierCurveTo(57,21,74,9,84,-5);
  c.bezierCurveTo(79,18,56,37,28,42);
  c.bezierCurveTo(1,47,-27,38,-43,21);
  c.fill();

  // Separate dry-brush cuts; subtle glints, no extra glow or fullscreen work.
  c.globalAlpha=alpha*strength*.72;
  c.lineCap='round';
  c.lineWidth=1.5;
  c.strokeStyle='#f9a8d0';
  c.beginPath();
  c.moveTo(-6+20*t,-45); c.quadraticCurveTo(20,-50,41+15*t,-40);
  c.moveTo(52+12*t,27); c.quadraticCurveTo(68+12*t,22,77+12*t,10);
  c.moveTo(-25,29+6*t); c.quadraticCurveTo(-13,35+8*t,2,35+9*t);
  c.stroke();

  // Hand-set fragments instead of a second particle system.
  c.fillStyle='#ffb6ce';
  c.beginPath();
  c.moveTo(48+17*t,-45-8*t); c.lineTo(59+17*t,-44-8*t); c.lineTo(52+17*t,-41-8*t); c.closePath();
  c.moveTo(79+17*t,4+17*t); c.lineTo(96+17*t,-9+17*t); c.lineTo(87+17*t,5+17*t); c.closePath();
  c.moveTo(-11+13*t,45+10*t); c.lineTo(5+13*t,53+10*t); c.lineTo(17+13*t,49+10*t); c.closePath();
  c.fill();
  c.restore();
  return true;
}

