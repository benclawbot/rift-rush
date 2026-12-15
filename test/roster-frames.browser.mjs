import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {stat} from 'node:fs/promises';
const exe=process.env.RIFT_BROWSER_EXECUTABLE;
const require=createRequire(import.meta.url);
const dist=new URL('../dist/',import.meta.url);
const site='http://localhost:49823';
const slugs=['kai','vesper','onyx','rei'];
const builtin=s=>fileURLToPath(new URL(s,dist));
test('default mobile matches never fetch a rig and only load the selected pair; legacy URL enters the same game',{
  skip:exe?false:'Set RIFT_BROWSER_EXECUTABLE to run.',timeout:120000
},async t=>{
  if(!(await Promise.all(slugs.map(id=>stat(builtin('assets/roster-baked/'+id+'/fighter.json')).catch(()=>null)))).every(Boolean)){
    t.skip('Run after all four production frame packs are integrated.');return;
  }
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const testCase of [{q:'?quality=low',p1:0,p2:1,renderer:'webgl3d'},{q:'?art=vesper-v8&render=2d',p1:2,p2:3,renderer:'canvas-2d'}]){
      const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
      const requests=[],errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.route(site+'/**',async route=>{
        const path=new URL(route.request().url()).pathname;requests.push(path);
        if(path.endsWith('/fighter.json'))await new Promise(r=>setTimeout(r,550));
        return route.fulfill({path:builtin(path==='/'?'index.html':path.slice(1))});
      });
      await p.goto(site+'/'+testCase.q);
      assert.ok(!new URL(p.url()).searchParams.has('art'));
      await p.locator('.home-item').nth(2).tap();
      const select=async n=>{
        const current=(await p.locator('[data-preview-title]').textContent()).toLowerCase();
        if(current!==slugs[n])await p.locator('.pick').nth(n).tap();
      };
      await select(testCase.p1);
      assert.equal(requests.filter(x=>x.endsWith('/fighter.json')).length,0);
      await p.locator('.cta').tap();
      await p.getByRole('heading',{name:'Choose opponent'}).waitFor();
      await select(testCase.p2);
      await p.locator('.cta').tap();
      await p.getByRole('heading',{name:'Choose stage'}).waitFor();
      await p.locator('.cta').tap();
      await p.locator('#battle[data-fighter-art="baked"]').waitFor();
      assert.equal(await p.locator('#battle').getAttribute('data-renderer'),testCase.renderer);
      const manif=requests.filter(x=>x.endsWith('/fighter.json')).map(s=>s.split('/').at(-2)).sort();
      assert.deepEqual(manif,[slugs[testCase.p1],slugs[testCase.p2]].sort());
      assert.deepEqual(requests.filter(s=>/\.glb|GLTFLoader|SkeletonUtils|fight-models3d|fight-pose3d|vesper-motion|fighters\.js$/.test(s)),[]);
      await p.locator('#taps [data-hit=kick]').tap();
      await p.waitForFunction(()=>/kick/i.test(document.querySelector('#practice-hud').innerText));
      assert.deepEqual(errors,[]);
      await p.close();
    }
  }finally{await browser.close();}
});
