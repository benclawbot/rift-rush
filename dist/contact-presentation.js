// Presentation envelopes only; no influence on hitstop, input, or damage.
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
export function contactCamera(age,strength,direction=1,reduced=false){
  if(reduced||age<0||age>=14||!Number.isFinite(age)||!Number.isFinite(strength))return [0,0];
  const t=age/14, fade=(1-t)**2;
  // A single displacement with a soft rebound; draw cadence cannot randomize it.
  const wave=Math.sin(age*.56+.16);
  return [Math.sign(direction||1)*strength*wave*fade,strength*.23*Math.sin(age*.48+.3)*fade];
}

export function contactGrade(frames,reduced=false){
  if(reduced||frames<=0||!Number.isFinite(frames))return null;
  const w=clamp(frames/5,0,1)**2;
  return {brightness:1+.22*w,saturation:1-.05*w};
}

export function contactImpulse(event) {
  if(!event)return 0;
  if(event.type==='ko')return 11;
  if(event.type==='super')return 5.5;
  if(event.type==='block'||event.type==='throwtech')return event.super?4.5:2.5;
  if(event.type==='hit'||event.type==='throw'||event.type==='clash')
    return event.super?11:event.damage>=10||event.type==='throw'?7.5:4;
  return 0;
}

export function contactStyle(type,heavy=false,reduced=false){
  const dust=type==='dash'||type==='land'||type==='jump';
  const guard=type==='block'||type==='throwtech';
  return {dust,guard,life:dust?15:guard?9:heavy?14:11,
    count:reduced?0:guard?5:heavy?17:8,
    maximum:guard?2.5:heavy?7.5:4,
    reach:guard?34:heavy?73:42};
}
