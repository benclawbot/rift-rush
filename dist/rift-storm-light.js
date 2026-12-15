// One continuous light pulse tied to the confirmed hit, not the cast, hitstop,
// wall clock, guard, or projectile spawn. Shared by stage and fighter grading.
export function stormLightEnergy(hit,reduced=false){
  if(reduced || hit?.move!=='riftStorm'||hit.kind!=='hit'||hit.projectile!==true||
      !Number.isFinite(hit.age)||hit.age<0||hit.age>=14) return 0;
  const t=hit.age/14;
  return .69*Math.exp(-hit.age*.25)+.31*(1-t)**2;
}

export function stormScreenLight(width,height,clipX,clipY,scale,energy){
  if(![width,height,clipX,clipY,scale,energy].every(Number.isFinite)||
     width<=0||height<=0||scale<=0||energy<=0) return [0,0,1,0];
  return [(clipX+1)*width*.5,(clipY+1)*height*.5,260*scale*width/1376,Math.min(1,energy)];
}

// Fallback keeps the bounce beneath both sprites and on the ground plane.
export function drawStormFloorBounce(c,hit,ground,reduced=false){
  const energy=stormLightEnergy(hit,reduced);
  if(!energy||!Number.isFinite(hit.x)||!Number.isFinite(ground))return false;
  c.save();
  c.translate(hit.x,ground+7);c.scale(1,.19);
  c.globalCompositeOperation='screen';c.globalAlpha*=energy*.62;
  const r=205, falloff=c.createRadialGradient(0,0,0,0,0,r);
  falloff.addColorStop(0,'#ffbb7299');
  falloff.addColorStop(.29,'#ff8a4290');
  falloff.addColorStop(.58,'#c64d272d');
  falloff.addColorStop(1,'#cf642500');
  c.fillStyle=falloff;c.fillRect(-r,-r,r*2,r*2);
  c.restore();return true;
}
