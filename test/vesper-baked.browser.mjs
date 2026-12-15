import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const executablePath=process.env.RIFT_BROWSER_EXECUTABLE;
const require=createRequire(import.meta.url);
const dist=new URL('../dist/',import.meta.url);
const site='http://localhost:49823';
test('baked menu and practice bypass all Vesper model requests in Canvas and WebGL',{
  skip:executablePath?false:'Set RIFT_BROWSER_EXECUTABLE to run browser tests.',timeout:120000
},async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const query of ['?art=vesper-baked&render=2d','?art=vesper-baked&quality=low']){
      const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
      const errors=[],requests=[];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
      await p.route(site+'/**',route=>{
        const path=new URL(route.request().url()).pathname;requests.push(path);
        return route.fulfill({path:fileURLToPath(new URL(path==='/'?'index.html':path.slice(1),dist))});
      });
      await p.goto(site+'/'+query);
      await p.locator('.home-item').nth(2).tap();
      await p.locator('.pick').nth(1).tap();
      await p.getByText('Baked frames',{exact:true}).waitFor();
      const preview=p.locator('.spotlight-art canvas');
      assert.ok(await preview.evaluate(el=>el.getContext('2d').getImageData(0,0,el.width,el.height).data.some(v=>v>0)));
      for(const title of ['Choose fighter','Choose opponent','Choose stage']){
        await p.getByRole('heading',{name:title}).waitFor();
        await p.locator('.cta').tap();
      }
      await p.locator('#battle[data-vesper-model="baked"]').waitFor();
      assert.equal(await p.locator('#battle').getAttribute('data-renderer'),query.endsWith('2d')?'canvas-2d':'webgl3d');
      assert.equal(requests.filter(path=>path.endsWith('vesper.json')).length,1);
      assert.deepEqual(requests.filter(path=>/\.glb|SkeletonUtils|GLTFLoader/.test(path)),[]);
      assert.deepEqual(errors,[]);
      if(process.env.RIFT_UI_SCREENSHOTS)await p.screenshot({path:process.env.RIFT_UI_SCREENSHOTS+'/vesper-'+(query.endsWith('2d')?'canvas':'webgl')+'.png'});
      await p.close();
    }
  }finally{await browser.close();}
});
