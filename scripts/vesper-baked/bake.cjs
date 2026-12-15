// Offline render only; no Three dependency needed in deployed sprite viewer.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp'),{chromium}=require('playwright');
const root=path.resolve(process.env.RIFT_ROOT||'dist');
const dest=path.join(__dirname,'out');
const executablePath=process.env.CHROMIUM||chromium.executablePath();
fs.mkdirSync(dest,{recursive:true});
const args=['--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const scale=2, W=1024,H=1000, pivotX=480,pivotY=700;
const source='http://localhost:49479';
const counts={idle:16,kick:25,closeKick:25,throwTaken:40,walk:16,punch:19};
const keyFrames={idle:[0,4,8,12],kick:[4,6,8,9,11,14,16],closeKick:[6,7,8,9,10,12,14,16],throwTaken:[0,3,6,10,14,18,21,22,24,26,29,31,33,35,37,39],walk:[0,4,8,12],punch:[3,7,10,15]};
(async()=>{
 const browser=await chromium.launch({executablePath,args});
 try{
  const page=await browser.newPage({viewport:{width:W,height:H}});
  page.on('pageerror',e=>console.error(e.message));
  page.on('console',e=>{if(e.type()==='error')console.error(e.text())});
  await page.route(source+'/**',r=>{
   const {pathname:p}=new URL(r.request().url());
   if(p==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
   if(p==='/keys.js')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,'keys.js'),'utf8')});
   if(p==='/vesper-rig3d.js'){
    let body=fs.readFileSync(path.join(root,p),'utf8');
    body=body.replace("ankle.y+=Math.max(0,-(f.y||0)-ankle.y-low);"," ");
    return r.fulfill({contentType:'text/javascript',body});
   }
   return r.fulfill({path:path.join(root,p)});
  });
  await page.goto(source+'/');
  await page.evaluate(async({scale,W,H,pivotX,pivotY})=>{
   const [T,rig,{sample}]=await Promise.all([import('./vendor/three.module.js'),import('./vesper-rig3d.js'),import('./keys.js')]);
   if(!await rig.preloadVesperV7())throw Error('Original weighted Vesper mesh could not load.');
   const scene=new T.Scene(),model=rig.makeVesperV7();
   // Lock the top of the cargo pants to the waistband and soften the leg seam.
   const seams=[];
   model.root.traverse(mesh=>{
     if(!mesh.isSkinnedMesh||!/^(05|01)/.test(mesh.material.name))return;
     const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
     const baseIndex=skinIndex.clone(),baseWeight=skinWeight.clone();
     const id=n=>mesh.skeleton.bones.findIndex(b=>b.name.replaceAll('.','')===n);
     const left=id('ThighL'),right=id('ThighR'),pelvis=id('Pelvis');
     if(Math.min(left,right,pelvis)<0)throw Error('Waistband controls unavailable.');
     for(let i=0;i<position.count;i++){
       const x=position.getX(i),y=position.getY(i);
       if(y<.75||y>1.008||Math.abs(x)>.255)continue;
       const seam=Math.max(0,1-Math.abs(x)/.105);
       const u=Math.max(0,Math.min(1,(y-.804+seam*.049)/.171)),p=u*u*(3-2*u);
       skinIndex.setXYZW(i,pelvis,x<0?right:left,0,0);
       skinWeight.setXYZW(i,p,1-p,0,0);
     }
     seams.push({geometry:mesh.geometry,baseIndex,baseWeight,skinIndex,skinWeight});
   });
   const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true});
   renderer.setSize(W,H,false);renderer.setClearColor(0x000000,0);
   renderer.outputColorSpace=T.SRGBColorSpace;
   renderer.toneMapping=T.ACESFilmicToneMapping;
   renderer.toneMappingExposure=1.32;
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
   const camera=new T.OrthographicCamera(-pivotX/scale,(W-pivotX)/scale,pivotY/scale,(pivotY-H)/scale,1,4000);
   camera.position.set(0,0,2000);
   const key=new T.DirectionalLight(0xffdeb9,3.35);key.position.set(460,460,335);key.target.position.set(0,137,0);
   key.castShadow=true;Object.assign(key.shadow.camera,{left:-236,right:236,top:224,bottom:-224,near:40,far:1000});key.shadow.camera.updateProjectionMatrix();
   key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.6;key.shadow.bias=-.0007;key.shadow.radius=2;
   const edge=new T.DirectionalLight(0xff539c,6.4);edge.position.set(-340,120,-283);
   const fill=new T.DirectionalLight(0x9dbdff,1.05);fill.position.set(-133,208,300);
   const blue=new T.DirectionalLight(0x68aaff,4.0);blue.position.set(350,330,-280);
   scene.add(model.root,key,key.target,edge,fill,blue,new T.HemisphereLight(0xffefff,0x675785,1.8));
   const ctx=document.createElement('canvas');ctx.width=W;ctx.height=H;
   const copy=ctx.getContext('2d',{willReadFrequently:true});
   window.getFrame=(type,frame)=>{
     const {pose,feet,tip}=sample(type,frame);
     const special=type==='closeKick'&&frame>=6&&frame<=16;
     for(const q of seams){
       q.geometry.setAttribute('skinIndex',special?q.skinIndex:q.baseIndex);
       q.geometry.setAttribute('skinWeight',special?q.skinWeight:q.baseWeight);
     }
     model.update(pose,0,{});
     renderer.render(scene,camera);
     copy.clearRect(0,0,W,H);
     copy.drawImage(renderer.domElement,0,0);
     const data=copy.getImageData(0,0,W,H).data;
     let l=W,t=H,r=0,b=0;
     for(let y=0,i=3;y<H;y++)for(let x=0;x<W;x++,i+=4){
      if(data[i]<2)continue;
      if(x<l)l=x;if(y<t)t=y;if(x>=r)r=x+1;if(y>=b)b=y+1;
     }
     if(type==='throwTaken'&&frame>=18)b=Math.min(b,701);if(!l||!t||r===W||b===H||l===W)throw Error('Crop / blank error: '+[type,frame,l,t,r,b]);
     const out=document.createElement('canvas'),w=out.width=r-l+6,h=out.height=b-t+6;
     out.getContext('2d').drawImage(ctx,-l+3,-t+3);
     return {image:out.toDataURL('image/png').split(',')[1],w,h,px:pivotX-l+3,py:pivotY-t+3,feet,tip};
   };
  },{scale,W,H,pivotX,pivotY});
  const cuts=[], probe=process.argv.includes('--probe'), result={scale,atlases:[],clips:{}};
  for(const type of Object.keys(counts)){
   if(process.argv.some(e=>counts[e])&&!process.argv.includes(type))continue;
   const ids=probe?keyFrames[type]:[...Array(counts[type]).keys()];
   const clip=result.clips[type]=[], max=2048;
   let x=0,y=0,row=0,tiles=[],width=0;
   async function saveSheet(){
     if(!tiles.length)return;
     const filename='vesper-'+type+'-'+result.atlases.length+'.webp';
     await sharp({create:{width,height:y+row,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(tiles).webp({quality:94,alphaQuality:100,effort:3,smartSubsample:true}).toFile(path.join(dest,filename));
     result.atlases.push(filename);x=0;y=0;row=0;width=0;tiles=[];
   }
   for(const frame of ids){
     if(!probe && type==='closeKick' && result.clips.kick && (frame<6||frame>16)){clip.push(result.clips.kick[frame]);continue;}
     const {image,...meta}=await page.evaluate(([type,frame])=>window.getFrame(type,frame),[type,frame]);
     const input=Buffer.from(image,'base64'),{w,h,px,py}=meta;
     if(type==='idle'&&!frame){await sharp(input).webp({quality:93}).toFile(path.join(dest,'fallback.webp'));console.log(meta)}
     if(x+w>max){x=0;y+=row;row=0;}
     if(y+h>max)await saveSheet();
     tiles.push({input,top:y,left:x});clip.push({...meta,a:result.atlases.length,x,y});x+=w;row=Math.max(row,h);width=Math.max(width,x);
     const ww=280,hh=232,cols=5,i=cuts.length/2;
     cuts.push({input:await sharp(input).resize(Math.round(w*.302)).png().toBuffer(),top:Math.floor(i/cols)*hh+211-Math.round(py*.302),left:i%cols*ww+121-Math.round(px*.302)});
     cuts.push({input:Buffer.from('<svg width="280" height="232"><text font-family="DejaVu Sans" x="8" y="16" font-size="12" fill="white">'+type+' '+frame+'</text><path d="M0,211 h280" stroke="#acaeb6" stroke-width="1" opacity=".35"/></svg>'),left:i%cols*ww,top:Math.floor(i/cols)*hh});
   }
   if(!probe)await saveSheet();
   console.log(type,clip.length);
  }
  const board=probe?'probe':'atlas';
  if(!probe)fs.writeFileSync(path.join(dest,'vesper.json'),JSON.stringify(result));
  await sharp({create:{width:1400,height:Math.ceil(cuts.length/10)*232,channels:3,background:'#46435a'}}).composite(cuts).png().toFile(path.join(__dirname,board+'.png'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

