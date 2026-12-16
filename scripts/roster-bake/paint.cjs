// Paint all 59 Kai and Vesper clips offline. The eight layers are original
// generated costume art. The browser only sees ordinary, complete WebP cells.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const sharp=require('sharp');
const createSampler=require('./paint-poses.cjs');
const base=path.resolve(__dirname,'../..');
const slug=['kai','vesper'];
const rad=Math.PI/180;
const clamp=(a,x,y)=>Math.min(y,Math.max(x,a));
const join=(p,q,k)=>[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k];
const add=(p,x,y)=>[p[0]+x,p[1]+y];
const len=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const bearing=(p,q)=>Math.atan2(q[0]-p[0],p[1]-q[1]);
const down=(p,a,h)=>add(p,Math.sin(a)*h,-Math.cos(a)*h);

// Plate-space extents, start and end landmarks. Taper alpha at internal
// seams, keep the original silhouettes at the outside edges of the paint.
const guides=[
 {
  head:[57,0,545,450,321,232],body:[551,0,920,461,733,103,752,401,0,39],
  bicep:[1000,0,1210,244,1118,70,1098,199,0,37],
  arm:[1000,165,1210,373,1098,199,1104,363,33,7],
  hand:[1000,301,1210,460,1104,362,1129,438,15,0],
  thigh:[1310,0,1556,245,1426,46,1410,195,39,37],
  shin:[1310,157,1556,384,1410,195,1406,369,33,27],
  boot:[1310,307,1560,465,1404,405,1514,428,16,0],
 },{
  pony:[0,463,353,941,315,605],head:[0,463,579,941,388,689],body:[582,465,945,941,746,572,770,869,0,41],
  bicep:[1012,465,1200,696,1104,537,1096,658,0,32],
  arm:[1012,627,1200,847,1096,658,1096,839,21,9],
  hand:[1012,792,1200,941,1096,839,1126,914,19,0],
  thigh:[1310,465,1555,729,1412,534,1419,681,45,39],
  shin:[1310,647,1555,853,1419,681,1395,849,34,18],
  boot:[1310,788,1560,941,1391,887,1497,916,14,0],
 }];

function inks(plate,id){
  const out={};
  for(const [k,g] of Object.entries(guides[id])){
    const [l,t,r,b,x,y,u=x,v=y+1,fadeIn=0,fadeOut=0]=g;
    const w=r-l,h=b-t,img=createCanvas(w,h),c=img.getContext('2d');
    c.drawImage(plate,l,t,w,h,0,0,w,h);
    const bits=c.getImageData(0,0,w,h);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const a=4*(j*w+i)+3;
      const soft=fadeIn?clamp(j/fadeIn,0,1):1;
      const end=fadeOut?clamp((h-j)/fadeOut,0,1):1;
      // Round internal joins rather than allowing straight cloth edges to
      // protrude when the limbs fold back on themselves.
      const dx=l+i-x,dy=t+j-y,ex=l+i-u,ey=t+j-v;
      const cap=(x,y,r,g)=>clamp((1-Math.hypot(x/r,y/g))*10,0,1);
      let alpha=Math.min(soft,end);
      if(k==='head'&&!id&&t+j>334)alpha*=clamp((392-j-t)/58,0,1);
      if((k==='pony'||k==='head'&&id)){
        const boundary=306+clamp((j-156)*.09,-12,13);
        if(k==='pony')alpha*=clamp((boundary+27-i)/22,0,1);
        else alpha*=clamp((i-boundary+12)/17,0,1);
      }
      if(k==='head'&&id&&l+i>298&&t+j>793)alpha*=clamp((837-j-t)/44,0,1);
      if(k==='bicep'&&ey>0)alpha=cap(ex,ey,id?42:46,25);
      if(k==='arm'&&dy<0)alpha=cap(dx,dy,id?33:45,23);
      if(k==='thigh'&&dy<0)alpha*=cap(dx,dy,58,42);
      if(k==='thigh'&&ey>0)alpha=cap(ex,ey,47,31);
      if(k==='shin'&&dy<0)alpha=cap(dx,dy,45,26);
      if(k==='shin'&&ey>0)alpha*=cap(ex,ey,36,18);
      if(k==='boot'&&dy<-34)alpha*=cap(dx,dy+34,46,39);
      if(k==='body'&&ey>0)alpha*=cap(ex,ey,id?125:140,40);
      bits.data[a]=Math.round(bits.data[a]*alpha);
    }
    c.putImageData(bits,0,0);
    if(k==='body'){
      // Continue the jacket under the arm so a cross-body reach does not
      // expose a hollow socket. The outer lapel remains above this seam.
      const cx=id?651-l:650-l,cy=id?596-t:117-t;
      c.save();c.beginPath();c.ellipse(cx,cy,id?34:46,id?57:61,-.09,0,Math.PI*2);c.clip();
      c.globalCompositeOperation='source-atop';
      const g=c.createLinearGradient(cx-38,cy-30,cx+45,cy+20);
      g.addColorStop(0,id?'#ae335c':'#493241');
      g.addColorStop(.47,id?'#772448':'#372632');
      g.addColorStop(1,id?'#541533':'#211822');
      c.fillStyle=g;c.fillRect(0,0,w,h);c.restore();
    }
    const shade=createCanvas(w,h),s=shade.getContext('2d');
    s.drawImage(img,0,0);s.globalCompositeOperation='source-atop';
    s.fillStyle='rgba(22,12,43,.23)';s.fillRect(0,0,w,h);
    out[k]={img,shade,x:x-l,y:y-t,angle:Math.atan2(u-x,v-y),length:Math.hypot(u-x,v-y)};
  }
  return out;
}

function sketch(ctx,art,{f,p,profile,rect}){
 const v=f.id===1,frame=f.clipFrame,key=f.clip,j=p.j;
 const [hip,chest,head]=j;
 const sync=f.action?.move?.strikes?.find(s=>frame>=s.frame&&frame<s.frame+(s.active||1));
 const crease=['idle','walk','walkBack','guard','crouch','lowguard'].includes(key);
 const downed=f.pose==='down',legMove=['kick','closeKick','sweep','airKick','afterimage','neonCyclone'].includes(key);
 const marker=rect.contact??rect.tip;
 function tile(k,from,angle,width,height,back){
   const t=art[k];
   ctx.save();ctx.translate(from[0],-from[1]);ctx.rotate(angle);
   ctx.scale(width,height);ctx.drawImage(back?t.shade:t.img,-t.x,-t.y);
   ctx.restore();
 }
 function skin(k,from,to,width,back=false){
   const t=art[k],a=bearing(from,to)-t.angle;
   tile(k,from,-a,width,Math.max(1,len(from,to))/t.length,back);
 }
 function joint(a,b,r,color){
   ctx.save();ctx.strokeStyle=color;ctx.lineWidth=2*r;ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(a[0],-a[1]);ctx.lineTo(b[0],-b[1]);ctx.stroke();ctx.restore();
 }
 const turn=profile.lean,angle=profile.angle;
 const baseShoulder=join(p.nearShoulder,p.farShoulder,.5);
 const offset=v?23:28,joinSpine=add(hip,1,-7);
 const torsoStart=add(baseShoulder,-1,-4),neckBase=down(torsoStart,turn,-2);
 function leg(back){
  const near=!back,knee=j[near?9:7],foot=j[near?10:8];
  const ft=back?p.farFoot:p.nearFoot,other=back?p.farHip:p.nearHip;
  const at=add(join(other,hip,.4),Math.cos(turn)*(back?-9:10),-Math.sin(turn)*(back?-9:10));
  const b=join(knee,at,.015),ankle=[foot[0],foot[1]];
  if(crease){
   b[0]=back?b[0]-8:Math.min(b[0]+(v?2:8),v?43:24);
  }
  const width=v?.46:.47,slant=Math.atan2(ankle[0]-b[0],b[1]-ankle[1]);
  const grounded=foot[1]<=18&&(!legMove||foot[1]<17.9),tense=near&&legMove&&sync;
  const pitch=grounded?0:clamp(-(ft?.pitch||0),-1.57,1.65);
  let heading=pitch;
  let xf=near?(v?.317:.323):(v?.27:.245),yf=v?.348:.373;
  // Foreshorten near boots under bent knees; the sole stays at its mark.
  if(crease&&near)xf=v?.225:.22;
  if(tense){
    const x=marker[0]-foot[0],y=marker[1]-foot[1];
    heading=Math.atan2(-y,x)-(v?.16:.21);
    xf=clamp((Math.hypot(x,y)+7)/(v?106:110),.294,.474);
  }
  const lower=down(ankle,-heading,-14),link=join(down(ankle,slant,-4),lower,.43);
  joint(at,b,v?13:15,'#372939');
  joint(b,link,v?10:11,'#2e2633');
  joint(link,ankle,v?10:11,'#332437');
  skin('thigh',at,b,width,back);
  skin('shin',b,link,v?.397:.39,back);
  tile('boot',ankle,heading,xf,yf,back);
 }
 function arm(back){
   const root=back?p.farShoulder:p.nearShoulder;
   const elbow=j[back?3:5].slice(0,2),hand=j[back?4:6].slice(0,2);
   const turnWidth=Math.cos(turn)*offset;
   const socket=add(torsoStart,(back?1:-1)*turnWidth,(back?-1:1)*Math.sin(turn)*offset);
   const stretch=clamp((len(socket,elbow)-(v?47:52))/25,0,1);
   const shoulder=join(root,socket,back?.58:.92-.84*stretch);
   const aimed=sync&&!legMove&&!f.action.move.projectile&&(v&&key==='punch'?back:!back);
   // Continue the same guard into windup and recovery. Avoid crossing
   // through the other player's fists at minimum standing separation.
   const settling=key==='guard'||key==='lowguard'||key==='crouch';
   const blend=settling?clamp(1-frame/4,0,1):crease?1:
     f.action&&!sync?clamp(1-Math.min(frame,f.action.move.duration-1-frame)/4,0,1):0;
   if(blend){
      elbow[0]+=(back?(v?-29:2):-14)*blend;elbow[1]+=6*blend;
      hand[0]+=(back?(v?-36:-5):3)*blend;hand[1]+=(back?6:12)*blend;
   }
   if(aimed&&len(hand,marker)>33){
      const delta=join(hand,marker,.55);
      hand[0]=delta[0];hand[1]=delta[1];
   }
   // Carry the elbow into a long cross instead of stretching the upper arm.
   const reachLimit=v?55:63;
   if(len(shoulder,elbow)>reachLimit){
      const target=join(shoulder,hand,.51),goal=join(elbow,target,.55);
      [elbow[0],elbow[1]]=join(shoulder,goal,Math.min(1,reachLimit/len(shoulder,goal)));
   }
   const heading=bearing(elbow,hand);
   const color=v?'#762041':'#9e4e37';
   joint(shoulder,elbow,v?9:11,color);
   joint(elbow,hand,v?7:10,'#a4503a');
   skin('bicep',shoulder,elbow,v?.279:.36,back);
   skin('arm',elbow,hand,v?.30:.35,back);
   let tilt=heading-art.hand.angle;
   const reach=aimed?clamp((len(hand,marker)+5)/80,.224,.319):(v?.247:.288);
   if(aimed&&len(hand,marker)>6)tilt=bearing(hand,marker)-art.hand.angle;
   tile('hand',hand,-tilt,v?.261:.301,reach,back);
 }
 function body(){
   joint(neckBase,join(neckBase,head,.72),v?10.5:13,v?'#a8533c':'#914329');
   const tail=joinSpine;
   joint(hip,add(hip,0,-4),v?21:25,'#352534');
   skin('body',torsoStart,tail,v?.248:.31);
   const face=add(head,v?5:-2,v?15:1);
   const tilt=downed?angle:clamp(angle*.35,-.58,.49);
   const factor=v?.218:.176;
   if(v){
     const dx=-73*factor,dy=-84*factor;
     const phase=frame*Math.PI/8;
     const wave=crease?.054*Math.sin(phase-.35):.15*Math.sin(f.t*Math.PI*2)*Math.sin(f.t*Math.PI);
     const origin=add(face,dx*Math.cos(tilt)-dy*Math.sin(tilt),-dx*Math.sin(tilt)-dy*Math.cos(tilt));
     tile('pony',origin,tilt+wave,factor,factor);
   }
   tile('head',face,tilt,factor,factor);
 }
 leg(true);arm(true);leg(false);body();arm(false);
}

module.exports={sketch,inks,slug,base};

// Pack full cells only; range variants may share anticipation and return
// frames but never borrow timing, strike marks or authored foot positions.
const PEN=2,margin=3,ox=363,oy=493;
async function paintOne(target,id,sampler,plate){
  const out=path.join(target,slug[id]);fs.mkdirSync(out,{recursive:true});
  const meta=JSON.parse(fs.readFileSync(path.join(base,'dist/assets/roster-baked',slug[id],'fighter.json')));
  const scale=id?.94:.96;
  const atlas={...meta,scale,atlases:[],clips:{}};
  const art=inks(plate,id),cache=new Map();
  const canvas=createCanvas(PEN*700,PEN*622),ctx=canvas.getContext('2d');
  const W=canvas.width,H=canvas.height,max=1536;
  let x=0,y=0,row=0,sheetWidth=0,tiles=[];
  async function save(){
    if(!tiles.length)return;
    const page='paint-'+atlas.atlases.length+'.webp';
    await sharp({create:{width:sheetWidth,height:y+row,channels:4,background:'#0000'}}).composite(tiles)
       .webp({quality:80,effort:3,smartSubsample:true,alphaQuality:92}).toFile(path.join(out,page));
    atlas.atlases.push(page);x=0;y=0;row=0;sheetWidth=0;tiles=[];
  }
  for(const [key,frames] of Object.entries(meta.clips)){
    const cells=atlas.clips[key]=[];
    for(const [i,frame] of frames.entries()){
      const sample=sampler(meta,key,i),{f}=sample;
      ctx.resetTransform();ctx.clearRect(0,0,W,H);
      ctx.scale(PEN,PEN);ctx.translate(ox,oy);
      sketch(ctx,art,sample);
      const pixels=canvas.data();
      let l=W,t=H,r=0,b=0;
      for(let j=0,p=3;j<H;j++)for(let k=0;k<W;k++,p+=4){
        if(pixels[p]<6)continue;
        if(k<l)l=k;if(k>=r)r=k+1;if(j<t)t=j;if(j>=b)b=j+1;
      }
      if(l<1||r>=W||t<1||b>=H||l===W)throw Error('Unbounded pose '+meta.slug+':'+key+':'+i);
      const w=Math.ceil((r-l)*scale/PEN),h=Math.ceil((b-t)*scale/PEN);
      const crop=ctx.getImageData(l,t,r-l,b-t).data;
      const rgba=await sharp(Buffer.from(crop.buffer,crop.byteOffset,crop.byteLength),{raw:{width:r-l,height:b-t,channels:4}})
        .resize(w,h,{fit:'fill'}).extend({top:margin,bottom:margin,left:margin,right:margin,background:'#0000'})
        .raw().toBuffer();
      const width=w+margin*2,height=h+margin*2,raw={width,height,channels:4};
      // Permit the fall to clear the floor as a unit before settling.
      const grounded=f.clip==='down'&&f.clipFrame>=9&&f.clipFrame<=22||
        f.clip==='throwTaken'&&f.clipFrame>=21&&f.clipFrame<=29;
      let py=Math.round((oy-t/PEN)*scale)+margin;
      if(grounded)py=h+margin;
      const cell={...frame,w:width,h:height,px:Math.round((ox-l/PEN)*scale)+margin,py};
      if(key==='idle'&&i===0){
         const {a,x,y,...still}=cell;
         atlas.fallback={src:'fallback.webp',...still,scale};
         await sharp(rgba,{raw}).webp({quality:91,alphaQuality:100}).toFile(path.join(out,'fallback.webp'));
      }
      const hash=createHash('sha256').update(width+':'+height+':').update(rgba).digest('hex');
      if(cache.has(hash)){cells.push({...cell,...cache.get(hash)});continue;}
      if(x+width>max){y+=row;row=0;x=0;}
      if(y+height>max)await save();
      const pos={a:atlas.atlases.length,x,y};
      cache.set(hash,pos);cells.push({...cell,...pos});tiles.push({input:rgba,raw,left:x,top:y});
      x+=width;sheetWidth=Math.max(x,sheetWidth);row=Math.max(row,height);
    }
  }
  await save();if(atlas.atlases.length>32)throw Error('Too many pages');
  fs.writeFileSync(path.join(out,'fighter.json'),JSON.stringify(atlas));
  console.log(meta.slug,cache.size,'distinct cells',atlas.atlases.length,'pages');
}
async function run(){
  if(!process.env.RIFT_OUT)throw Error('Set RIFT_OUT; see docs/ROSTER-ANIMATION.md');
  const out=path.resolve(process.env.RIFT_OUT);
  if(out.startsWith(path.join(base,'dist')))throw Error('Export to a separate folder first.');
  const sampler=await createSampler(base);
  const plate=await loadImage(path.join(__dirname,'match-plates.png'));
  for(const [id,name] of slug.entries())if(!process.argv[2]||process.argv[2]===name)await paintOne(out,id,sampler,plate);
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
