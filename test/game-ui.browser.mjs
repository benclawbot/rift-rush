import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {stat} from 'node:fs/promises';

import {roster,stages} from '../dist/catalog.js';
const executablePath=process.env.RIFT_BROWSER_EXECUTABLE;
const screenshots=process.env.RIFT_UI_SCREENSHOTS;
const require=createRequire(import.meta.url);
const dist=new URL('../dist/',import.meta.url);
const site='http://localhost:49823';
const overlaps=(a,b)=>a.x<b.right-.1&&b.x<a.right-.1&&a.y<b.bottom-.1&&b.y<a.bottom-.1;

async function gamePage(browser,options,query=''){
  const page=await browser.newPage(options);
  await page.route(site+'/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill({path:fileURLToPath(new URL(path==='/'?'index.html':path.slice(1),dist))});
  });
  await page.goto(site+'/'+query);
  await page.locator('.home-item').first().waitFor();
  return page;
}
async function photo(page,name){
  if(screenshots)await page.screenshot({path:screenshots+'/'+name+'.jpg',quality:82,animations:'disabled'});
}
async function enterTraining(page,touch=false){
  const confirm=async()=>page.locator('.cta')[touch?'tap':'click']();
  await page.locator('.home-item').nth(2)[touch?'tap':'click']();
  await page.getByRole('heading',{name:'Choose fighter'}).waitFor();
  if(touch){
    await page.locator('.pick').nth(2).tap();
    await page.getByRole('heading',{name:'Choose fighter'}).waitFor();
    assert.equal(await page.locator('[data-preview-title]').textContent(),roster[2].name);
  }
  await confirm();
  await page.getByRole('heading',{name:'Choose opponent'}).waitFor();
  await confirm();
  await page.getByRole('heading',{name:'Choose stage'}).waitFor();
  return confirm;
}

test('Rift Rush mobile layout, preview, and 3D vs Canvas training state',{
  skip:executablePath?false:'Set RIFT_BROWSER_EXECUTABLE and install Playwright for browser UI QA.',
  timeout:90000,
},async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    if(screenshots)await stat(screenshots);
    const options={viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'};
    const fallback=await gamePage(browser,options,'?render=2d');
    await fallback.locator('.home-item').nth(3).tap();
    await fallback.getByText('Requested 2D mode.',{exact:true}).waitFor();
    await photo(fallback,'options-2d-portrait');
    await fallback.getByRole('button',{name:'Main menu',exact:true}).tap();
    const confirm=await enterTraining(fallback,true);
    assert.match(await fallback.locator('.spotlight-art').evaluate(el=>getComputedStyle(el).backgroundImage),/stage-previews/);
    await fallback.locator('.pick').nth(2).tap();
    assert.equal(await fallback.locator('[data-preview-title]').textContent(),stages[2]);
    await photo(fallback,'stage-2d-portrait');
    await confirm();
    await fallback.locator('#game[data-match-dom][data-practice-dom]').waitFor();
    assert.equal(await fallback.locator('#battle').getAttribute('data-renderer'),'canvas-2d');
    assert.equal(await fallback.locator('#battle').getAttribute('data-renderer-reason'),'selected');
    const viewports=[[320,568],[360,640],[390,844],[430,932],[768,1024],[568,320],[667,375],[741,360],[844,390],[932,430],[1024,768]];
    for(const [width,height] of viewports){
      await fallback.setViewportSize({width,height});
      const bounds=await fallback.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect().toJSON();
        resolve({arena:rect('#battle'),hud:rect('#fight-hud'),practice:rect('#practice-hud'),controls:[
          rect('#stick'),rect('#utility .pause'),
          ...Array.from(document.querySelectorAll('#taps button'),b=>b.getBoundingClientRect().toJSON()),
        ]});
      })));
      const {arena,hud,practice,controls}=bounds,label=width+'×'+height;
      assert.ok(arena.width>0&&Math.abs(arena.width/arena.height-16/9)<.004,'bad arena aspect '+label);
      const blocks=[arena,hud,practice,...controls];
      for(const [i,block] of blocks.entries()){
        assert.ok(block.width>0&&block.x>=-.1&&block.y>=-.1&&block.right<=width+.1&&block.bottom<=height+.1,'offscreen '+i+' at '+label+' '+JSON.stringify(block));
        for(const [j,other] of blocks.slice(0,i).entries())
          assert.ok(!overlaps(other,block),'overlap at '+label+' between '+j+' and '+i+' '+JSON.stringify([other,block]));
      }
      assert.equal(await fallback.getByRole('meter',{name:'Player 1 health'}).getAttribute('aria-valuetext'),'100%');
      if(width===390||width===844)await photo(fallback,'training-mobile-'+width);
    }
    await fallback.close();
    const mobile3D=await gamePage(browser,options,'?quality=low');
    const confirm3d=await enterTraining(mobile3D,true);
    await mobile3D.getByText('Live stage',{exact:true}).waitFor({timeout:15000});
    await confirm3d();
    await mobile3D.locator('#battle[data-renderer=webgl3d]').waitFor({timeout:15000});
    await photo(mobile3D,'training-mobile-webgl3d');
    await mobile3D.getByRole('button',{name:'Pause',exact:true}).tap();
    assert.equal(await mobile3D.locator('#fight-hud').isVisible(),false);
    await mobile3D.close();
  }finally{await browser.close()}
});
