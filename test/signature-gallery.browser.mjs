import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const executablePath=process.env.RIFT_BROWSER_EXECUTABLE;
const require=createRequire(import.meta.url);
const root=new URL('../dist/',import.meta.url);
const url='http://rift-reel-test.local';

test('all four replays load, play and switch on a narrow touch screen', {
  skip:!executablePath,timeout:45000,
},async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(url+'/**',route=>route.fulfill({path:fileURLToPath(new URL(new URL(route.request().url()).pathname.slice(1),root))}));
  try{
    await page.goto(url+'/signature-gallery.html?render=2d');
    const canvas=page.locator('canvas[data-renderer=canvas-2d][data-fighter-art=baked]');
    const play=page.getByRole('button',{name:'Play move',exact:true});
    for(const fighter of ['Kai','Vesper','Onyx','Rei']){
      await page.getByRole('button',{name:new RegExp('^'+fighter+' ')}).tap();
      await canvas.waitFor({timeout:15000});
      await play.tap();
      const pause=page.getByRole('button',{name:'Pause',exact:true});
      await pause.tap();
    }
    await page.getByRole('button',{name:'Half speed'}).tap();
    assert.equal(await page.getByRole('button',{name:'Half speed'}).getAttribute('aria-pressed'),'true');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
