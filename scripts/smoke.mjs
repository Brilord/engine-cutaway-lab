import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173'],{stdio:'inherit'});
let browser;
const url='http://127.0.0.1:4173';
const mode=(p,label)=>p.locator('.modeRail:visible,.mobileModeButtons:visible').getByRole('button',{name:label,exact:true});
const panel=p=>p.locator('.workspacePanel');
const picker=p=>p.locator('.powertrainPicker[open]');
const openPicker=async p=>{await p.locator('.engineChipMain:visible').click();await picker(p).waitFor();};
const openMore=async p=>{await p.locator('.moreButton:visible').click();await p.locator('.moreDialog[open]').waitFor();};
const closeMore=async p=>{await p.locator('.moreDialog[open]').getByRole('button',{name:'Close menu',exact:true}).click();await p.locator('.moreDialog[open]').waitFor({state:'detached'});};
const toggleMode=async p=>{await openMore(p);await p.locator('.moreDialog[open] .modeToggle').click();await p.locator('.moreDialog[open]').waitFor({state:'detached'});};
const selectVehicle=async(p,name)=>{await openPicker(p);await picker(p).getByRole('button',{name:'Select '+name,exact:true}).click();await p.locator('.powertrainPicker').waitFor({state:'hidden'});};
const selectEngine=async(p,query)=>{await openPicker(p);await p.getByLabel('Search engines and vehicles').fill(query);await p.locator('.enginePickerCard').first().click();};
const labOpen=async p=>{await p.locator('.labButton:visible').click();const d=p.locator('.labDialog[open]');await d.waitFor();return d;};
const closeLab=async p=>{await p.locator('.labDialog[open]').getByRole('button',{name:'Close lab',exact:true}).click();await p.locator('.labDialog[open]').waitFor({state:'detached'});};
const boxFits=async(page,loc,label)=>{const b=await loc.boundingBox();assert.ok(b.x>=-1&&b.x+b.width<=page.viewportSize().width+1&&b.y>=-1&&b.y+b.height<=page.viewportSize().height+1,label+' fits '+JSON.stringify(b));};
async function pickerFits(p,label){
 const r=await p.evaluate(()=>{const s=document.querySelector('.engineChipMain'),r=s.getBoundingClientRect(),d=document.querySelector('.powertrainPicker'),b=d.getBoundingClientRect(),v=visualViewport,query=d.querySelector('input').getBoundingClientRect(),list=d.querySelector('.pickerResults').getBoundingClientRect();return {w:v.width,h:v.height,button:[r.left,r.right,r.top,r.bottom],dialog:[b.left,b.right,b.top,b.bottom],query:query.height,list:list.height,visibleLabel:getComputedStyle(s.querySelector('.engineChipName')).display};});
 assert.ok(r.button[0]>=0&&r.button[1]<=r.w+1&&r.button[2]>=0&&r.button[3]<=r.h+1,label+' engine chip clipped '+JSON.stringify(r.button));
 assert.notEqual(r.visibleLabel,'none',label+' engine chip label hidden');
 assert.ok(r.dialog[0]>=-1&&r.dialog[1]<=r.w+1&&r.dialog[2]>=-1&&r.dialog[3]<=r.h+1,label+' picker clipped '+JSON.stringify(r));
 assert.ok(r.query>=25&&r.list>=48,label+' picker search/results clipped '+JSON.stringify(r));
}
async function verifyPicker(p,label){
 await openPicker(p);await pickerFits(p,label);
 // v3.7: the picker opens on stock vehicles first.
 assert.equal(await p.locator('.showroomCard').count(),11,label+' picker opens on the eleven stock vehicles');
 assert.equal(await p.locator('.enginePickerCard').count(),0,label+' engines are one tab away');
 await picker(p).getByRole('button',{name:/^Engines/}).click();
 assert.equal(await p.locator('.enginePickerCard').count(),42);
 await picker(p).getByRole('button',{name:'V / W',exact:true}).click();
 assert.ok(await p.locator('.enginePickerCard').count()<36);
 await p.getByLabel('Search engines and vehicles').fill('Chiron');assert.equal(await p.locator('.showroomCard').count(),1);assert.equal(await p.locator('.enginePickerCard').count(),0);
 await p.getByLabel('Search engines and vehicles').fill('not an engine');await picker(p).getByText('No matching powertrains').waitFor();await picker(p).getByRole('button',{name:'Show all 53'}).click();assert.equal(await p.locator('.enginePickerCard').count(),42);
 await p.getByLabel('Search engines and vehicles').fill('V8');assert.ok(await p.locator('.enginePickerCard').count()>=2);
 await p.getByLabel('Clear search').click();assert.equal(await p.locator('.showroomCard').count(),11);
 await picker(p).getByRole('button',{name:'Close engine picker'}).click();
}
async function assertHeaderFits(page,label){
 const r=await page.evaluate(()=>{const v=visualViewport||{width:innerWidth,height:innerHeight};const items=[...document.querySelectorAll('.workHeader button,.workHeader .brandMark')].filter(x=>{const s=getComputedStyle(x),b=x.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&b.width>0&&b.height>0;}).map(x=>{const b=x.getBoundingClientRect();return {label:(x.getAttribute('aria-label')||x.textContent||'').trim().slice(0,26),left:b.left,right:b.right,top:b.top,bottom:b.bottom};});return {w:v.width,h:v.height,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,items,header:document.querySelector('.workHeader').getBoundingClientRect().height};});
 assert.ok(r.sw<=r.w+1&&r.sh<=r.h+1,label+' document scrolls '+JSON.stringify(r));
 for(const b of r.items)assert.ok(b.left>=0&&b.right<=r.w+1&&b.top>=0&&b.bottom<=r.h+1,label+' header clipped '+JSON.stringify(b));
 assert.ok(r.items.length<=2,label+' header stays slim ('+r.items.length+' controls)');
}
async function assertCockpitFits(page,label,expected=13,minWidth=0,minHeight=38){
 const result=await page.evaluate(()=>{const v=window.visualViewport,b=document.querySelector('.cockpitBar').getBoundingClientRect(),stage=document.querySelector('.cutawayView')?.getBoundingClientRect()||document.querySelector('.workStage').getBoundingClientRect();
  return {width:v?.width||innerWidth,height:v?.height||innerHeight,bar:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,stageHeight:stage.height,buttons:[...document.querySelectorAll('.cockpitBar button')].filter(x=>x.getBoundingClientRect().width>0).map(b=>{const r=b.getBoundingClientRect();return {label:b.getAttribute('aria-label')||b.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};})};});
 assert.ok(result.bar.bottom<=result.height+1&&result.bar.left>=-1&&result.bar.right<=result.width+1,label+' clipped controls '+JSON.stringify(result));
 assert.ok(result.scrollWidth<=result.width+1&&result.scrollHeight<=result.height+1,label+' document scrolls '+JSON.stringify(result));
 assert.ok(result.stageHeight>=40,label+' 3D layout collapsed '+result.stageHeight);
 assert.equal(result.buttons.length,expected,label+' all controls rendered: '+result.buttons.map(b=>b.label).join('|'));
 for(const b of result.buttons)assert.ok(b.width>=minWidth&&b.height>=minHeight&&b.left>=result.bar.left-1&&b.right<=result.bar.right+1&&b.bottom<=result.bar.bottom+1,label+' clipped or small target '+JSON.stringify(b));
}
async function open(page,target=url){await page.goto(target,{waitUntil:'load'});await page.locator('.workbench').waitFor({state:'visible',timeout:20000});await page.waitForFunction(()=>[...document.querySelectorAll('.analogFace')].length===2&&[...document.querySelectorAll('.analogFace')].every(x=>x.complete&&x.naturalWidth>0));}
async function showroomImages(p){await openPicker(p);assert.equal(await p.locator('.showroomCard').count(),11);await p.waitForFunction(()=>[...document.querySelectorAll('.showroomCard img')].every(x=>x.complete&&x.naturalWidth>0));await p.locator('.powertrainPicker[open]').getByRole('button',{name:'Close engine picker'}).click();await p.locator('.powertrainPicker').waitFor({state:'hidden'});}
async function hold(p,selector,ms){const b=p.locator(selector);await b.waitFor();const r=await b.boundingBox();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.waitForTimeout(ms);await p.mouse.up();}
async function simpleDefaults(page,label){
 assert.equal(await page.locator('.workbench').getAttribute('data-mode'),'simple',label+' starts in Simple mode');
 assert.equal(await page.locator('.modeRail').count(),0,label+' simple hides the mode rail');
 assert.equal(await page.locator('.workspacePanel').count(),0,label+' simple hides the workspace panel');
 // v3.7 quiet status strip: calm engine shows one chip, no badges, no fault chip.
 assert.equal(await page.locator('.statusBadge').count(),0,label+' calm engine hides the five badges');
 assert.equal(await page.locator('.statusQuiet').count(),1,label+' quiet status chip shown');
 assert.equal(await page.locator('.faultBadge').count(),0,label+' no fault chip while healthy');
 await page.locator('.statusQuiet').click();const pop=page.locator('.statusPop');await pop.waitFor();
 assert.equal(await pop.locator('li').count(),5,label+' status popover lists all five readings');
 await pop.getByRole('button').click();await pop.waitFor({state:'detached'});
 // quick guide show/hide, re-open through the More menu
 await page.locator('.quickGuide').waitFor();
 await page.getByRole('button',{name:'Hide tips',exact:true}).click();
 await page.locator('.quickGuide').waitFor({state:'detached'});
 await openMore(page);await page.locator('.moreDialog[open] .helpButton').click();await page.locator('.moreDialog[open]').waitFor({state:'detached'});
 await page.locator('.quickGuide').waitFor();
 await page.getByRole('button',{name:'Hide tips',exact:true}).click();await page.locator('.quickGuide').waitFor({state:'detached'});
 // language lives in the More menu
 await openMore(page);await page.locator('.moreDialog[open] .langToggle').click();
 assert.ok((await page.locator('.moreDialog[open] .modeToggle').textContent()).includes('전문가 보기'),label+' Korean menu');
 assert.ok((await page.locator('.moreDialog[open] .langToggle').textContent()).includes('한국어'),label+' Korean language row');
 assert.equal(await page.evaluate(()=>localStorage.getItem('engine-lab-ui-lang')),'ko');
 await page.locator('.moreDialog[open] .langToggle').click();
 assert.ok((await page.locator('.moreDialog[open] .modeToggle').textContent()).includes('Pro mode'),label+' English menu back');
 assert.equal(await page.evaluate(()=>localStorage.getItem('engine-lab-ui-lang')),'en');
 await closeMore(page);
 // sound toggle sits in the core bar (v3.14: the AudioContext start is async — wait for the pressed state)
 await page.locator('.soundToggle:visible').click();
 await page.waitForFunction(()=>document.querySelector('.soundToggle')?.getAttribute('aria-pressed')==='true',null,{timeout:5000});
 assert.equal(await page.locator('.soundToggle:visible').getAttribute('aria-pressed'),'true',label+' sound turns on');
 await page.locator('.soundToggle:visible').click();
 await page.waitForFunction(()=>document.querySelector('.soundToggle')?.getAttribute('aria-pressed')==='false',null,{timeout:5000});
 assert.equal(await page.locator('.soundToggle:visible').getAttribute('aria-pressed'),'false',label+' sound turns off');
 // one integrated Lab dialog: Cutaway · Tuning · Compare · Drag race · Faults
 const lab=await labOpen(page);
 assert.equal(await lab.getByRole('tab').count(),5,label+' lab has five tabs');
 await lab.locator('.cutawayPanel').waitFor();
 await lab.getByRole('button',{name:'Explode',exact:true}).click();assert.equal(await lab.getByRole('button',{name:'Assemble',exact:true}).getAttribute('aria-pressed'),'true',label+' explode toggles');await lab.getByRole('button',{name:'Assemble',exact:true}).click();
 await lab.getByLabel('Visual playback').selectOption('0.1');await lab.getByLabel('Visual playback').selectOption('1');
 await lab.getByRole('button',{name:'Pause',exact:true}).click();assert.equal(await lab.getByRole('button',{name:'Resume',exact:true}).getAttribute('aria-pressed'),'true',label+' pause in cutaway');await lab.getByRole('button',{name:'Resume',exact:true}).click();
 assert.ok(await lab.locator('.componentInspector .partChips button').count()>=6,label+' cutaway lists parts');
 await lab.getByRole('tab',{name:'Compare',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.compareTable tbody tr').length===5);
 const cmpSel=lab.locator('.comparePickers select');
 await cmpSel.nth(1).selectOption('vehicle:gt3-992');
 await page.waitForFunction(()=>document.querySelector('.compareNames')?.textContent.includes('911 GT3'));
 assert.ok((await lab.locator('.compareTable').textContent()).includes('0–100 km/h'),label+' compare acceleration row');
 assert.ok(await lab.locator('.compareChart svg polyline').count()>=4,label+' compare chart curves');
 await boxFits(page,lab,label+' lab compare');
 await lab.getByRole('tab',{name:'Drag race',exact:true}).click();const drag=lab.locator('.dragPanel');await drag.waitFor();
 assert.equal(await drag.locator('.dragPickers select').count(),2,label+' drag has A/B pickers');
 assert.equal(await drag.locator('.dragPickers select').first().locator('option').count(),11,label+' drag lists only stock vehicles');
 await drag.locator('.dragPickers select').nth(0).selectOption('vehicle:chiron');await drag.locator('.dragPickers select').nth(1).selectOption('vehicle:gt3-992');
 await page.waitForFunction(()=>document.querySelectorAll('.dragTable tbody tr').length===4,null,{timeout:8000});
 assert.ok((await drag.locator('.dragTable').textContent()).includes('400 m'),label+' drag table quarter mile');
 await boxFits(page,lab,label+' lab drag');
 if(label==='desktop'){
  await drag.getByRole('button',{name:'Start',exact:true}).click();await lab.locator('.dragCountdown').waitFor();
  await page.waitForFunction(()=>document.querySelector('.dragLanes')?.getAttribute('data-phase')==='finished',null,{timeout:30000});
  assert.ok((await drag.locator('[data-testid="drag-winner"]').textContent()).includes('Chiron'),label+' drag winner badge');
  assert.ok((await drag.locator('[data-testid="drag-delta-time"]').textContent()).includes('Δ'),label+' drag Δs');
  assert.ok((await drag.locator('[data-testid="drag-delta-trap"]').textContent()).includes('km/h'),label+' drag Δkm/h');
  assert.equal(await drag.locator('.dragLane.winner').getAttribute('data-lane'),'a',label+' winner lane highlighted');
  assert.ok(await drag.getByRole('button',{name:'Race again',exact:true}).isVisible(),label+' race again button');
 }
 await lab.getByRole('tab',{name:'Faults',exact:true}).click();
 await lab.locator('.faultRow').first().waitFor();
 assert.equal(await lab.locator('.faultRow').count(),3,label+' three fault controls');
 assert.ok((await lab.locator('[data-testid="fault-summary"]').textContent()).includes('Healthy'),label+' starts healthy');
 assert.ok((await lab.locator('.faultRow[data-fault="boostLeak"]').textContent()).includes('Naturally aspirated'),label+' NA boost-leak notice on the default single engine');
 assert.ok(await lab.locator('.faultRow[data-fault="boostLeak"] .faultToggle').isDisabled(),label+' NA boost-leak toggle disabled');
 await lab.locator('.faultRow[data-fault="misfire"] .faultToggle').click();
 assert.ok((await lab.locator('[data-testid="fault-summary"]').textContent()).includes('Fault active'),label+' misfire activates');
 assert.ok((await lab.locator('.faultRow[data-fault="misfire"]').textContent()).includes('−20%'),label+' estimated loss shown');
 await boxFits(page,lab,label+' lab fault');
 await closeLab(page);
 // an active fault surfaces the diagnostics chip; tapping it re-opens the Faults tab
 assert.equal(await page.locator('.faultBadge').count(),1,label+' active fault shows the fault chip');
 assert.ok((await page.locator('.faultBadge').textContent()).includes('Fault active'),label+' fault chip text');
 await page.locator('.faultBadge').click();const fl=page.locator('.labDialog[open]');await fl.waitFor();
 assert.equal(await fl.getByRole('tab',{name:'Faults',exact:true}).getAttribute('aria-selected'),'true',label+' fault chip opens Lab Faults tab');
 await fl.getByRole('button',{name:'Reset all to healthy',exact:true}).click();assert.ok((await fl.locator('[data-testid="fault-summary"]').textContent()).includes('Healthy'),label+' fault reset');
 await closeLab(page);
 assert.equal(await page.locator('.faultBadge').count(),0,label+' healthy engine hides the fault chip');
}
try{
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const desktop=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block',acceptDownloads:true});const p=await desktop.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await open(p);await simpleDefaults(p,'desktop');
 // v3.10: a fresh load (empty localStorage) starts at maximum graphics with safe caps
 {
  const fresh=await p.evaluate(()=>({ds:{...document.querySelector('.viewport').dataset},q:document.querySelector('.workbench').dataset.quality,stored:localStorage.getItem('engine-lab-graphics'),choice:localStorage.getItem('engine-lab-graphics-choice'),ratio:document.querySelector('.viewport canvas').width/Math.max(1,document.querySelector('.viewport canvas').clientWidth)}));
  assert.equal(fresh.q,'high','fresh load defaults to maximum graphics');
  assert.equal(fresh.ds.graphics,'high','viewport publishes maximum graphics');
  assert.equal(fresh.ds.shadows,'soft','soft shadows on by default');
  assert.equal(fresh.ds.environment,'true','environment reflections on by default');
  assert.equal(fresh.ds.fx,'high','combustion FX budget at maximum');
  assert.equal(fresh.stored,'high');assert.equal(fresh.choice,null,'fresh load has no explicit-choice marker yet');
  assert.ok(Math.abs(fresh.ratio-1)<.01,'desktop DPR 1 canvas ratio '+fresh.ratio);
 }
 // Simple-mode part sheet: tap the 3D engine, read the part, switch part chip, close.
 const vbox=await p.locator('.viewport').boundingBox();
 await p.mouse.click(vbox.x+vbox.width/2,vbox.y+vbox.height*0.55);
 const part=p.locator('.partDialog[open]');await part.waitFor();
 assert.ok((await part.locator('h3').textContent()).length>3,'part sheet shows the tapped component');
 await part.locator('.partChips button').nth(1).click();
 await part.getByRole('button',{name:'Close component info',exact:true}).click();await part.waitFor({state:'detached'});
 // one-tap engine quick switch (⇄): generic single -> Elantra N -> M340i xDrive
 await p.locator('.engineChipNext:visible').click();
 await p.waitForFunction(()=>document.querySelector('.stageVehicleTitle')?.textContent.includes('Elantra'));
 assert.ok((await p.locator('.engineChipMain:visible').textContent()).includes('Elantra N'),'engine chip shows the switched vehicle');
 await p.locator('.engineChipNext:visible').click();
 await p.waitForFunction(()=>document.querySelector('.stageVehicleTitle')?.textContent.includes('M340i'));
 assert.ok((await p.locator('.engineChipMain:visible').textContent()).includes('M340i'),'1-tap switch cycles vehicles');
 await toggleMode(p);
 await p.locator('.workbench[data-mode="pro"]').waitFor();
 assert.equal(await p.evaluate(()=>localStorage.getItem('engine-lab-ui-mode')),'pro','Pro mode persisted');
 await assertHeaderFits(p,'desktop pro');
 assert.ok(await p.locator('.modeRail').isVisible(),'desktop Pro shows the mode rail');await p.locator('.workspacePanel').waitFor();
 assert.ok(await p.locator('.workspacePanel .term').count()>0,'pro panels include plain-language terms');
 await verifyPicker(p,'desktop');await p.keyboard.press('e');await picker(p).waitFor();await p.keyboard.press('Escape');await picker(p).waitFor({state:'hidden'});await showroomImages(p);await selectVehicle(p,'Hyundai Elantra N');assert.equal(await p.getByTestId('gear-count').textContent(),'8');
 await panel(p).getByLabel('Road surface',{exact:true}).selectOption('wet');await panel(p).getByLabel('Road surface',{exact:true}).selectOption('dry');
 await openMore(p);await p.locator('.moreDialog[open] .settingsButton').click();await p.locator('.moreDialog[open]').waitFor({state:'detached'});
 const sd=p.locator('.settingsDialog[open]');await sd.waitFor();
 assert.equal(await sd.getByLabel('Rendering quality').inputValue(),'high','settings opens on Maximum quality');
 assert.equal(await sd.locator('select').first().locator('option').first().getAttribute('value'),'high','Maximum is the first option');
 // v3.16.0: exhaust controls moved to Lab → Tuning; settings keeps a pointer note only.
 assert.equal(await sd.locator('.exhaustTuning').count(),0,'settings no longer duplicates exhaust tuning');
 assert.ok((await sd.textContent()).includes('Lab → Tuning'),'settings points to the Tuning Workshop');
 await sd.getByLabel('Rendering quality').selectOption('eco');await sd.getByLabel('Rendering quality').selectOption('high');await sd.getByLabel('Rendering quality').selectOption('adaptive');
  await p.waitForFunction(()=>localStorage.getItem('engine-lab-graphics-choice')==='user'&&document.querySelector('.viewport')?.getAttribute('data-graphics')==='adaptive',null,{timeout:4000});
  assert.equal(await p.evaluate(()=>localStorage.getItem('engine-lab-graphics-choice')),'user','manual quality change is marked explicit');
  assert.equal(await p.locator('.viewport').getAttribute('data-graphics'),'adaptive','adaptive preset applied live');
 // v3.9: combustion / smoke effects default to cinematic and can be switched to basic from settings.
 assert.equal(await p.locator('.workStagePanel').getAttribute('data-fx'),'enhanced','cinematic combustion FX on by default');
 await sd.getByLabel('Combustion & smoke effects').selectOption('basic');
 await p.waitForFunction(()=>localStorage.getItem('engine-lab-combustion-fx')==='basic'&&document.querySelector('.workStagePanel')?.getAttribute('data-fx')==='basic',null,{timeout:3000});
 assert.equal(await p.evaluate(()=>localStorage.getItem('engine-lab-combustion-fx')),'basic','fx mode persisted');assert.equal(await p.locator('.workStagePanel').getAttribute('data-fx'),'basic','fx mode applied live');
 await sd.getByLabel('Combustion & smoke effects').selectOption('enhanced');
 await p.waitForFunction(()=>localStorage.getItem('engine-lab-combustion-fx')==='enhanced'&&document.querySelector('.workStagePanel')?.getAttribute('data-fx')==='enhanced',null,{timeout:3000});
 assert.equal(await p.locator('.workStagePanel').getAttribute('data-fx'),'enhanced','fx mode back to cinematic');assert.equal(await p.evaluate(()=>localStorage.getItem('engine-lab-combustion-fx')),'enhanced');
 // v3.15: haptics toggle defaults on, persists to localStorage and can be turned off/on from settings.
 const hapticBtn=sd.getByRole('button',{name:'Haptic feedback',exact:true});
 assert.equal(await hapticBtn.getAttribute('aria-pressed'),'true','haptics default on');
 await hapticBtn.click();
 await p.waitForFunction(()=>localStorage.getItem('engine-lab-haptics')==='off'&&document.querySelector('.settingsDialog[open] [aria-label="Haptic feedback"]')?.getAttribute('aria-pressed')==='false',null,{timeout:3000});
 await hapticBtn.click();
 await p.waitForFunction(()=>localStorage.getItem('engine-lab-haptics')==='on'&&document.querySelector('.settingsDialog[open] [aria-label="Haptic feedback"]')?.getAttribute('aria-pressed')==='true',null,{timeout:3000});
 await sd.getByRole('button',{name:'Close workspace settings'}).click();await sd.waitFor({state:'detached'});
 // v3.16.0: Tuning Workshop in Lab — presets, live deltas, individual controls, unified exhaust and persistence.
 {
  const tl=await labOpen(p);await tl.getByRole('tab',{name:'Tuning',exact:true}).click();
  const tw=tl.locator('.tuningWorkshop');await tw.waitFor();await boxFits(p,tl,'desktop lab tuning');
  assert.equal(await tw.locator('.tuningPreset').count(),4,'tuning has four preset buttons');
  assert.ok((await tw.locator('[data-testid="tuning-delta-hp"]').textContent()).includes('±'),'stock delta starts at zero');
  await tw.locator('[data-testid="tuning-preset-track"]').click();
  await p.waitForFunction(()=>{try{const e=JSON.parse(localStorage.getItem('engine-lab-tuning')).engines['elantra-n'];return e&&e.preset==='track'&&e.boostPct===22&&e.cam==='track'&&e.timing===5;}catch{return false;}},null,{timeout:3000});
  await p.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('engine-lab-exhaust-tuning')).preset==='track';}catch{return false;}},null,{timeout:3000});
  assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('engine-lab-exhaust-tuning'))).preset,'track','exhaust preset saved from Tuning Workshop');
  assert.ok((await tw.locator('[data-testid="tuning-delta-hp"]').textContent()).includes('+'),'track preset shows a positive peak hp delta');
  assert.ok((await tw.locator('[data-testid="tuning-knock"]').textContent()).includes('Knock risk'),'knock warning shown');
  assert.ok((await tw.locator('[data-testid="tuning-heat"]').textContent()).includes('Exhaust heat'),'heat warning shown');
  assert.equal(await tw.locator('[data-testid="tuning-rough-idle"]').count(),1,'track/race cam shows rough idle warning');
  await tw.getByLabel('Boost target').fill('30');
  await tw.locator('[data-testid="tuning-cam-race"]').click();
  await tw.getByLabel('Ignition timing').fill('-8');
  await p.waitForFunction(()=>{try{const e=JSON.parse(localStorage.getItem('engine-lab-tuning')).engines['elantra-n'];return e&&e.boostPct===30&&e.cam==='race'&&e.timing===-8&&e.preset==='custom';}catch{return false;}},null,{timeout:3000});
  // unified exhaust setup (v3.5/v3.11 controls moved from Workspace settings): pop, room, volume boost, character.
  await tw.getByLabel('Pop & bang intensity').fill('0.8');
  await p.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('engine-lab-exhaust-tuning')).popIntensity===.8;}catch{return false;}},null,{timeout:3000});
  assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('engine-lab-exhaust-tuning'))).popIntensity,.8,'pop intensity saved');
  assert.equal(await tw.getByLabel('Exhaust space').inputValue(),'street','exhaust space defaults to street');
  await tw.getByLabel('Exhaust space').selectOption('tunnel');
  await p.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('engine-lab-exhaust-space')).room==='tunnel';}catch{return false;}},null,{timeout:3000});
  assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('engine-lab-exhaust-space'))).room,'tunnel','exhaust room saved');
  await tw.getByLabel('Volume boost').fill('1.5');
  await p.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('engine-lab-exhaust-space')).boost===1.5;}catch{return false;}},null,{timeout:3000});
  assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('engine-lab-exhaust-space'))).boost,1.5,'volume boost saved');
  assert.ok((await tw.locator('.exhaustTuning').textContent()).includes('I4 turbo'),'character note names the current exhaust character');
  await tw.getByLabel('Exhaust space').selectOption('street');await tw.getByLabel('Volume boost').fill('1');
  // Reset to Stock restores tuning and exhaust together.
  await tw.locator('[data-testid="tuning-reset"]').click();
  await p.waitForFunction(()=>{try{const e=JSON.parse(localStorage.getItem('engine-lab-tuning')).engines['elantra-n'];const x=JSON.parse(localStorage.getItem('engine-lab-exhaust-tuning'));return e&&e.preset==='stock'&&e.boostPct===0&&e.cam==='stock'&&e.timing===0&&x.preset==='stock'&&Math.abs(x.popIntensity-.35)<1e-9;}catch{return false;}},null,{timeout:3000});
  assert.ok((await tw.locator('[data-testid="tuning-delta-hp"]').textContent()).includes('±'),'reset returns deltas to zero');
  await closeLab(p);
 }
 const divider=p.getByRole('separator',{name:'Resize inspector'});const old=Number(await divider.getAttribute('aria-valuenow'));await divider.focus();await p.keyboard.press('ArrowLeft');assert.equal(Number(await divider.getAttribute('aria-valuenow')),old+10);
 await p.locator('.cockpitRun .pauseButton').click();assert.equal(await p.locator('.cockpitRun .pauseButton').getAttribute('aria-pressed'),'true','desktop pause button');await p.locator('.cockpitRun .pauseButton').click();
 await p.getByRole('button',{name:'Start engine',exact:true}).click();await p.waitForTimeout(600);
 // v3.11: sound was muted earlier in this run; enable it, then hold and release the pedal (overrun fuel cut)
 // and confirm the audio engine stays on without errors.
 const liftSound=p.locator('.soundToggle:visible').first();
 if((await liftSound.getAttribute('aria-pressed'))!=='true'){await liftSound.click();await p.waitForFunction(()=>document.querySelector('.soundToggle')?.getAttribute('aria-pressed')==='true',null,{timeout:4000});}
 // v3.14: hold throttle with the keyboard so the Boost badge stays mounted while it is tapped. With a mouse hold
 // the release swapped Boost → Fuel Cut mid-click and Playwright timed out on the detached .statusBadge
 // (CI Build and test #43 attempt 1, scripts/smoke.mjs:215:42).
 await p.locator('.workHeader').click({position:{x:600,y:10}});
 await p.keyboard.down('ArrowUp');await p.waitForTimeout(1500);
 assert.ok(Number((await p.getByTestId('analog-rpm').textContent()).replaceAll(',',''))>0);
 // while boosting, the active boost badge surfaces in the quiet strip
 await p.waitForFunction(()=>document.querySelectorAll('.statusBadge').length>=1,null,{timeout:4000});
 await p.locator('.statusBadge').first().click({timeout:15000});await p.keyboard.up('ArrowUp');
 await p.locator('.badgePop').waitFor();assert.ok((await p.locator('.badgePop').textContent()).length>12);await p.locator('.badgePop button').click();await p.locator('.badgePop').waitFor({state:'detached'});
 await hold(p,'.cockpitBar .brakePedal',1800);await p.waitForFunction(()=>Number(document.querySelector('.workspacePanel [data-testid="vehicle-speed"]')?.textContent||0)<1,{timeout:4000});
 assert.equal(await liftSound.getAttribute('aria-pressed'),'true','sound stays on after lift-off');await p.getByRole('button',{name:'Stop engine',exact:true}).click();
 await p.locator('.desktopGear .gearSelector').getByRole('button',{name:'M',exact:true}).click();assert.equal(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent(),'M1');await p.locator('.desktopGear .shiftPaddles').getByRole('button',{name:'Shift up',exact:true}).click();await p.waitForTimeout(900);assert.equal(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent(),'M2');await p.locator('.desktopGear .gearSelector').getByRole('button',{name:'R',exact:true}).click();assert.equal(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent(),'R');await p.locator('.desktopGear .gearSelector').getByRole('button',{name:'D',exact:true}).click();
 await p.getByRole('button',{name:'Switch instrument data page'}).click();assert.ok((await p.locator('.miniMeters').textContent()).includes('TRIP'));await p.getByRole('button',{name:'Switch instrument data page'}).click();
 await mode(p,'Engineering').click();await panel(p).getByRole('button',{name:'Connecting rod',exact:true}).click();assert.ok((await p.locator('.partTag').textContent()).includes('Connecting rod'));await panel(p).getByLabel('Inspect cylinder').selectOption('2');
 await mode(p,'Dyno').click();await panel(p).getByLabel('Compare powertrain').selectOption('car:chiron');await panel(p).getByRole('button',{name:'Full RPM sweep'}).click();await p.getByRole('img',{name:'Interactive dynamometer power and torque curves'}).waitFor();await p.getByLabel('Inspect dyno RPM').fill('4000');assert.ok((await p.locator('.dynoValues').textContent()).includes('Chiron'));assert.ok((await p.locator('.dynoValues').textContent()).includes('Elantra'));
 await mode(p,'Systems').click();await panel(p).getByRole('button',{name:/3D thermal overlay/}).click();await p.locator('.heatLegend').waitFor();await p.getByLabel('Fan control').selectOption('manual');await p.getByLabel('Thermostat').selectOption('closed');await p.getByLabel('Thermostat').selectOption('auto');await p.getByLabel('Fan control').selectOption('auto');await panel(p).getByRole('button',{name:'Repair / cool'}).click();
 await mode(p,'Testing').click();await p.getByRole('button',{name:'Test current model'}).click();await p.getByTestId('physics-passed').waitFor();const checks=await p.getByTestId('physics-passed').textContent();assert.equal(checks.split('/')[0],checks.split('/')[1]);await p.getByRole('button',{name:'Run performance tests'}).click();await p.getByRole('img',{name:'Simulated top speed endurance run'}).waitFor();
 await selectVehicle(p,'Ford Mustang GT');assert.equal(await p.locator('.workbench').getAttribute('data-tab'),'tests');await mode(p,'Drive').click();assert.equal(await p.getByTestId('gear-count').textContent(),'10');await selectVehicle(p,'Bugatti Chiron');assert.equal(await p.getByTestId('gear-count').textContent(),'7');const aero=p.getByLabel('Aero and speed mode');assert.ok((await aero.textContent()).includes('420'));assert.ok((await aero.textContent()).includes('380'));
 await mode(p,'Testing').click();await p.getByRole('button',{name:'Test current model'}).click();await p.getByTestId('physics-passed').waitFor();const chiron=await p.getByTestId('physics-passed').textContent();assert.equal(chiron.split('/')[0],chiron.split('/')[1]);
 await selectEngine(p,'radial');assert.equal(await p.locator('.workbench').getAttribute('data-tab'),'tests');await openPicker(p);await picker(p).getByRole('button',{name:/Switch back to Bugatti Chiron/}).waitFor();await picker(p).getByRole('button',{name:'Close engine picker'}).click();await mode(p,'Drive').click();assert.ok(await p.locator('.desktopGear').getByRole('button',{name:'D',exact:true}).isDisabled());assert.ok(await p.locator('.desktopGear').getByRole('button',{name:'R',exact:true}).isDisabled());assert.ok(await p.locator('.desktopGear').getByRole('button',{name:'M',exact:true}).isDisabled());await mode(p,'Systems').click();await p.getByRole('region',{name:'Air cooling system'}).waitFor();
 await openMore(p);const download=p.waitForEvent('download');await p.locator('.moreDialog[open] .installButton').click();await p.locator('.moreDialog[open]').waitFor({state:'detached'});await p.locator('.installDialog[open]').waitFor();await p.getByRole('link',{name:/Download full offline app/}).click();assert.equal((await download).suggestedFilename(),'Engine-Lab-Full.html');await p.locator('.installDialog[open]').getByRole('button',{name:'Close install panel'}).click();
 // v3.18.0: hybrid stepped gearbox + Tesla-style pure EV stage
 {
  await selectEngine(p,'Hybrid inline');await p.waitForTimeout(300);await mode(p,'Drive').click();
  assert.equal(await p.getByTestId('gear-count').textContent(),'6','series hybrid has a 6-speed stepped gearbox');
  assert.ok((await p.locator('.transmissionPanel').textContent()).includes('6-speed hybrid automatic'),'hybrid gearbox label');
  assert.equal(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent(),'D1','hybrid drive readout shows D1');
  await p.getByRole('button',{name:'Start engine',exact:true}).click();
  await hold(p,'.cockpitBar .acceleratorPedal',2400);
  assert.ok(['D1','D2','D3'].includes(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent()),'hybrid shifts up in D');
  await p.getByRole('button',{name:'Stop engine',exact:true}).click();
  await p.locator('.desktopGear .gearSelector').getByRole('button',{name:'M',exact:true}).click();
  assert.ok((await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent()).startsWith('M'),'hybrid manual mode shows M + gear number');
  await p.locator('.desktopGear .gearSelector').getByRole('button',{name:'D',exact:true}).click();
  await openPicker(p);await picker(p).locator('.pickerTabs button').first().click();await p.getByLabel('Search engines and vehicles').fill('Tesla');await p.waitForTimeout(250);
  assert.equal(await p.locator('.showroomCard').count(),2,'picker lists two Tesla-style pure EVs');
  await p.locator('.showroomCard').first().click();await p.locator('.powertrainPicker').waitFor({state:'hidden'});await p.waitForTimeout(450);
  const hud=p.getByTestId('hybrid-hud');await hud.waitFor();
  assert.ok((await hud.getAttribute('data-hybrid-soc')).startsWith('90'),'pure EV HUD starts at 90% SOC');
  assert.ok((await p.locator('.stageVehicle').textContent()).includes('Electric'),'EV stage header reads Electric');
  assert.equal(await p.getByTestId('gear-count').textContent(),'1','pure EV is a 1-speed direct drive');
  assert.ok((await p.locator('.transmissionPanel').textContent()).includes('1-speed direct drive (EV)'),'EV transmission label');
  assert.ok((await p.locator('.cockpitBar .acceleratorPedal').textContent()).includes('TAP POWER TO DRIVE'),'EV pedal hint uses power wording');
  assert.ok((await p.locator('.stageState').textContent()).includes('POWER OFF'),'EV stage state reads POWER OFF before power on');
  await p.getByRole('button',{name:'Power on',exact:true}).click();await p.waitForTimeout(400);
  assert.ok((await p.locator('.stageState').textContent()).includes('EV DRIVE'),'EV stage state reads EV DRIVE after power on');
  await hold(p,'.cockpitBar .acceleratorPedal',2000);
  assert.ok(['ev','regen','standby'].includes(await hud.getAttribute('data-hybrid-state')),'EV HUD live state');
  assert.ok(Number(await hud.getAttribute('data-hybrid-soc'))<90,'EV drives on the battery');
  await p.getByRole('button',{name:'Power off',exact:true}).click();
  console.log('PASS v3.18: stepped hybrid gearbox (D1→D2, M mode) and Tesla-style pure EV stage');
 }
 // v3.10: hybrid glance HUD + charge-sustaining states (series hybrid and power-split Prius)
 {
  await selectEngine(p,'Hybrid inline');await p.waitForTimeout(350);
  const hud=p.getByTestId('hybrid-hud');await hud.waitFor();
  assert.ok((await hud.getAttribute('data-hybrid-soc')).startsWith('65'),'series hybrid HUD shows initial 65 % SOC');
  assert.equal(await hud.getAttribute('data-hybrid-state'),'off','ignition off shows OFF');
  await p.getByRole('button',{name:'Start engine',exact:true}).click();await p.waitForTimeout(500);
  assert.ok(['standby','ev'].includes(await hud.getAttribute('data-hybrid-state')),'hybrid idle shows ready state, got '+await hud.getAttribute('data-hybrid-state'));
  await hold(p,'.cockpitBar .acceleratorPedal',1800);
  const runState=await hud.getAttribute('data-hybrid-state');assert.ok(['hybrid','ev','charge','regen','standby'].includes(runState),'live hybrid HUD state '+runState);
  const hpPanel=p.getByTestId('hybrid-panel');await mode(p,'Drive').click();await hpPanel.waitFor();
  await hpPanel.getByRole('button',{name:'Charge',exact:true}).click();
  await hold(p,'.cockpitBar .brakePedal',2400);await p.waitForTimeout(1400);
  assert.equal(await p.getByTestId('hybrid-panel-state').textContent(),'CHG','manual charge shows CHG state, flow '+await p.getByTestId('hybrid-panel-flow').textContent());
  assert.ok((await p.getByTestId('hybrid-panel-flow').textContent()).includes('▲'),'charge flow arrow shown');
  assert.match(await p.getByTestId('hybrid-panel-soc').textContent(),/%/,'panel shows SOC %');
  assert.ok((await hud.textContent()).includes('%')&&(await hud.textContent()).includes('kW'),'HUD shows SOC and power flow');
  await p.getByRole('button',{name:'Stop engine',exact:true}).click();await hpPanel.getByRole('button',{name:'EV only',exact:true}).click();
  await p.getByRole('button',{name:'Start engine',exact:true}).click();await p.waitForTimeout(350);
  // v3.13: sample the EV baseline after the charge-mode bump has drained (the old capture raced the last charge ticks).
  const evSocBefore=Number(await hud.getAttribute('data-hybrid-soc'));await hold(p,'.cockpitBar .acceleratorPedal',1500);
  assert.equal(await hud.getAttribute('data-hybrid-state'),'ev','EV mode shows EV state');
  assert.ok(Number(await hud.getAttribute('data-hybrid-soc'))<evSocBefore,'EV drive consumes battery '+evSocBefore+'→'+await hud.getAttribute('data-hybrid-soc'));
  await p.getByRole('button',{name:'Stop engine',exact:true}).click();await hpPanel.getByRole('button',{name:'Auto',exact:true}).click();
  await openPicker(p);await picker(p).locator('.pickerTabs button').first().click();await p.getByLabel('Search engines and vehicles').fill('Prius');await p.waitForTimeout(200);await p.locator('.showroomCard').first().click();await p.locator('.powertrainPicker').waitFor({state:'hidden'});await p.waitForTimeout(350);await hud.waitFor();
  assert.ok((await hud.getAttribute('data-hybrid-soc')).startsWith('65'),'Prius HUD shows battery SOC: '+await hud.getAttribute('data-hybrid-soc'));
  await p.getByRole('button',{name:'Start engine',exact:true}).click();await hold(p,'.cockpitBar .acceleratorPedal',2200);
  const psRun=await hud.getAttribute('data-hybrid-state');assert.ok(['hybrid','ev','regen','charge'].includes(psRun),'Prius driving HUD state '+psRun);
  await p.getByRole('button',{name:'Stop engine',exact:true}).click();
  await openPicker(p);await picker(p).locator('.pickerTabs button').nth(1).click();await p.getByLabel('Search engines and vehicles').fill('Single cylinder');await p.locator('.enginePickerCard').first().click();await p.waitForTimeout(250);
  console.log('PASS hybrid: series HUD/panel states (EV·CHG), Prius power-split HUD');
 }
 // v3.8: eight instrument cluster styles — picker, shared live test IDs, cycling and persistence
 const clusterSel=s=>p.locator('.instrumentCluster[data-cluster-style="'+s+'"]');
 assert.equal(await clusterSel('classic').count(),1,'classic cluster is the default');
 await p.locator('.clusterStyleChip .clusterStyleMain:visible').click();const cd=p.locator('.clusterDialog[open]');await cd.waitFor();
 assert.equal(await cd.locator('.clusterOption').count(),8,'picker lists eight cluster styles');
 assert.equal(await cd.locator('.clusterOption .cpSvg').count(),8,'every style has a preview swatch');
 assert.equal(await cd.locator('.clusterOption[aria-selected="true"]').getAttribute('data-cluster-option'),'classic');
 await cd.locator('[data-cluster-option="digital-bar"]').click();await cd.waitFor({state:'detached'});
 assert.equal(await clusterSel('digital-bar').getAttribute('data-cluster-view'),'full','desktop shows the full digital-bar cluster');
 for(const id of ['analog-rpm','vehicle-speed','vehicle-gear','cluster-gear'])assert.ok((await p.locator('.instrumentCluster [data-testid="'+id+'"]').textContent()).trim().length>0,'digital-bar '+id+' has live text');
 assert.equal(await p.evaluate(()=>localStorage.getItem('engine-lab-cluster-style')),'digital-bar','cluster style persisted');
 await p.locator('.clusterStyleChip .clusterStyleNext:visible').click();
 assert.equal(await clusterSel('f1-shift').count(),1,'next button cycles to F1 shift-light');
 assert.equal(await p.evaluate(()=>localStorage.getItem('engine-lab-cluster-style')),'f1-shift');
 await p.reload({waitUntil:'load'});await p.locator('.workbench').waitFor();await p.waitForTimeout(400);
 assert.equal(await clusterSel('f1-shift').count(),1,'chosen cluster style survives reload');
 // v3.10: an explicit quality choice survives reload; Reset to defaults returns to maximum
 assert.equal(await p.locator('.workbench').getAttribute('data-quality'),'adaptive','explicit adaptive choice survives reload');
 await openMore(p);await p.locator('.moreDialog[open] .settingsButton').click();await p.locator('.settingsDialog[open]').waitFor();const sdR=p.locator('.settingsDialog[open]');
 await sdR.getByRole('button',{name:'Reset to defaults',exact:true}).click();
 assert.equal(await p.locator('.workbench').getAttribute('data-quality'),'high','reset to defaults brings back maximum graphics');
 assert.equal(await p.evaluate(()=>localStorage.getItem('engine-lab-graphics-choice')),null,'reset clears the explicit choice');
 assert.equal(await sdR.getByLabel('Rendering quality').inputValue(),'high');
 await sdR.getByRole('button',{name:'Close workspace settings'}).click();await sdR.waitFor({state:'detached'});
 await p.waitForFunction(()=>document.querySelector('.viewport')?.getAttribute('data-graphics')==='high',null,{timeout:4000});
 assert.equal(await p.locator('.viewport').getAttribute('data-graphics'),'high');
 await p.locator('.clusterStyleChip .clusterStyleMain:visible').click();const cd2=p.locator('.clusterDialog[open]');await cd2.waitFor();
 await cd2.locator('[data-cluster-option="track"]').click();await cd2.waitFor({state:'detached'});
 for(const id of ['analog-rpm','vehicle-speed','vehicle-gear','cluster-gear'])assert.ok((await p.locator('.instrumentCluster [data-testid="'+id+'"]').textContent()).trim().length>0,'track '+id+' has live text');
 await p.locator('.clusterStyleChip .clusterStyleMain:visible').click();const cd3=p.locator('.clusterDialog[open]');await cd3.waitFor();
 await cd3.locator('[data-cluster-option="classic"]').click();await cd3.waitFor({state:'detached'});
 assert.equal(await clusterSel('classic').count(),1,'classic style restored');
 assert.deepEqual(errs,[]);await desktop.close();
 // v3.10: legacy <=v3.9 cached 'adaptive' (no explicit marker) upgrades once to maximum; a new explicit choice is kept
 {
  const legacy=await browser.newContext({viewport:{width:1024,height:700},serviceWorkers:'block'}),lp=await legacy.newPage();
  await lp.addInitScript(()=>{try{if(!localStorage.getItem('engine-lab-graphics-choice'))localStorage.setItem('engine-lab-graphics','adaptive');}catch{}});
  await open(lp);
  assert.equal(await lp.locator('.workbench').getAttribute('data-quality'),'high','legacy cached adaptive upgrades to maximum');
  assert.equal(await lp.evaluate(()=>localStorage.getItem('engine-lab-graphics')),'high','upgraded default is written back');
  await openMore(lp);await lp.locator('.moreDialog[open] .settingsButton').click();const lsd=lp.locator('.settingsDialog[open]');await lsd.waitFor();
  await lsd.getByLabel('Rendering quality').selectOption('eco');assert.equal(await lp.evaluate(()=>localStorage.getItem('engine-lab-graphics-choice')),'user');
  await lsd.getByRole('button',{name:'Close workspace settings'}).click();await lsd.waitFor({state:'detached'});
  await lp.reload({waitUntil:'load'});await lp.locator('.workbench').waitFor();await lp.waitForTimeout(300);
  assert.equal(await lp.locator('.workbench').getAttribute('data-quality'),'eco','explicit eco choice survives reload');
  await lp.waitForFunction(()=>document.querySelector('.viewport')?.getAttribute('data-shadows')==='off',null,{timeout:4000});
  assert.equal(await lp.locator('.viewport').getAttribute('data-shadows'),'off','eco turns shadows off');
  await legacy.close();
  console.log('PASS legacy migration: cached adaptive upgrades to maximum, explicit eco respected');
 }
 console.log('PASS desktop: simple/pro modes, quiet status, part sheet, 1-tap engine switch, More menu, Lab (cutaway/compare/drag race/faults), sound, showroom, vehicle gearing, controls, inspect, dyno, thermal, benchmarks, download');
 // ===== v4.2.0: fuel gauge + fuel-used readout, F1 engine, animated transmission cutaway, EV hides the fuel gauge =====
 {
  const ctx=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});const vp=await ctx.newPage(),vErr=[];vp.on('pageerror',e=>vErr.push(e.message));await open(vp);
  await openPicker(vp);await vp.getByLabel('Search engines and vehicles').fill('F1 V10');assert.equal(await vp.locator('.enginePickerCard').count(),1,'search finds the F1 V10');await vp.locator('.enginePickerCard').first().click();
  await vp.waitForFunction(()=>document.querySelector('.stageVehicleTitle')?.textContent.includes('F1 V10'),null,{timeout:8000});
  const hud=vp.locator('[data-testid="fuel-hud"]');await hud.waitFor();
  assert.equal(await hud.getAttribute('data-fuel-status'),'ok');
  const level0=Number(await hud.getAttribute('data-fuel-level'));assert.ok(level0>100&&level0<=125,'F1 V10 tank level '+level0);
  assert.ok((await vp.locator('[data-testid="fuel-pct"]').textContent()).includes('%'));
  assert.ok((await vp.locator('[data-testid="fuel-litres"]').textContent()).includes('125'),'litres readout');
  await vp.getByRole('button',{name:'Start engine',exact:true}).click();await vp.waitForTimeout(500);
  await vp.locator('.workHeader').click({position:{x:600,y:10}});await vp.keyboard.down('ArrowUp');await vp.waitForTimeout(1800);await vp.keyboard.up('ArrowUp');
  await vp.waitForFunction(l=>Number(document.querySelector('[data-testid="fuel-hud"]').dataset.fuelLevel)<l-1e-4,level0,{timeout:6000});
  const level1=Number(await hud.getAttribute('data-fuel-level')),used=Number(await hud.getAttribute('data-fuel-used'));
  assert.ok(level1<level0&&used>0,'fuel level drops while running ('+level0+' → '+level1+', used '+used+')');
  assert.ok((await vp.locator('[data-testid="fuel-flow"]').textContent()).includes('L/h'));
  assert.ok(Number((await vp.locator('[data-testid="fuel-flow"]').textContent()).split(' ')[0])>0,'live flow shown');
  // refuel resets the tank and the used-fuel statistics
  await vp.locator('[data-testid="fuel-refuel"]').click();await vp.waitForTimeout(250);
  assert.ok(Number(await hud.getAttribute('data-fuel-level'))>level1,'refuel tops the tank up');
  // v4.2.0: the engine keeps idling after refuel, so allow a few mL of idle flow while statistics were reset
  assert.ok(Number(await hud.getAttribute('data-fuel-used'))<0.01,'refuel resets fuel-used statistics (idle burn '+await hud.getAttribute('data-fuel-used')+' L)');
  // animated transmission cutaway: toggle focuses the camera, legend & live shaft speeds appear, toggle off restores
  const toggle=vp.locator('[data-testid="transmission-toggle"]');await toggle.click();
  const legend=vp.locator('[data-testid="trans-legend"]');await legend.waitFor();
  assert.ok((await legend.textContent()).includes('Transmission cutaway'));assert.ok((await legend.textContent()).includes('Synchro sleeve'));assert.ok((await legend.textContent()).includes('Input'));
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await vp.waitForFunction(()=>/Input\s+\d+ RPM/.test(document.querySelector('[data-testid="trans-legend"]')?.textContent||'')&&Number((document.querySelector('[data-testid="trans-legend"]').textContent.match(/Input\s+(\d+)/)||[])[1])>1000,null,{timeout:5000});
  await vp.waitForTimeout(400);assert.equal(vErr.length,0,'no page errors with the transmission cutaway');
  await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');assert.equal(await vp.locator('[data-testid="trans-legend"]').count(),0);
  // a motorcycle engine is selectable and drives with its own character
  await openPicker(vp);await vp.getByLabel('Search engines and vehicles').fill('Superbike');assert.equal(await vp.locator('.enginePickerCard').count(),1,'search finds the motorcycle engine');await vp.locator('.enginePickerCard').first().click();
  await vp.waitForFunction(()=>document.querySelector('.stageVehicleTitle')?.textContent.includes('Superbike'),null,{timeout:8000});
  await vp.locator('[data-testid="fuel-hud"]').waitFor();assert.ok(Number(await vp.locator('[data-testid="fuel-hud"]').getAttribute('data-fuel-pct'))>99,'full motorcycle tank');
  // pure EV: no fake fuel gauge, battery HUD only
  await openPicker(vp);await vp.getByLabel('Search engines and vehicles').fill('Model 3');await vp.locator('.showroomCard').first().click();
  await vp.waitForFunction(()=>document.querySelector('.stageVehicleTitle')?.textContent.includes('Model 3'),null,{timeout:8000});
  assert.equal(await vp.locator('[data-testid="fuel-hud"]').count(),0,'pure EV hides the fuel gauge');
  assert.equal(await vp.locator('[data-testid="hybrid-hud"]').count(),1,'pure EV keeps the battery HUD');
  assert.deepEqual(vErr,[]);await ctx.close();
  console.log('PASS v4.2.0: fuel gauge + fuel-used readout, F1 V10 & motorcycle engines, animated transmission cutaway view, EV hides fuel gauge');
 }
 for(const [label,opts,minH] of [['Android portrait',{...devices['Pixel 7']},44],['small portrait',{viewport:{width:320,height:480},isMobile:true,hasTouch:true},44],['Android landscape',{viewport:{width:915,height:412},isMobile:true,hasTouch:true},40]]){
  const ctx=await browser.newContext({...opts,serviceWorkers:'block'});await ctx.addInitScript(()=>{window.__vib=[];try{Object.defineProperty(navigator,'vibrate',{configurable:true,value:p=>{window.__vib.push(p);return true;}});}catch{}});const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);
  // v3.10: maximum graphics is the first-load default on phones, with the canvas ratio inside the safe cap
  {
   const g=await page.evaluate(()=>{const cv=document.querySelector('.viewport canvas');return {ds:{...document.querySelector('.viewport').dataset},dpr:devicePixelRatio,ratio:cv?cv.width/Math.max(1,cv.clientWidth):NaN,chosen:localStorage.getItem('engine-lab-graphics-choice')};});
   assert.equal(g.ds.graphics,'high',label+' fresh phone load defaults to maximum graphics');
   assert.equal(g.ds.shadows,'soft',label+' soft shadows default');assert.equal(g.ds.environment,'true',label+' reflections default');assert.equal(g.ds.fx,'high');
   assert.equal(g.chosen,null,label+' fresh load has no explicit marker');
   const ratio=g.ratio;
   assert.ok(ratio<=2.001,label+' canvas ratio capped at 2.0: '+ratio);
   assert.ok(Math.abs(ratio-Number(g.ds.pixelRatio))<.02,label+' published pixel ratio matches canvas '+ratio+' vs '+g.ds.pixelRatio);
   if(label==='Android portrait')assert.ok(ratio>=1.99,label+' high preset uses the full 2.0 cap on a 2.625 DPR phone: '+ratio);
  }
  await assertHeaderFits(page,label+' simple');
  {
   // v3.10: 44 px thumb targets in the footer and header; one-tap backdrop dismiss for sheets
   const sizes=await page.evaluate(()=>Object.fromEntries(['.moreButton','.statusQuiet','.clusterStyleMain','.clusterStyleNext'].map(s=>{const e=document.querySelector(s);const b=e.getBoundingClientRect();return [s,{w:Math.round(b.width),h:Math.round(b.height)}];})));
   // small portrait (320×480) deliberately keeps 32 px chips so the 3D view survives
   const minTap=label==='small portrait'?32:44;
   for(const s of ['.moreButton','.statusQuiet','.clusterStyleMain','.clusterStyleNext'])assert.ok(sizes[s].w>=minTap&&sizes[s].h>=minTap,label+' '+minTap+'px target '+s+' '+JSON.stringify(sizes[s]));
   if(label==='Android portrait'){
    await page.locator('.moreButton:visible').click();await page.locator('.moreDialog[open]').waitFor();
    await page.mouse.click(6,6);await page.locator('.moreDialog[open]').waitFor({state:'detached',timeout:3000});
    await page.locator('.labButton:visible').click();await page.locator('.labDialog[open]').waitFor();
    await page.mouse.click(6,6);await page.locator('.labDialog[open]').waitFor({state:'detached',timeout:3000});
   }
   if(label==='Android landscape'){
    const side=await page.evaluate(()=>{const c=document.querySelector('.cutawayView').getBoundingClientRect(),ic=document.querySelector('.instrumentCluster').getBoundingClientRect(),f=document.querySelector('.clusterFoot').getBoundingClientRect();return {cutH:Math.round(c.height),cutR:Math.round(c.right),icL:Math.round(ic.left),icW:Math.round(ic.width),footL:Math.round(f.left)};});
    assert.ok(side.cutH>=150,label+' 3D cutaway keeps its height beside the cluster: '+JSON.stringify(side));
    assert.ok(side.icL>=side.cutR-2&&side.footL>=side.cutR-2,label+' cluster and status sit beside the 3D view: '+JSON.stringify(side));
   }
  }
  assert.equal(await page.locator('.workbench').getAttribute('data-mode'),'simple');
  assert.equal(await page.locator('.statusBadge').count(),0,label+' calm hides status badges');
  assert.equal(await page.locator('.statusQuiet').count(),1,label+' quiet status chip');
  assert.equal(await page.locator('.faultBadge').count(),0,label+' no fault chip');
  await page.locator('.quickGuide button').click();await page.locator('.quickGuide').waitFor({state:'detached'});
  // v3.8: phone Simple shows a compact version of the chosen cluster style without shrinking the 3D stage
  {
   const stageBefore=(await page.locator('.cutawayView').boundingBox()).height;
   assert.equal(await page.locator('.instrumentCluster[data-cluster-style="classic"]').count(),1,label+' starts on classic');
   await page.locator('.clusterStyleChip .clusterStyleMain:visible').click();const mcd=page.locator('.clusterDialog[open]');await mcd.waitFor();
   assert.equal(await mcd.locator('.clusterOption').count(),8,label+' picker lists eight styles');await boxFits(page,mcd,label+' cluster picker');
   await mcd.locator('[data-cluster-option="digital-bar"]').click();await mcd.waitFor({state:'detached'});
   assert.equal(await page.locator('.instrumentCluster[data-cluster-style="digital-bar"]').getAttribute('data-cluster-view'),'compact',label+' shows the compact digital-bar cluster');
   for(const id of ['analog-rpm','vehicle-speed','vehicle-gear','cluster-gear'])assert.ok((await page.locator('.instrumentCluster [data-testid="'+id+'"]').textContent()).trim().length>0,label+' compact '+id+' text');
   const cbox=await page.locator('.instrumentCluster').boundingBox();if(label!=='Android landscape')assert.ok(cbox.height<=64,label+' compact cluster stays short ('+cbox.height+'px)');
   const stageAfter=(await page.locator('.cutawayView').boundingBox()).height;assert.ok(stageAfter>=stageBefore-12,label+' 3D stage stays generous after cluster switch ('+stageBefore+'→'+stageAfter+')');
   await page.locator('.clusterStyleChip .clusterStyleNext:visible').click();
   assert.equal(await page.locator('.instrumentCluster[data-cluster-style="f1-shift"]').getAttribute('data-cluster-view'),'compact',label+' next cycles to compact F1 cluster');
   assert.equal(await page.evaluate(()=>localStorage.getItem('engine-lab-cluster-style')),'f1-shift',label+' compact choice persisted');
   await page.locator('.clusterStyleChip .clusterStyleMain:visible').click();const mcd2=page.locator('.clusterDialog[open]');await mcd2.waitFor();await mcd2.locator('[data-cluster-option="classic"]').click();await mcd2.waitFor({state:'detached'});
   // v3.17: classic analog dials are really visible in Simple (portrait) and the chip says what it switches
   {
    const dv=await page.evaluate(()=>{const d=document.querySelector('.instrumentCluster[data-cluster-style="classic"] .clusterDial'),s=document.querySelector('.instrumentCluster[data-cluster-style="classic"] .stageSpeedDial'),rd=d?.getBoundingClientRect?.(),rs=s?.getBoundingClientRect?.();return {dd:d?getComputedStyle(d).display:null,sd:s?getComputedStyle(s).display:null,dh:rd?.height||0,dw:rd?.width||0,sw:rs?.width||0};});
    if(label!=='Android landscape')assert.ok(dv.dd!=='none'&&dv.sd!=='none'&&dv.dh>=60&&dv.dw>=60&&dv.sw>=60,label+' v3.17 classic analog dials visible in Simple '+JSON.stringify(dv));
    const chipText=(await page.locator('.clusterStyleChip .clusterStyleMain:visible').textContent()).replace(/\s+/g,' ');
    assert.ok(chipText.includes('Cluster')&&chipText.includes('Classic'),label+' v3.17 cluster style chip labelled: '+chipText);
    const pads=await page.evaluate(()=>{const b=document.querySelector('.cockpitDrive .brakePedal').getBoundingClientRect(),a=document.querySelector('.cockpitDrive .acceleratorPedal').getBoundingClientRect();return {bx:b.x,bw:b.width,bh:b.height,ax:a.x,aw:a.width,ah:a.height,brace:(document.querySelector('.cockpitDrive .brakePedal b')?.textContent||'').trim(),alabel:(document.querySelector('.cockpitDrive .brakePedal span')?.textContent||'').trim()};});
    const minPad=label==='small portrait'?60:label==='Android landscape'?52:76;
    assert.ok(pads.bx+pads.bw<pads.ax-4,label+' v3.17 brake pad sits left of accelerator with a gap '+JSON.stringify(pads));
    assert.ok(pads.bh>=minPad&&pads.ah>=minPad,label+' v3.17 thumb-zone pedal height >= '+minPad+' '+JSON.stringify(pads));
    assert.ok(pads.bw>=90&&pads.aw>=pads.bw,label+' v3.17 pedal pad widths '+JSON.stringify(pads));
    assert.ok(/^[0-9]+%$/.test(pads.brace)&&pads.alabel.length>0,label+' v3.17 top-row % + label feedback '+JSON.stringify(pads));
   }
  }
  await assertCockpitFits(page,label+' simple',8,44,minH);
  if(label==='Android portrait'){
   // v3.7: Start also starts sound; an explicit mute keeps it muted on later starts.
   await page.locator('.cockpitCore .taskIgnition').click();
   await page.waitForFunction(()=>document.querySelector('.soundToggle')?.getAttribute('aria-pressed')==='true',null,{timeout:4000});
   await page.locator('.cockpitCore .taskIgnition').click();await page.waitForTimeout(200);
   await page.locator('.cockpitCore .soundToggle').click();
   await page.locator('.cockpitCore .taskIgnition').click();await page.waitForTimeout(400);
   assert.equal(await page.locator('.cockpitCore .soundToggle').getAttribute('aria-pressed'),'false',label+' explicit mute stays muted on ignition');
   await page.locator('.cockpitCore .taskIgnition').click();await page.waitForTimeout(200);
   // v3.15: progressive accelerator — partial mid-press, full 100 % while held, smooth decay and haptic rhythm.
   await page.locator('.cockpitCore .taskIgnition').click();await page.waitForTimeout(450);
   await page.evaluate(()=>{window.__vib.length=0;});
   const apedal=page.locator('.cockpitBar .acceleratorPedal');const pb=await apedal.boundingBox();
   await page.mouse.move(pb.x+pb.width/2,pb.y+pb.height/2);await page.mouse.down();
   await page.waitForFunction(()=>{const v=Number(document.querySelector('.cockpitBar .acceleratorPedal')?.getAttribute('data-throttle'));return v>0.05&&v<0.98;},null,{timeout:1500,polling:20});
   const midThrottle=Number(await apedal.getAttribute('data-throttle'));
   assert.ok(midThrottle>0.05&&midThrottle<0.98,'accelerator ramps gradually from 0 (mid-press '+midThrottle+')');
   await page.waitForFunction(()=>document.querySelector('.cockpitBar .acceleratorPedal')?.getAttribute('data-throttle')==='1.00',null,{timeout:4000,polling:20});
   await page.waitForFunction(()=>window.__vib.includes(28),null,{timeout:2000,polling:20});
   assert.equal(await apedal.getAttribute('data-throttle'),'1.00','accelerator reaches 100% while held');
   // let the 45 ms haptic gap after the 100 % detent pass before releasing
   await page.waitForTimeout(80);await page.mouse.up();
   await page.waitForFunction(()=>{const v=Number(document.querySelector('.cockpitBar .acceleratorPedal')?.getAttribute('data-throttle'));return v>0.02&&v<1;},null,{timeout:900,polling:20});
   await page.waitForFunction(()=>document.querySelector('.cockpitBar .acceleratorPedal')?.getAttribute('data-throttle')==='0.00',null,{timeout:2500,polling:20});
   assert.equal(await apedal.getAttribute('data-throttle'),'0.00','accelerator decays back to idle after release');
   const vib=await page.evaluate(()=>window.__vib.slice());
   for(const [ms,what] of [[14,'press tap'],[8,'milestone tick'],[28,'100% detent'],[10,'release tap']])assert.ok(vib.includes(ms),'haptic '+what+' ('+ms+'ms) recorded: '+vib.join(','));
   // v3.17: absolute thumb position — press near the bottom gives full throttle, sliding the thumb up eases off
   await page.mouse.move(pb.x+pb.width/2,pb.y+pb.height*0.85);await page.mouse.down();
   await page.waitForFunction(()=>Number(document.querySelector('.cockpitBar .acceleratorPedal')?.getAttribute('data-throttle'))>=0.99,null,{timeout:4000,polling:20});
   await page.mouse.move(pb.x+pb.width/2,pb.y+pb.height*0.22,{steps:6});
   await page.waitForFunction(()=>{const v=Number(document.querySelector('.cockpitBar .acceleratorPedal')?.getAttribute('data-throttle'));return v>0.05&&v<0.5;},null,{timeout:2500,polling:20});
   await page.mouse.up();
   await page.waitForFunction(()=>document.querySelector('.cockpitBar .acceleratorPedal')?.getAttribute('data-throttle')==='0.00',null,{timeout:2500,polling:20});
   console.log('PASS v3.17 absolute thumb pedal drag: bottom = full, slide up to ~22 % eases off, release = 0');
   await page.locator('.cockpitCore .taskIgnition').click();await page.waitForTimeout(200);
  }
  // gear is a compact chip with a popover on phones
  await page.locator('.mobileGear .gearChip').click();const gp=page.locator('.gearPopover');await gp.waitFor();
  assert.equal(await gp.getByRole('button').count(),5,label+' gear popover lists five gears');
  await gp.getByRole('button',{name:'N',exact:true}).click();await gp.waitFor({state:'detached'});
  assert.ok((await page.locator('.gearChip').textContent()).includes('N'),label+' gear chip updates');
  await page.locator('.mobileGear .gearChip').click();await page.locator('.gearPopover').getByRole('button',{name:'D',exact:true}).click();
  const lab=await labOpen(page);
  await lab.getByRole('tab',{name:'Compare',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.compareTable tbody tr').length===5,null,{timeout:8000});await boxFits(page,lab,label+' lab compare');
  await lab.getByRole('tab',{name:'Drag race',exact:true}).click();await lab.locator('.dragPanel').waitFor();await page.waitForFunction(()=>document.querySelectorAll('.dragTable tbody tr').length===4,null,{timeout:8000});await boxFits(page,lab,label+' lab drag');
  await lab.getByRole('tab',{name:'Tuning',exact:true}).click();const mtw=lab.locator('.tuningWorkshop');await mtw.waitFor();await boxFits(page,lab,label+' lab tuning');
  assert.equal(await mtw.getByTestId('tuning-boost').isDisabled(),true,label+' NA boost trim disabled');
  assert.ok((await mtw.locator('[data-testid="tuning-exhaust"]').textContent()).length>10,label+' unified exhaust controls visible');
  await lab.getByRole('tab',{name:'Faults',exact:true}).click();await lab.locator('.faultRow').first().waitFor();await boxFits(page,lab,label+' lab fault');
  await lab.locator('.faultRow[data-fault="misfire"] .faultToggle').click();assert.ok((await lab.locator('[data-testid="fault-summary"]').textContent()).includes('Fault active'),label+' simple fault toggle works');
  await lab.getByRole('button',{name:'Reset all to healthy',exact:true}).click();await closeLab(page);
  await toggleMode(page);await page.locator('.workbench[data-mode="pro"]').waitFor();
  await assertHeaderFits(page,label+' pro');
  await assertCockpitFits(page,label+' pro',14,0,minH);
  await verifyPicker(page,label);await assertCockpitFits(page,label+' collapsed',14,0,minH);
  // v3.8: Pro shows the full-width style; switching back keeps layout stable
  {await page.locator('.clusterStyleChip .clusterStyleMain:visible').click();const pcd=page.locator('.clusterDialog[open]');await pcd.waitFor();await boxFits(page,pcd,label+' pro cluster picker');await pcd.locator('[data-cluster-option="track"]').click();await pcd.waitFor({state:'detached'});assert.equal(await page.locator('.instrumentCluster[data-cluster-style="track"]').getAttribute('data-cluster-view'),'full',label+' pro track cluster is full');await assertCockpitFits(page,label+' track cluster',14,0,minH);await page.locator('.clusterStyleChip .clusterStyleMain:visible').click();const pcd2=page.locator('.clusterDialog[open]');await pcd2.waitFor();await pcd2.locator('[data-cluster-option="classic"]').click();await pcd2.waitFor({state:'detached'});}
  await assertCockpitFits(page,label+' collapsed again',14,0,minH);
  await mode(page,'Engineering').click();await assertCockpitFits(page,label+' expanded',14,0,minH);await mode(page,'Drive').click();await assertCockpitFits(page,label+' drive',14,0,minH);
  if(label==='Android portrait'){
   await showroomImages(page);await selectVehicle(page,'BMW M340i xDrive');
   const fsec=panel(page).locator('.faultSection');await fsec.waitFor();
   await fsec.getByLabel('Misfire Intensity').fill('50');assert.ok((await fsec.locator('.faultSummary').textContent()).includes('1 active'),label+' Pro misfire slider');
   await fsec.getByLabel('Boost leak Intensity').fill('40');await fsec.getByLabel('Overheat · cooling fault Intensity').fill('30');
   assert.ok((await fsec.locator('.faultSummary').textContent()).includes('3 active'),label+' Pro three faults active');
   await fsec.getByRole('button',{name:'Reset all to healthy',exact:true}).click();assert.ok((await fsec.locator('.faultSummary').textContent()).includes('Healthy'),label+' Pro faults reset');
   await page.locator('.cockpitCore .taskIgnition').click();await hold(page,'.cockpitBar .acceleratorPedal',600);await hold(page,'.cockpitBar .brakePedal',300);await page.locator('.cockpitCore .taskIgnition').click();
   for(const name of ['Engineering','Dyno','Testing','Systems']){await mode(page,name).click();await panel(page).waitFor();await assertCockpitFits(page,label+' '+name,14,0,minH);}
   await page.getByRole('button',{name:'Expand 3D view'}).click();await assertCockpitFits(page,label+' re-collapsed',14,0,minH);
   await openMore(page);await page.locator('.moreDialog[open] .langToggle').click();
   await page.locator('.moreDialog[open]').getByRole('button',{name:'메뉴 닫기',exact:true}).click();
   assert.ok((await page.locator('.cockpitDrive .brakePedal').textContent()).includes('브레이크'),label+' Korean pedal label');
   assert.ok((await page.locator('.statusQuiet').textContent()).includes('정상'),label+' Korean quiet status');
   assert.ok((await page.locator('.cockpitCore .labButton').getAttribute('aria-label')).includes('실험'),label+' Korean lab label');
   assert.ok((await page.locator('.cockpitCore .soundToggle').getAttribute('aria-label')).includes('엔진 소리'),label+' Korean sound label');
   await assertCockpitFits(page,label+' pro ko',14,0,minH);
   const klab=await labOpen(page);await klab.getByRole('tab',{name:'튜닝',exact:true}).click();
   const ktw=klab.locator('.tuningWorkshop');await ktw.waitFor();
   assert.ok((await ktw.textContent()).includes('튜닝 워크숍'),label+' Korean tuning title');
   assert.ok((await ktw.locator('[data-testid="tuning-exhaust"]').textContent()).includes('배기음'),label+' Korean exhaust controls');await boxFits(page,klab,label+' ko lab tuning');
   await klab.getByRole('tab',{name:'고장',exact:true}).click();
   assert.ok((await klab.locator('h2').textContent()).includes('실험실'),label+' Korean lab title');
   assert.ok((await klab.locator('.faultRow[data-fault="misfire"]').textContent()).includes('실화'),label+' Korean misfire label');
   await klab.getByRole('button',{name:'실험실 닫기',exact:true}).click();await page.locator('.labDialog[open]').waitFor({state:'detached'});
   await toggleMode(page);await page.locator('.workbench[data-mode="simple"]').waitFor();
   await assertCockpitFits(page,label+' simple ko',8,44,minH);
   assert.equal(await page.locator('.mobileModeButtons').count(),0,label+' simple hides workspace tabs');
   assert.ok((await page.locator('.cockpitCore .soundToggle').getAttribute('aria-label')).includes('소리'),label+' Korean simple sound aria');
  }
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS '+label);
 }
 const offline=await browser.newContext({offline:true,viewport:{width:1280,height:800},serviceWorkers:'block'}),file=await offline.newPage(),offlineErrors=[];file.on('pageerror',e=>offlineErrors.push(e.message));
 const path=resolve('dist/downloads/Engine-Lab-Full.html');const offlineHtml=readFileSync(path,'utf8');assert.ok(offlineHtml.includes('V4.40'));assert.ok(offlineHtml.includes('engine-lab-tuning'));assert.ok(offlineHtml.includes('tuningWorkshop'));assert.ok(offlineHtml.includes('tuningDeltaGrid'));assert.ok(offlineHtml.includes('tuningPreset'));assert.ok(offlineHtml.includes('engine-lab-haptics'));assert.ok(offlineHtml.includes('--throttle'));assert.ok(offlineHtml.includes('data-throttle'));assert.ok(offlineHtml.includes('engine-lab-exhaust-space'));assert.ok(offlineHtml.includes('lowBodyFilter'));assert.ok(offlineHtml.includes('presenceFilter'));assert.ok(offlineHtml.includes('evHumGain'));assert.ok(offlineHtml.includes('clusterStyleLabel'));assert.ok(offlineHtml.includes('presenceGain'));assert.ok(offlineHtml.includes('engine-lab-graphics-choice'));assert.ok(offlineHtml.includes('engine-lab-combustion-fx'));assert.ok(offlineHtml.includes('combustionFx'));assert.ok(offlineHtml.includes('mechanicalDetail'));assert.ok(offlineHtml.includes('data-fx'));assert.ok(offlineHtml.includes('faultBadge'));assert.ok(offlineHtml.includes('dragTrack'));assert.ok(offlineHtml.includes('labDialog'));assert.ok(offlineHtml.includes('engineChipNext'));assert.ok(offlineHtml.includes('statusQuiet'));assert.ok(offlineHtml.includes('clusterStyleChip'));assert.ok(offlineHtml.includes('clusterDialog'));assert.ok(offlineHtml.includes('data-cluster-view'));await open(file,pathToFileURL(path).href);assert.equal(await file.locator('.workStagePanel').getAttribute('data-fx'),'enhanced','offline standalone cinematic FX default');assert.equal(await file.locator('.workbench').getAttribute('data-quality'),'high','offline standalone maximum graphics default');assert.equal(await file.locator('.viewport').getAttribute('data-graphics'),'high');assert.equal(await file.locator('.viewport').getAttribute('data-shadows'),'soft');await file.locator(".quickGuide button").click();await toggleMode(file);await file.locator('.modeRail').waitFor();await verifyPicker(file,'offline');await showroomImages(file);await selectVehicle(file,'Bugatti Chiron');await file.getByRole('button',{name:'Start engine',exact:true}).click();await hold(file,'.cockpitBar .acceleratorPedal',400);await mode(file,'Systems').click();await file.getByRole('region',{name:'Cooling system'}).waitFor();
 await file.locator('.labButton:visible').click();const oled=file.locator('.labDialog[open]');await oled.waitFor();await oled.getByRole('tab',{name:'Faults',exact:true}).click();
 assert.equal(await oled.locator('.faultRow').count(),3);assert.ok((await oled.locator('.faultRow[data-fault="boostLeak"]').textContent()).includes('Intensity'),'offline Pro dialog uses intensity sliders');const obRange=oled.getByLabel('Boost leak Intensity');assert.equal(await obRange.isDisabled(),false,'offline Chiron has boost leak available');await obRange.fill('60');assert.ok((await oled.locator('[data-testid="fault-summary"]').textContent()).includes('Fault active'));assert.ok((await oled.locator('.faultRow[data-fault="boostLeak"]').textContent()).includes('−13%'),'offline boost leak estimated loss');await oled.getByRole('button',{name:'Reset all to healthy',exact:true}).click();await closeLab(file);
 await file.locator('.labButton:visible').click();const ol=file.locator('.labDialog[open]');await ol.waitFor();await ol.getByRole('tab',{name:'Drag race',exact:true}).click();await file.waitForFunction(()=>document.querySelectorAll('.dragTable tbody tr').length===4,null,{timeout:8000});assert.ok((await ol.locator('.dragTable').textContent()).includes('400 m'));await closeLab(file);
 await file.locator('.labButton:visible').click();const otl=file.locator('.labDialog[open]');await otl.waitFor();await otl.getByRole('tab',{name:'Tuning',exact:true}).click();await otl.locator('.tuningWorkshop').waitFor();assert.ok((await otl.locator('[data-testid="tuning-deltas"]').textContent()).includes('Peak power'));assert.ok(await otl.locator('[data-testid="tuning-preset-drag"]').isVisible());await otl.locator('[data-testid="tuning-preset-drag"]').click();assert.ok((await otl.locator('[data-testid="tuning-delta-hp"]').textContent()).includes('+'));await otl.locator('[data-testid="tuning-reset"]').click();await closeLab(file);
 await file.locator('.clusterStyleChip .clusterStyleMain:visible').click();const ocd=file.locator('.clusterDialog[open]');await ocd.waitFor();await ocd.locator('[data-cluster-option="cyber-neon"]').click();await ocd.waitFor({state:'detached'});assert.equal(await file.locator('.instrumentCluster[data-cluster-style="cyber-neon"]').getAttribute('data-cluster-view'),'full');assert.ok((await file.locator('.instrumentCluster [data-testid="analog-rpm"]').textContent()).length>0);
 assert.deepEqual(offlineErrors,[]);await offline.close();console.log('PASS offline standalone: embedded gauge and showroom assets, ignition, cooling, Lab fault dialog, drag tab, cluster styles');
}finally{await browser?.close();server.kill();}
