// Paint the whole roster offline. The two plates are original
// generated costume art. The browser only sees ordinary, complete WebP cells.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const sharp=require('sharp');
const {addRanges}=require('./onyx-range.cjs');
const createSampler=require('./paint-poses.cjs');
const base=path.resolve(__dirname,'../..');
const slug=['kai','vesper','onyx','rei'];
const plates=['match-plates.png','onyx-rei-plates.png'];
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
 },{
  head:[56,0,506,461,296,193],body:[549,0,957,463,741,109,752,402,0,43],
  bicep:[1006,0,1225,244,1113,65,1091,200,0,37],
  arm:[1006,158,1225,388,1091,200,1113,376,30,9],
  hand:[1006,330,1225,470,1113,376,1122,455,20,0],
  thigh:[1290,0,1572,244,1430,57,1423,209,39,30],
  shin:[1290,161,1572,381,1423,209,1398,376,24,25],
  boot:[1290,309,1572,466,1398,408,1518,434,19,0],
 },{
  head:[38,472,542,941,308,670],body:[546,472,968,941,744,579,756,872,0,41],
  bicep:[997,473,1232,707,1100,541,1092,666,0,38],
  arm:[997,629,1232,876,1092,666,1097,857,25,13],
  hand:[997,805,1232,941,1097,857,1110,930,18,0],
  thigh:[1301,472,1574,706,1421,526,1416,675,42,35],
  shin:[1301,625,1574,858,1416,675,1396,854,25,19],
  boot:[1301,774,1574,941,1396,886,1514,916,21,0],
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
      if(k==='pony'||k==='head'&&id===1){
        const boundary=306+clamp((j-156)*.09,-12,13);
        if(k==='pony')alpha*=clamp((boundary+27-i)/22,0,1);
        else alpha*=clamp((i-boundary+12)/17,0,1);
      }
      if(k==='head'&&id===1&&l+i>298&&t+j>793)alpha*=clamp((837-j-t)/44,0,1);
      if(k==='head'&&id===2&&t+j>357)alpha*=clamp((415-j-t)/58,0,1);
      if(k==='head'&&id===3&&t+j>819)alpha*=clamp((883-j-t)/64,0,1);
      if(k==='bicep'&&ey>0)alpha=cap(ex,ey,[46,42,55,44][id],25);
      if(k==='arm'&&dy<0)alpha=cap(dx,dy,[45,33,53,39][id],23);
      if(k==='thigh'&&dy<0)alpha*=cap(dx,dy,58,42);
      if(k==='thigh'&&ey>0)alpha=cap(ex,ey,id>=2?55:47,31);
      if(k==='shin'&&dy<0)alpha=cap(dx,dy,id>=2?57:45,id>=2?32:26);
      if(k==='shin'&&ey>0)alpha*=cap(ex,ey,36,18);
      if(k==='boot'&&dy<-34)alpha*=cap(dx,dy+34,46,39);
      if(k==='body'&&ey>0)alpha*=cap(ex,ey,id?125:140,40);
      if(k==='body'&&id>=2&&ey>-21)alpha*=clamp((29-ey)/48,0,1);
      bits.data[a]=Math.round(bits.data[a]*alpha);
    }
    c.putImageData(bits,0,0);
    if(k==='body'){
      // Continue the jacket under the arm so a cross-body reach does not
      // expose a hollow socket. The outer lapel remains above this seam.
      const cx=[650,651,644,638][id]-l,cy=[117,596,120,589][id]-t;
      c.save();c.beginPath();c.ellipse(cx,cy,[46,34,47,46][id],id===1?57:61,-.09,0,Math.PI*2);c.clip();
      c.globalCompositeOperation='source-atop';
      const g=c.createLinearGradient(cx-38,cy-30,cx+45,cy+20);
      g.addColorStop(0,['#493241','#ae335c','#51333a','#2e2a44'][id]);
      g.addColorStop(.47,['#372632','#772448','#362334','#1d1a30'][id]);
      g.addColorStop(1,['#211822','#541533','#231824','#120e1b'][id]);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      if(id>=2){
        // When the shoulder turns toward the viewer the back of the jacket
        // shows. Continue its actual stitched cloth and harness through the
        // socket rather than leaving an unlit hollow circle in the artwork.
        const x=id===2?759:714,y=id===2?207:579;
        c.drawImage(plate,x,y,97,136,cx-49,cy-68,98,136);
        c.fillStyle='rgba(12,6,25,.23)';c.fillRect(0,0,w,h);
      }
      c.restore();
    }
    const shade=createCanvas(w,h),s=shade.getContext('2d');
    s.drawImage(img,0,0);s.globalCompositeOperation='source-atop';
    s.fillStyle='rgba(22,12,43,.23)';s.fillRect(0,0,w,h);
    out[k]={img,shade,x:x-l,y:y-t,angle:Math.atan2(u-x,v-y),length:Math.hypot(u-x,v-y)};
  }
  return out;
}

function sketch(ctx,art,{f,p,profile,rect}){
 const v=f.id===1,stone=f.id===2,rei=f.id===3,frame=f.clipFrame,key=f.clip,j=p.j;
 const [hip,,head]=j;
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
 const offset=stone?35:rei?27:v?23:28,joinSpine=add(hip,1,-7);
 const torsoStart=add(baseShoulder,-1,-4),neckBase=down(torsoStart,turn,-2);
 function leg(back){
  const near=!back,knee=j[near?9:7],foot=j[near?10:8];
  const ft=back?p.farFoot:p.nearFoot,other=back?p.farHip:p.nearHip;
  const at=add(join(other,hip,.4),Math.cos(turn)*(back?-9:10),-Math.sin(turn)*(back?-9:10));
  const b=join(knee,at,.015),ankle=[foot[0],foot[1]];
  if(crease){
   if(!stone)b[0]=back?b[0]-8:Math.min(b[0]+(v?2:8),v?43:24);
  }
  const width=stone?.493:rei?.432:v?.46:.47,slant=Math.atan2(ankle[0]-b[0],b[1]-ankle[1]);
  const grounded=foot[1]<=18&&(!legMove||foot[1]<17.9),tense=near&&legMove&&sync;
  const pitch=grounded?0:clamp(-(ft?.pitch||0),-1.57,1.65);
  let heading=pitch;
  let xf=near?(v?.317:.323):(v?.27:.245),yf=v?.348:.373;
  // Foreshorten near boots under bent knees; the sole stays at its mark.
  if(crease&&near)xf=v?.225:.22;
  if(stone){xf=near?(crease?.246:.321):.268;yf=.368;}
  if(rei){xf=near?(crease?.214:.301):.243;yf=.365;}
  if(tense){
    const x=marker[0]-foot[0],y=marker[1]-foot[1];
    heading=Math.atan2(-y,x)-(v?.16:.21);
    // Show the underside of a side kick. The marked toe stays in the
    // boot, not beyond it, while the ankle joins the shin at all ranges.
    if((rei||stone)&&key==='kick'){
      heading=-1.06;
      yf=.47;
    }
    xf=clamp((Math.hypot(x,y)+7)/(stone||rei?119:v?106:110),.294,.474);
  }
  const lower=down(ankle,-heading,-14),link=join(down(ankle,slant,-4),lower,.43);
  joint(at,b,v?13:15,stone?'#252132':rei?'#242035':'#372939');
  joint(b,link,v?10:11,'#2e2633');
  joint(link,ankle,v?10:11,'#332437');
  skin('thigh',at,b,width,back);
  skin('shin',b,link,stone?.416:rei?.355:v?.397:.39,back);
  tile('boot',ankle,heading,xf,yf,back);
 }
 function arm(back){
   const root=back?p.farShoulder:p.nearShoulder;
   const elbow=j[back?3:5].slice(0,2),hand=j[back?4:6].slice(0,2);
   const turnWidth=Math.cos(turn)*offset;
   const socket=add(torsoStart,(back?1:-1)*turnWidth,(back?-1:1)*Math.sin(turn)*offset);
   const stretch=clamp((len(socket,elbow)-(v?47:52))/25,0,1);
   const shoulder=join(root,socket,back?.58:.92-.84*stretch);
   if(!back&&(stone||rei)){
     // Roll the near deltoid with the turn, capping travel across the harness.
     const pull=clamp((len(socket,elbow)-(stone?72:61))/28,0,1);
     const elbowDir=bearing(socket,elbow);
     const moving=down(socket,elbowDir,pull*(stone?27:21));
     const projected=join(socket,moving,.9);
     shoulder[0]=projected[0];shoulder[1]=projected[1];
   }
   const offhand=(v||rei)&&key==='punch'||rei&&key==='phantomRush'&&frame>=20&&frame<=26;
   const aimed=sync&&!legMove&&!f.action.move.projectile&&back===offhand;
   // Continue the same guard into windup and recovery. Avoid crossing
   // through the other player's fists at minimum standing separation.
   const settling=key==='guard'||key==='lowguard'||key==='crouch';
   const blend=settling?clamp(1-frame/4,0,1):crease?1:
     f.action&&!sync?clamp(1-Math.min(frame,f.action.move.duration-1-frame)/4,0,1):0;
   if(blend&&stone){
      // Fold the lead glove into the guard and show the gold bracer clear
      // of the beard. Don't move Onyx's special kick intercept.
      elbow[0]+=(back?-19:1)*blend;
      hand[0]+=(back?-28:-11)*blend;
      hand[1]+=(back?-10:0)*blend;
   }else if(blend&&rei){
      elbow[0]+=(back?4:-6)*blend;
      hand[0]+=(back?1:-8)*blend;
      hand[1]+=(back?8:12)*blend;
   }else if(blend){
      elbow[0]+=(back?(v?-29:2):-14)*blend;elbow[1]+=6*blend;
      hand[0]+=(back?(v?-36:-5):3)*blend;hand[1]+=(back?6:12)*blend;
   }
   if(aimed&&len(hand,marker)>33){
      const delta=join(hand,marker,.55);
      hand[0]=delta[0];hand[1]=delta[1];
   }
   // Carry the elbow into a long cross instead of stretching the upper arm.
   const reachLimit=stone?80:rei?62:v?55:63;
   if(len(shoulder,elbow)>reachLimit){
      const target=join(shoulder,hand,.51),goal=join(elbow,target,.55);
      [elbow[0],elbow[1]]=join(shoulder,goal,Math.min(1,reachLimit/len(shoulder,goal)));
   }
   const heading=bearing(elbow,hand);
   if(rei&&settling){
     const high=1-blend;
     elbow[1]+=high*13;hand[1]+=high*(back?24:25);
     if(!back)hand[0]+=high*9;
   }
   const color=stone?'#6f3525':rei?'#282638':v?'#762041':'#9e4e37';
   joint(shoulder,elbow,v?9:11,color);
   joint(elbow,hand,v?7:10,stone?'#6f3525':'#a4503a');
   skin('bicep',shoulder,elbow,stone?.403:rei?.310:v?.279:.36,back);
   skin('arm',elbow,hand,stone?.407:rei?.329:v?.30:.35,back);
   let tilt=heading-art.hand.angle;
   const reach=aimed?clamp((len(hand,marker)+5)/80,stone?.304:.224,stone||rei?.353:.319):(stone?.343:rei?.267:v?.247:.288);
   if(aimed&&len(hand,marker)>6)tilt=bearing(hand,marker)-art.hand.angle;
   tile('hand',hand,-tilt,stone?.368:rei?.294:v?.261:.301,reach,back);
 }
 function body(){
   joint(neckBase,join(neckBase,head,.72),stone?17:v?10.5:13,stone?'#6f382c':rei?'#252339':v?'#a8533c':'#914329');
   const tail=joinSpine;
   joint(hip,add(hip,0,-4),stone?21:rei?15:v?21:25,stone?'#292336':rei?'#302d45':'#352534');
   skin('body',torsoStart,tail,stone?.361:rei?.275:v?.248:.31);
   const face=add(head,stone?-5:v?5:-2,stone?2:v?15:1);
   const tilt=downed?angle:clamp(angle*.35,-.58,.49);
   const factor=stone?.194:rei?.177:v?.218:.176;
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
  addRanges(meta);
  const scale=[.96,.94,.90,.94][id];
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
    for(let i=0;i<frames.length;i++){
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
      const cell={...sample.rect,w:width,h:height,px:Math.round((ox-l/PEN)*scale)+margin,py};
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
  const selected=process.argv[2];
  if(selected&&!slug.includes(selected))throw Error('Unknown fighter '+selected);
  for(const [id,name] of slug.entries()){
    if(selected&&selected!==name)continue;
    const plate=await loadImage(path.join(__dirname,plates[id>>1]));
    await paintOne(out,id,sampler,plate);
  }
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
