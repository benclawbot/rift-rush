// Optional mobile export: resample entire sheets to one pixel per stage unit.
// Right/bottom padding makes the source dimensions divisible by the scale denominator.
// All rectangle values (including offsets) remain exact fractions.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const source=path.resolve(process.argv[2]||path.join(__dirname,'out'));
const dest=path.resolve(process.argv[3]||path.join(__dirname,'compact'));
const data=JSON.parse(fs.readFileSync(path.join(source,'vesper.json')));
fs.mkdirSync(dest,{recursive:true});
(async()=>{
 const size=Number(data.scale);
 if(size!==1.5&&size!==2)throw Error('Expected a 1.5× or 2× Vesper source atlas');
 const ratio=1/size,den=size===1.5?3:2;
 const dims=await Promise.all(data.atlases.map(async file=>{
    const input=path.join(source,file),output=path.join(dest,file);
    const {width:w,height:h}=await sharp(input).metadata();
    const W=Math.ceil(w/den)*den,H=Math.ceil(h/den)*den;
    const padded=await sharp(input).extend({top:0,left:0,right:W-w,bottom:H-h,background:'#00000000'}).raw().toBuffer();
    const {width,height}=await sharp(padded,{raw:{width:W,height:H,channels:4}}).resize(W*ratio,H*ratio,{kernel:'lanczos3'}).webp({quality:89,alphaQuality:100,effort:2,smartSubsample:true}).toFile(output);
    return {width,height};
 }));
 for(const frames of Object.values(data.clips))for(const rect of frames){
    for(const k of ['x','y','w','h','px','py'])rect[k]*=ratio;
    const {width,height}=dims[rect.a];
    if(rect.x<0||rect.y<0||rect.x+rect.w>width||rect.y+rect.h>height)throw new Error('Invalid compact sprite bounds');
 }
 data.scale*=ratio;
 fs.copyFileSync(path.join(source,'fallback.webp'),path.join(dest,'fallback.webp'));
 fs.writeFileSync(path.join(dest,'vesper.json'),JSON.stringify(data));
 console.log({bytes:[...data.atlases,'fallback.webp','vesper.json'].reduce((s,n)=>s+fs.statSync(path.join(dest,n)).size,0),decoded:dims.reduce((s,{width,height})=>s+width*height*4,0),maxSide:Math.max(...dims.flatMap(d=>[d.width,d.height]))});
})().catch(e=>{console.error(e);process.exitCode=1});

