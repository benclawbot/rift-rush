import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const executablePath=process.env.RIFT_BROWSER_EXECUTABLE;
const require=createRequire(import.meta.url);
const root=new URL('../dist/',import.meta.url);
const url='http://rift-motion-test.local';

test('motion lab renders the baked Vesper on touch WebGL with no GLB request', {
  skip:!executablePath,timeout:45000,
},async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:780,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(r.url()));
  await page.route(url+'/**',route=>route.fulfill({path:fileURLToPath(new URL(new URL(route.request().url()).pathname.slice(1),root))}));
  try{
    await page.goto(url+'/vesper-lab.html?art=vesper-baked&quality=low');
    const canvas=page.locator('canvas[data-renderer=webgl3d][data-vesper-model=baked]');
    await canvas.waitFor({timeout:20000});
    await page.getByText('Baked sprite frames active',{exact:true}).waitFor();
    assert.ok(!requests.some(path=>new URL(path).pathname.endsWith('.glb')));
    assert.ok(requests.some(path=>new URL(path).pathname.endsWith('/vesper.json')));
    const play=page.getByRole('button',{name:'Play sequence',exact:true});
    await play.tap();
    const pause=page.getByRole('button',{name:'Pause',exact:true});
    await pause.waitFor();
    await page.getByRole('button',{name:'Half speed'}).tap();
    assert.equal(await page.getByRole('button',{name:'Half speed'}).getAttribute('aria-pressed'),'true');
    const effects=page.getByRole('button',{name:'Hit effects on',exact:true});
    await effects.tap();
    assert.equal(await page.getByRole('button',{name:'Hit effects off',exact:true}).getAttribute('aria-pressed'),'false');
    await pause.tap();
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
});
