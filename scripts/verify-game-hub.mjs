import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const {chromium}=await import(pathToFileURL('C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright/index.mjs'));
const output='dist/step41/hub';await fs.mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'});
const page=await browser.newPage({viewport:{width:390,height:844}});
const errors=[],checks=[];page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(30000);
await page.addInitScript(()=>{window.__viewerEvents=[];window.addEventListener('message',event=>{try{const data=JSON.parse(event.data);if(data.version===1&&data.session)window.__viewerEvents.push(data);}catch{}});});
const button=name=>page.getByRole('button',{name,exact:true});
const navPortrait=()=>page.getByTestId('equipped-nav-portrait').locator('img');
const check=name=>{checks.push(name);console.log(name);};
const screenshot=name=>page.screenshot({path:`${output}/${name}.png`});
async function ready(){await page.waitForFunction(()=>{const action=document.querySelector('[aria-label="Use this runner"]');return (action&&action.getAttribute('aria-disabled')!=='true')||document.querySelector('[aria-label="✓ Equipped"]');});await page.waitForFunction(()=>window.__viewerEvents.some(e=>e.type==='applied'));}
async function stats(){await page.evaluate(()=>{window.__viewerEvents=window.__viewerEvents.filter(e=>e.type!=='stats');});await page.frames().find(f=>f.url()==='about:srcdoc').evaluate(()=>window.__NUDEL_RECEIVE__(JSON.stringify({type:'inspect',version:1,session:window.__SHOWROOM_SESSION__,requestId:0})));return page.evaluate(()=>window.__viewerEvents.find(e=>e.type==='stats').metrics);}
try{
 await page.goto('http://127.0.0.1:8086/runner',{waitUntil:'domcontentloaded',timeout:120000});await ready();
 const session=await page.evaluate(()=>window.__viewerEvents.find(e=>e.type==='ready').session);
 await screenshot('me-light');
 await button('Characters').click();await page.getByRole('textbox',{name:'Search characters'}).fill('Ninja');
 await button('Preview Neo Ninja').waitFor();
 assert.equal(await page.getByRole('button',{name:/^Preview (?!.*animation)/}).count(),1);
 await button('Preview Neo Ninja').click();await ready();assert.equal((await stats()).selection.characterId,'ninja');
 check('Catalog search and grid selection change the real preview');
 await button('Use this runner').click();await button('✓ Equipped').waitFor();await page.getByTestId('equipped-nav-portrait').waitFor();
 const portrait=await navPortrait().getAttribute('src');assert.ok(portrait.startsWith('data:image/png'));
 await button('Next runner').click();await ready();assert.equal(await navPortrait().getAttribute('src'),portrait);
 await button('Use this runner').click();await page.waitForFunction(previous=>{const src=document.querySelector('[data-testid="equipped-nav-portrait"] img')?.getAttribute('src');return src&&src!==previous;},portrait);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('nudel.equipped-runner.v1')));
 check('ME portrait follows successful equipment, not browsing');
 await button('Outfits').click();await button('Wear armor').click();await ready();assert.equal((await stats()).selection.outfitId,'armor');
 assert.notEqual(await button('Use this runner').getAttribute('aria-disabled'),'true');
 await button('Use this runner').click();await button('✓ Equipped').waitFor();
 await button('Animations').click();await button('Preview Run animation').click();await page.getByTestId('runner-viewport').scrollIntoViewIfNeeded();
 const a=await stats();await page.waitForTimeout(250);const b=await stats();assert.equal(b.animation,'run');assert.ok(b.frameCount>a.frameCount);assert.equal(a.switches,b.switches);
 const sessions=await page.evaluate(()=>[...new Set(window.__viewerEvents.filter(e=>e.type==='ready').map(e=>e.session))]);assert.deepEqual(sessions,[session]);
 check('Sections and animations retain one WebView session; outfits equip separately');
 await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal((await stats()).selection.characterId,saved.selection.characterId);assert.equal((await stats()).selection.outfitId,'armor');
 await page.getByTestId('equipped-nav-portrait').waitFor();check('Reload restores both equipped outfit and navigation portrait');
 for(const width of [320,390,520]){
  await page.setViewportSize({width,height:844});await button('Characters').click();await page.getByRole('textbox',{name:'Search characters'}).fill('');await button('All characters').click();
  await page.getByRole('textbox',{name:'Search characters'}).scrollIntoViewIfNeeded();await page.mouse.wheel(0,260);await page.waitForTimeout(400);await screenshot(`characters-${width}`);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const boxes=await page.getByRole('button',{name:/^Preview (?!.*animation)/}).evaluateAll(elements=>elements.slice(0,4).map(el=>el.getBoundingClientRect().toJSON()));
  assert.equal(boxes.filter(box=>Math.abs(box.y-boxes[0].y)<2).length,width>=480?4:3);
  await button('Outfits').click();await button('Wear armor').scrollIntoViewIfNeeded();await screenshot(`outfits-${width}`);
 }
 check('Responsive three/four-column virtualized grids and all outfits fit');
 await page.setViewportSize({width:390,height:844});await button('Animations').click();await button('Preview Celebrate animation').scrollIntoViewIfNeeded();await screenshot('animations');
 await button('Back to ME').click();await ready();assert.equal((await stats()).selection.outfitId,'armor');await button('✓ Equipped').waitFor();
 check('Back to ME restores the saved outfit for the current runner');
 await button('Characters').click();await button('Next runner').click();await ready();await button('Back to ME').click();await ready();
 assert.equal((await stats()).selection.characterId,saved.selection.characterId);assert.equal((await stats()).selection.outfitId,'armor');await button('✓ Equipped').waitFor();
 check('Back to ME restores the saved character and outfit after browsing another runner');
 await page.emulateMedia({colorScheme:'dark'});await page.waitForTimeout(200);await screenshot('me-dark');
 await page.emulateMedia({reducedMotion:'reduce'});const before=await stats();await page.waitForTimeout(300);const after=await stats();assert.equal(after.frameScheduled,false);assert.equal(after.frameCount,before.frameCount);
 check('Dark appearance and reduced-motion pause');
 await button('Collections').click();await button('Preview future coin shop').click();
 assert.equal(await button('Purchases unavailable').getAttribute('aria-disabled'),'true');
 const stored=await page.evaluate(()=>localStorage.getItem('nudel.equipped-runner.v1'));
 for(const state of ['confirm','insufficient','unlock']){await button(`Preview ${state} state`).click();await screenshot(`economy-${state}`);}
 assert.equal(await page.evaluate(()=>localStorage.getItem('nudel.equipped-runner.v1')),stored);assert.equal((await stats()).frameScheduled,false);
 check('Economy fixtures never transact or grant an item; overlay pauses rendering');
 assert.deepEqual(errors,[]);await fs.writeFile(`${output}/report.json`,JSON.stringify({checks,errors},null,2));
}catch(error){await screenshot('failure').catch(()=>{});console.error(JSON.stringify({errors,text:await page.locator('body').innerText().catch(()=>''),message:error.message}));throw error;}finally{await browser.close();}
