import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const executablePath=process.env.RIFT_BROWSER_EXECUTABLE;
const require=createRequire(import.meta.url);
const dist=new URL('../dist/',import.meta.url);
const fixture=`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link href="/style.css" rel="stylesheet"><body><main id="game" data-screen="fight"><canvas id="battle"></canvas><div id="touch"></div><div id="utility"><button class="pause" aria-label="Pause">II</button></div></main><script type="module">import {Input} from '/input.js';window.driver=new Input({onNav(){},onChange(){},onDevice(){},onMap(){}});window.inputReady=true;</script></body></html>`;
const viewports=[
  [320,568],[360,640],[390,844],[430,932],[768,1024],
  [568,320],[667,375],[741,360],[844,390],[932,430],[1024,768],
];
const overlaps=(a,b)=>a.x<b.x+b.width-.01&&b.x<a.x+a.width-.01&&a.y<b.y+b.height-.01&&b.y<a.y+a.height-.01;

test('Chromium touch controls sit outside the picture and have usable tap areas',{
  skip:executablePath?false:'Set RIFT_BROWSER_EXECUTABLE and install Playwright for browser layout QA.',
  timeout:45000,
},async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await page.route('https://rift-layout.test/**',async route=>{
      const loc=new URL(route.request().url());
      if(loc.pathname==='/')return route.fulfill({contentType:'text/html',body:fixture});
      return route.fulfill({path:fileURLToPath(new URL(loc.pathname.slice(1),dist))});
    });
    await page.goto('https://rift-layout.test/');
    await page.waitForFunction(()=>window.inputReady===true);
    for(const [width,height] of viewports){
      await page.setViewportSize({width,height});
      const bounds=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect().toJSON();
        resolve({arena:rect('#battle'),controls:[
          rect('#stick'),rect('#utility .pause'),
          ...Array.from(document.querySelectorAll('#taps button'),b=>b.getBoundingClientRect().toJSON()),
        ]});
      })));
      const {arena,controls}=bounds,label=`${width}×${height}`;
      assert.ok(arena.width>0&&Math.abs(arena.width/arena.height-16/9)<.002,`bad game aspect at ${label}`);
      assert.equal(controls.length,9);
      for(const [i,control] of controls.entries()){
        assert.ok(control.width>=43.9&&control.height>=43.9,`tiny control ${i} at ${label}`);
        assert.ok(control.x>=0&&control.y>=0&&control.right<=width+.01&&control.bottom<=height+.01,`offscreen control ${i} at ${label}`);
        assert.ok(!overlaps(control,arena),`control ${i} covers the match at ${label}`);
        assert.ok(controls.slice(0,i).every(previous=>!overlaps(previous,control)),`control ${i} overlaps another at ${label}`);
      }
      if(height>width){
        const gap=Math.min(...controls.filter((_,i)=>i!==1).map(b=>b.y))-arena.bottom;
        assert.ok(gap>=0&&gap<35,`disconnected portrait dock at ${label}: ${gap}px`);
      }
    }
    await page.setViewportSize({width:390,height:844});
    const cdp=await page.context().newCDPSession(page);
    const stick=await page.locator('#stick').boundingBox();
    const kick=await page.locator('[data-hit=kick]').boundingBox();
    const p1={id:1,x:stick.x+stick.width*.83,y:stick.y+stick.height*.5};
    const p2={id:2,x:kick.x+kick.width*.5,y:kick.y+kick.height*.5};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p1]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p1,p2]});
    const movingAttack=await page.evaluate(()=>window.driver.sample()[0]);
    assert.ok(movingAttack.right&&movingAttack.kick,'two actual pointers must steer and kick together');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    // The CDP acknowledgment can precede DOM pointercancel under load.
    // Wait for the real held state, without draining the sampled edges.
    await page.waitForFunction(()=>!window.driver.touch.right&&!window.driver.touch.kick,undefined,{timeout:1000});
    const afterCancel=await page.evaluate(()=>window.driver.sample()[0]);
    assert.ok(!afterCancel.right&&!afterCancel.kick,'browser cancellation clears both holds');
  }finally{await browser.close()}
});
