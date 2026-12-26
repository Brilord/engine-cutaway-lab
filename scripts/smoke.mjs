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
const openPicker=async p=>{await p.locator('.switchEngineButton:visible').click();await picker(p).waitFor();};
const toggleMode=async p=>{await p.locator('.modeToggle:visible').click();};
const selectVehicle=async(p,name)=>{await openPicker(p);await picker(p).getByRole('button',{name:/^Vehicles/}).click();await picker(p).getByRole('button',{name:'Select '+name,exact:true}).click();await p.locator('.powertrainPicker').waitFor({state:'hidden'});};
const selectEngine=async(p,query)=>{await openPicker(p);await p.getByLabel('Search engines and vehicles').fill(query);await p.locator('.enginePickerCard').first().click();};
async function pickerFits(p,label){
 const r=await p.evaluate(()=>{const s=document.querySelector('.switchEngineButton'),r=s.getBoundingClientRect(),d=document.querySelector('.powertrainPicker'),b=d.getBoundingClientRect(),v=visualViewport,query=d.querySelector('input').getBoundingClientRect(),list=d.querySelector('.pickerResults').getBoundingClientRect();return {w:v.width,h:v.height,button:[r.left,r.right,r.top,r.bottom],dialog:[b.left,b.right,b.top,b.bottom],query:query.height,list:list.height,visibleLabel:getComputedStyle(s.querySelector('span')).display};});
 assert.ok(r.button[0]>=0&&r.button[1]<=r.w+1&&r.button[2]>=0&&r.button[3]<=r.h+1,label+' switch button clipped '+JSON.stringify(r.button));
 assert.notEqual(r.visibleLabel,'none',label+' switch label hidden');
 assert.ok(r.dialog[0]>=-1&&r.dialog[1]<=r.w+1&&r.dialog[2]>=-1&&r.dialog[3]<=r.h+1,label+' picker clipped '+JSON.stringify(r));
 assert.ok(r.query>=25&&r.list>=48,label+' picker search/results clipped '+JSON.stringify(r));
}
async function verifyPicker(p,label){
 await openPicker(p);await pickerFits(p,label);
 assert.equal(await p.locator('.enginePickerCard').count(),31);
 await picker(p).getByRole('button',{name:'V / W',exact:true}).click();
 assert.ok(await p.locator('.enginePickerCard').count()<31);
 await p.getByLabel('Search engines and vehicles').fill('Chiron');assert.equal(await p.locator('.showroomCard').count(),1);assert.equal(await p.locator('.enginePickerCard').count(),0);
 await p.getByLabel('Search engines and vehicles').fill('not an engine');await picker(p).getByText('No matching powertrains').waitFor();await picker(p).getByRole('button',{name:'Show all 38'}).click();assert.equal(await p.locator('.enginePickerCard').count(),31);
 await p.getByLabel('Search engines and vehicles').fill('V8');assert.ok(await p.locator('.enginePickerCard').count()>=2);
 await p.getByLabel('Clear search').click();assert.equal(await p.locator('.enginePickerCard').count(),31);
 await picker(p).getByRole('button',{name:'Close engine picker'}).click();
}
async function assertHeaderFits(page,label){
 const r=await page.evaluate(()=>{const v=visualViewport||{width:innerWidth,height:innerHeight};const items=[...document.querySelectorAll('.workHeader button,.workHeader .brandMark')].filter(x=>{const s=getComputedStyle(x),b=x.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&b.width>0&&b.height>0;}).map(x=>{const b=x.getBoundingClientRect();return {label:(x.getAttribute('aria-label')||x.textContent||'').trim().slice(0,26),left:b.left,right:b.right,top:b.top,bottom:b.bottom};});return {w:v.width,h:v.height,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,items};});
 assert.ok(r.sw<=r.w+1&&r.sh<=r.h+1,label+' document scrolls '+JSON.stringify(r));
 for(const b of r.items)assert.ok(b.left>=0&&b.right<=r.w+1&&b.top>=0&&b.bottom<=r.h+1,label+' header clipped '+JSON.stringify(b));
}
async function assertCockpitFits(page,label,expected=14,minWidth=0){
 const result=await page.evaluate(()=>{const v=window.visualViewport,b=document.querySelector('.cockpitBar').getBoundingClientRect(),stage=document.querySelector('.cutawayView')?.getBoundingClientRect()||document.querySelector('.workStage').getBoundingClientRect();
  return {width:v?.width||innerWidth,height:v?.height||innerHeight,bar:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,stageHeight:stage.height,buttons:[...document.querySelectorAll('.cockpitBar button')].filter(x=>x.getBoundingClientRect().width>0).map(b=>{const r=b.getBoundingClientRect();return {label:b.getAttribute('aria-label')||b.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};})};});
 assert.ok(result.bar.bottom<=result.height+1&&result.bar.left>=-1&&result.bar.right<=result.width+1,label+' clipped controls '+JSON.stringify(result));
 assert.ok(result.scrollWidth<=result.width+1&&result.scrollHeight<=result.height+1,label+' document scrolls '+JSON.stringify(result));
 assert.ok(result.stageHeight>=40,label+' 3D layout collapsed '+result.stageHeight);
 assert.equal(result.buttons.length,expected,label+' all controls rendered');
 for(const b of result.buttons)assert.ok(b.width>=minWidth&&b.height>=38&&b.left>=result.bar.left-1&&b.right<=result.bar.right+1&&b.bottom<=result.bar.bottom+1,label+' clipped '+JSON.stringify(b));
}
async function open(page,target=url){await page.goto(target,{waitUntil:'load'});await page.locator('.workbench').waitFor({state:'visible',timeout:20000});await page.waitForFunction(()=>[...document.querySelectorAll('.analogFace')].length===2&&[...document.querySelectorAll('.analogFace')].every(x=>x.complete&&x.naturalWidth>0));}
async function showroomImages(p){await openPicker(p);await picker(p).getByRole('button',{name:/^Vehicles/}).click();assert.equal(await p.locator('.showroomCard').count(),7);await p.waitForFunction(()=>[...document.querySelectorAll('.showroomCard img')].every(x=>x.complete&&x.naturalWidth>0));await p.getByRole('button',{name:'Close engine picker'}).click();}
async function hold(p,selector,ms){const b=p.locator(selector);await b.waitFor();const r=await b.boundingBox();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.waitForTimeout(ms);await p.mouse.up();}
async function simpleDefaults(page,label){
 assert.equal(await page.locator('.workbench').getAttribute('data-mode'),'simple',label+' starts in Simple mode');
 assert.equal(await page.locator('.modeRail').count(),0,label+' simple hides the mode rail');
 assert.equal(await page.locator('.workspacePanel').count(),0,label+' simple hides the workspace panel');
 assert.equal(await page.locator('.statusBadge').count(),5,label+' five status badges');
 await page.locator('.quickGuide').waitFor();
 await page.getByRole('button',{name:'Hide tips',exact:true}).click();
 await page.locator('.quickGuide').waitFor({state:'detached'});
 await page.getByRole('button',{name:'Quick guide',exact:true}).click();
 await page.locator('.quickGuide').waitFor();
 await page.getByRole('button',{name:'Hide tips',exact:true}).click();
 await page.locator('.quickGuide').waitFor({state:'detached'});
 await page.locator('.langToggle:visible').click();
 assert.ok((await page.locator('.modeToggle:visible').textContent()).includes('전문가 보기'),label+' Korean toggle');
 assert.ok((await page.locator('.soundToggle:visible span').first().textContent()).includes('소리'),label+' Korean sound label');
 assert.equal(await page.evaluate(()=>localStorage.getItem('engine-lab-ui-lang')),'ko');
 await page.locator('.langToggle:visible').click();
 assert.ok((await page.locator('.modeToggle:visible').textContent()).includes('Pro mode'),label+' English toggle back');
 assert.equal(await page.evaluate(()=>localStorage.getItem('engine-lab-ui-lang')),'en');
 await page.locator('.soundToggle:visible').click();
 assert.equal(await page.locator('.soundToggle:visible').getAttribute('aria-pressed'),'true',label+' sound turns on');
 await page.locator('.soundToggle:visible').click();
 assert.equal(await page.locator('.soundToggle:visible').getAttribute('aria-pressed'),'false',label+' sound turns off');
 await page.locator('.compareButton:visible').click();
 const cmp=page.locator('.compareDialog[open]');await cmp.waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('.compareTable tbody tr').length===5);
 await cmp.locator('select').nth(1).selectOption('vehicle:gt3-992');
 await page.waitForFunction(()=>document.querySelector('.compareNames')?.textContent.includes('911 GT3'));
 assert.ok((await cmp.locator('.compareTable').textContent()).includes('0–100 km/h'),label+' compare acceleration row');
 assert.ok(await cmp.locator('.compareChart svg polyline').count()>=4,label+' compare chart curves');
 const cmpBox=await cmp.boundingBox();assert.ok(cmpBox.x>=-1&&cmpBox.x+cmpBox.width<=page.viewportSize().width+1&&cmpBox.y>=-1&&cmpBox.y+cmpBox.height<=page.viewportSize().height+1,label+' compare dialog fits '+JSON.stringify(cmpBox));
 await cmp.getByRole('tab',{name:'Drag race',exact:true}).click();const drag=cmp.locator('.dragPanel');await drag.waitFor();
 assert.equal(await drag.locator('.dragPickers select').count(),2,label+' drag has A/B pickers');
 assert.equal(await drag.locator('.dragPickers select').first().locator('option').count(),7,label+' drag lists only stock vehicles');
 await drag.locator('.dragPickers select').nth(0).selectOption('vehicle:chiron');await drag.locator('.dragPickers select').nth(1).selectOption('vehicle:gt3-992');
 await page.waitForFunction(()=>document.querySelectorAll('.dragTable tbody tr').length===4,null,{timeout:8000});
 assert.ok((await drag.locator('.dragTable').textContent()).includes('400 m'),label+' drag table quarter mile');
 const dragBox=await cmp.boundingBox();assert.ok(dragBox.x>=-1&&dragBox.x+dragBox.width<=page.viewportSize().width+1&&dragBox.y>=-1&&dragBox.y+dragBox.height<=page.viewportSize().height+1,label+' drag dialog fits '+JSON.stringify(dragBox));
 if(label==='desktop'){
  await drag.getByRole('button',{name:'Start',exact:true}).click();await cmp.locator('.dragCountdown').waitFor();
  await page.waitForFunction(()=>document.querySelector('.dragLanes')?.getAttribute('data-phase')==='finished',null,{timeout:30000});
  assert.ok((await drag.locator('[data-testid="drag-winner"]').textContent()).includes('Chiron'),label+' drag winner badge');
  assert.ok((await drag.locator('[data-testid="drag-delta-time"]').textContent()).includes('Δ'),label+' drag Δs');
  assert.ok((await drag.locator('[data-testid="drag-delta-trap"]').textContent()).includes('km/h'),label+' drag Δkm/h');
  assert.equal(await drag.locator('.dragLane.winner').getAttribute('data-lane'),'a',label+' winner lane highlighted');
  assert.ok(await drag.getByRole('button',{name:'Race again',exact:true}).isVisible(),label+' race again button');
 }
 await cmp.getByRole('tab',{name:'Compare',exact:true}).click();await cmp.locator('.compareTable tbody tr').first().waitFor();
 await cmp.getByRole('button',{name:'Close comparison',exact:true}).click();await page.locator('.compareDialog[open]').waitFor({state:'detached'});
 await page.locator('.faultBadge').click();const fd=page.locator('.faultDialog[open]');await fd.waitFor();
 assert.equal(await fd.locator('.faultRow').count(),3,label+' three fault controls');
 assert.ok((await fd.locator('[data-testid="fault-summary"]').textContent()).includes('Healthy'),label+' starts healthy');
 assert.ok((await fd.locator('.faultRow[data-fault="boostLeak"]').textContent()).includes('Naturally aspirated'),label+' NA boost-leak notice on the default single engine');
 assert.ok(await fd.locator('.faultRow[data-fault="boostLeak"] .faultToggle').isDisabled(),label+' NA boost-leak toggle disabled');
 await fd.locator('.faultRow[data-fault="misfire"] .faultToggle').click();
 assert.ok((await fd.locator('[data-testid="fault-summary"]').textContent()).includes('Fault active'),label+' misfire activates');
 assert.ok((await fd.locator('.faultRow[data-fault="misfire"]').textContent()).includes('−20%'),label+' estimated loss shown');
 const fdBox=await fd.boundingBox();assert.ok(fdBox.x>=-1&&fdBox.x+fdBox.width<=page.viewportSize().width+1&&fdBox.y>=-1&&fdBox.y+fdBox.height<=page.viewportSize().height+1,label+' fault dialog fits '+JSON.stringify(fdBox));
 await fd.getByRole('button',{name:'Reset all to healthy',exact:true}).click();assert.ok((await fd.locator('[data-testid="fault-summary"]').textContent()).includes('Healthy'),label+' fault reset');
 await fd.getByRole('button',{name:'Close fault panel',exact:true}).click();await page.locator('.faultDialog[open]').waitFor({state:'detached'});
 assert.ok((await page.locator('.faultBadge').textContent()).includes('Healthy'),label+' fault badge healthy');
 await toggleMode(page);
 await page.locator('.workbench[data-mode="pro"]').waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('engine-lab-ui-mode')),'pro',label+' Pro mode persisted');
}
try{
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const desktop=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block',acceptDownloads:true});const p=await desktop.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await open(p);await simpleDefaults(p,'desktop');await assertHeaderFits(p,'desktop pro');
 assert.ok(await p.locator('.modeRail').isVisible(),'desktop Pro shows the mode rail');await p.locator('.workspacePanel').waitFor();
 assert.ok(await p.locator('.workspacePanel .term').count()>0,'pro panels include plain-language terms');
 await verifyPicker(p,'desktop');await p.keyboard.press('e');await picker(p).waitFor();await p.keyboard.press('Escape');await picker(p).waitFor({state:'hidden'});await showroomImages(p);await selectVehicle(p,'Hyundai Elantra N');assert.equal(await p.getByTestId('gear-count').textContent(),'8');
 await panel(p).getByLabel('Road surface',{exact:true}).selectOption('wet');await panel(p).getByLabel('Road surface',{exact:true}).selectOption('dry');
 await p.getByRole('button',{name:'Workspace settings',exact:true}).click();await p.locator('.settingsDialog').getByRole('button',{name:'Track',exact:true}).click();assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('engine-lab-exhaust-tuning'))).preset,'track','exhaust preset saved');await p.locator('.settingsDialog').getByLabel('Pop & bang intensity').fill('0.8');assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('engine-lab-exhaust-tuning'))).popIntensity,.8,'pop intensity saved');await p.locator('.settingsDialog').getByRole('button',{name:'Stock',exact:true}).click();await p.locator('.settingsDialog').getByLabel('Pop & bang intensity').fill('0.35');await p.getByLabel('Rendering quality').selectOption('eco');await p.getByLabel('Rendering quality').selectOption('high');await p.getByLabel('Rendering quality').selectOption('adaptive');await p.getByRole('button',{name:'Close workspace settings'}).click();
 const divider=p.getByRole('separator',{name:'Resize inspector'});const old=Number(await divider.getAttribute('aria-valuenow'));await divider.focus();await p.keyboard.press('ArrowLeft');assert.equal(Number(await divider.getAttribute('aria-valuenow')),old+10);
 await p.getByRole('button',{name:'Start engine',exact:true}).click();await p.waitForTimeout(600);await hold(p,'.cockpitBar .acceleratorPedal',1200);assert.ok(Number((await p.getByTestId('analog-rpm').textContent()).replaceAll(',',''))>0);
 await p.locator('.statusBadge').first().click();await p.locator('.badgePop').waitFor();assert.ok((await p.locator('.badgePop').textContent()).length>12);await p.locator('.badgePop button').click();await p.locator('.badgePop').waitFor({state:'detached'});
 assert.ok((await p.locator('.statusBadges').textContent()).includes('Temp'),'status badges visible on desktop');
 await hold(p,'.cockpitBar .brakePedal',1200);await p.waitForFunction(()=>Number(document.querySelector('.workspacePanel [data-testid="vehicle-speed"]')?.textContent||0)<1,{timeout:4000});await p.getByRole('button',{name:'Stop engine',exact:true}).click();
 await p.locator('.cockpitBar .gearSelector').getByRole('button',{name:'M',exact:true}).click();assert.equal(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent(),'M1');await p.locator('.cockpitBar').getByRole('button',{name:'Shift up',exact:true}).click();await p.waitForTimeout(900);assert.equal(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent(),'M2');await p.locator('.cockpitBar .gearSelector').getByRole('button',{name:'R',exact:true}).click();assert.equal(await p.locator('.workspacePanel').getByTestId('vehicle-gear').textContent(),'R');await p.locator('.cockpitBar .gearSelector').getByRole('button',{name:'D',exact:true}).click();
 await p.getByRole('button',{name:'Switch instrument data page'}).click();assert.ok((await p.locator('.miniMeters').textContent()).includes('TRIP'));await p.getByRole('button',{name:'Switch instrument data page'}).click();
 await mode(p,'Engineering').click();await panel(p).getByRole('button',{name:'Connecting rod',exact:true}).click();assert.ok((await p.locator('.partTag').textContent()).includes('Connecting rod'));await panel(p).getByLabel('Inspect cylinder').selectOption('2');
 await mode(p,'Dyno').click();await panel(p).getByLabel('Compare powertrain').selectOption('car:chiron');await panel(p).getByRole('button',{name:'Full RPM sweep'}).click();await p.getByRole('img',{name:'Interactive dynamometer power and torque curves'}).waitFor();await p.getByLabel('Inspect dyno RPM').fill('4000');assert.ok((await p.locator('.dynoValues').textContent()).includes('Chiron'));assert.ok((await p.locator('.dynoValues').textContent()).includes('Elantra'));
 await mode(p,'Systems').click();await panel(p).getByRole('button',{name:/3D thermal overlay/}).click();await p.locator('.heatLegend').waitFor();await p.getByLabel('Fan control').selectOption('manual');await p.getByLabel('Thermostat').selectOption('closed');await p.getByLabel('Thermostat').selectOption('auto');await p.getByLabel('Fan control').selectOption('auto');await panel(p).getByRole('button',{name:'Repair / cool'}).click();
 await mode(p,'Testing').click();await p.getByRole('button',{name:'Test current model'}).click();await p.getByTestId('physics-passed').waitFor();const checks=await p.getByTestId('physics-passed').textContent();assert.equal(checks.split('/')[0],checks.split('/')[1]);await p.getByRole('button',{name:'Run performance tests'}).click();await p.getByRole('img',{name:'Simulated top speed endurance run'}).waitFor();
 await selectVehicle(p,'Ford Mustang GT');assert.equal(await p.locator('.workbench').getAttribute('data-tab'),'tests');await mode(p,'Drive').click();assert.equal(await p.getByTestId('gear-count').textContent(),'10');await selectVehicle(p,'Bugatti Chiron');assert.equal(await p.getByTestId('gear-count').textContent(),'7');const aero=p.getByLabel('Aero and speed mode');assert.ok((await aero.textContent()).includes('420'));assert.ok((await aero.textContent()).includes('380'));
 await mode(p,'Testing').click();await p.getByRole('button',{name:'Test current model'}).click();await p.getByTestId('physics-passed').waitFor();const chiron=await p.getByTestId('physics-passed').textContent();assert.equal(chiron.split('/')[0],chiron.split('/')[1]);
 await selectEngine(p,'radial');assert.equal(await p.locator('.workbench').getAttribute('data-tab'),'tests');await openPicker(p);await picker(p).getByRole('button',{name:/Switch back to Bugatti Chiron/}).waitFor();await picker(p).getByRole('button',{name:'Close engine picker'}).click();await mode(p,'Drive').click();assert.ok(await p.locator('.cockpitBar').getByRole('button',{name:'D',exact:true}).isDisabled());assert.ok(await p.locator('.cockpitBar').getByRole('button',{name:'R',exact:true}).isDisabled());assert.ok(await p.locator('.cockpitBar').getByRole('button',{name:'M',exact:true}).isDisabled());await mode(p,'Systems').click();await p.getByRole('region',{name:'Air cooling system'}).waitFor();
 await p.getByRole('button',{name:'Install or download app'}).click();const download=p.waitForEvent('download');await p.getByRole('link',{name:/Download full offline app/}).click();assert.equal((await download).suggestedFilename(),'Engine-Lab-Full.html');assert.deepEqual(errs,[]);await desktop.close();console.log('PASS desktop: simple/pro modes, Korean toggle, sound, guide, badges, showroom, vehicle gearing, controls, inspect, dyno, thermal, benchmarks, compare+drag race, fault dialog, download');
 for(const [label,opts] of [['Android portrait',{...devices['Pixel 7']}],['small portrait',{viewport:{width:320,height:480},isMobile:true,hasTouch:true}],['Android landscape',{viewport:{width:915,height:412},isMobile:true,hasTouch:true}]]) {
  const ctx=await browser.newContext({...opts,serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);
  await assertHeaderFits(page,label+' simple');
  assert.equal(await page.locator('.workbench').getAttribute('data-mode'),'simple');
  assert.equal(await page.locator('.statusBadge').count(),5);
  await page.locator('.quickGuide button').click();await page.locator('.quickGuide').waitFor({state:'detached'});
  await assertCockpitFits(page,label+' simple',13,38);
  await page.locator('.mobileModeButtons .compareButton').click();const mcmp=page.locator('.compareDialog[open]');await mcmp.waitFor();await page.waitForFunction(()=>document.querySelectorAll('.compareTable tbody tr').length===5,null,{timeout:8000});const mb=await mcmp.boundingBox();assert.ok(mb.x>=-1&&mb.x+mb.width<=page.viewportSize().width+1&&mb.y>=-1&&mb.y+mb.height<=page.viewportSize().height+1,label+' compare dialog fits '+JSON.stringify(mb));
  await mcmp.getByRole('tab',{name:'Drag race',exact:true}).click();await mcmp.locator('.dragPanel').waitFor();await page.waitForFunction(()=>document.querySelectorAll('.dragTable tbody tr').length===4,null,{timeout:8000});const mdb=await mcmp.boundingBox();assert.ok(mdb.x>=-1&&mdb.x+mdb.width<=page.viewportSize().width+1&&mdb.y>=-1&&mdb.y+mdb.height<=page.viewportSize().height+1,label+' drag dialog fits '+JSON.stringify(mdb));
  await mcmp.getByRole('tab',{name:'Compare',exact:true}).click();await mcmp.locator('.compareChart').waitFor();
  await mcmp.getByRole('button',{name:'Close comparison',exact:true}).click();await page.locator('.compareDialog[open]').waitFor({state:'detached'});
  await page.locator('.faultBadge').click();const mfd=page.locator('.faultDialog[open]');await mfd.waitFor();const mfb=await mfd.boundingBox();assert.ok(mfb.x>=-1&&mfb.x+mfb.width<=page.viewportSize().width+1&&mfb.y>=-1&&mfb.y+mfb.height<=page.viewportSize().height+1,label+' fault dialog fits '+JSON.stringify(mfb));
  await mfd.locator('.faultRow[data-fault="misfire"] .faultToggle').click();assert.ok((await mfd.locator('[data-testid="fault-summary"]').textContent()).includes('Fault active'),label+' simple fault toggle works');
  await mfd.getByRole('button',{name:'Reset all to healthy',exact:true}).click();await mfd.getByRole('button',{name:'Close fault panel',exact:true}).click();await page.locator('.faultDialog[open]').waitFor({state:'detached'});
  await toggleMode(page);await page.locator('.workbench[data-mode="pro"]').waitFor();
  await assertHeaderFits(page,label+' pro');
  await assertCockpitFits(page,label+' pro',14);
  await verifyPicker(page,label);await assertCockpitFits(page,label+' collapsed');
  await mode(page,'Engineering').click();await assertCockpitFits(page,label+' expanded');await mode(page,'Drive').click();await assertCockpitFits(page,label+' drive');
  if(label==='Android portrait'){
   await showroomImages(page);await selectVehicle(page,'BMW M340i xDrive');
   const fsec=panel(page).locator('.faultSection');await fsec.waitFor();
   await fsec.getByLabel('Misfire Intensity').fill('50');assert.ok((await fsec.locator('.faultSummary').textContent()).includes('1 active'),label+' Pro misfire slider');
   await fsec.getByLabel('Boost leak Intensity').fill('40');await fsec.getByLabel('Overheat · cooling fault Intensity').fill('30');
   assert.ok((await fsec.locator('.faultSummary').textContent()).includes('3 active'),label+' Pro three faults active');
   await fsec.getByRole('button',{name:'Reset all to healthy',exact:true}).click();assert.ok((await fsec.locator('.faultSummary').textContent()).includes('Healthy'),label+' Pro faults reset');
   await page.locator('.mobileModeButtons').getByRole('button',{name:'Start',exact:true}).click();await hold(page,'.cockpitBar .acceleratorPedal',600);await hold(page,'.cockpitBar .brakePedal',300);await page.locator('.mobileModeButtons').getByRole('button',{name:'Stop',exact:true}).click();for(const name of ['Engineering','Dyno','Testing','Systems']){await mode(page,name).click();await panel(page).waitFor();await assertCockpitFits(page,label+' '+name);}await page.getByRole('button',{name:'Expand 3D view'}).click();await assertCockpitFits(page,label+' re-collapsed');
   await page.locator('.langToggle:visible').click();assert.ok((await page.locator('.cockpitPedals .brakePedal').textContent()).includes('브레이크'),label+' Korean pedal label');assert.ok((await page.locator('.statusBadges').textContent()).includes('온도'),label+' Korean badge label');await assertCockpitFits(page,label+' pro ko',14);
   await page.locator('.faultBadge').click();const kfd=page.locator('.faultDialog[open]');await kfd.waitFor();assert.ok((await kfd.locator('h2').textContent()).includes('고장·진단'),label+' Korean fault dialog title');assert.ok((await kfd.locator('.faultRow[data-fault="misfire"]').textContent()).includes('실화'),label+' Korean misfire label');await kfd.getByRole('button',{name:'고장 창 닫기',exact:true}).click();await page.locator('.faultDialog[open]').waitFor({state:'detached'});
   await page.locator('.modeToggle:visible').click();await page.locator('.workbench[data-mode="simple"]').waitFor();await assertCockpitFits(page,label+' simple ko',13,38);assert.ok((await page.locator('.mobileModeButtons').textContent()).includes('전문가 보기'),label+' Korean simple quick buttons');
  }
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS '+label);
 }
 const offline=await browser.newContext({offline:true,viewport:{width:1280,height:800},serviceWorkers:'block'}),file=await offline.newPage(),offlineErrors=[];file.on('pageerror',e=>offlineErrors.push(e.message));
 const path=resolve('dist/downloads/Engine-Lab-Full.html');const offlineHtml=readFileSync(path,'utf8');assert.ok(offlineHtml.includes('V3.6'));assert.ok(offlineHtml.includes('faultBadge'));assert.ok(offlineHtml.includes('dragTrack'));await open(file,pathToFileURL(path).href);await file.locator(".quickGuide button").click();await toggleMode(file);await file.locator('.modeRail').waitFor();await verifyPicker(file,'offline');await showroomImages(file);await selectVehicle(file,'Bugatti Chiron');await file.getByRole('button',{name:'Start engine',exact:true}).click();await hold(file,'.cockpitBar .acceleratorPedal',400);await mode(file,'Systems').click();await file.getByRole('region',{name:'Cooling system'}).waitFor();
 await file.locator('.faultBadge').click();const ofd=file.locator('.faultDialog[open]');await ofd.waitFor();assert.equal(await ofd.locator('.faultRow').count(),3);assert.ok((await ofd.locator('.faultRow[data-fault="boostLeak"]').textContent()).includes('Intensity'),'offline Pro dialog uses intensity sliders');const obRange=ofd.getByLabel('Boost leak Intensity');assert.equal(await obRange.isDisabled(),false,'offline Chiron has boost leak available');await obRange.fill('60');assert.ok((await ofd.locator('[data-testid="fault-summary"]').textContent()).includes('Fault active'));assert.ok((await ofd.locator('.faultRow[data-fault="boostLeak"]').textContent()).includes('−13%'),'offline boost leak estimated loss');await ofd.getByRole('button',{name:'Reset all to healthy',exact:true}).click();await ofd.getByRole('button',{name:'Close fault panel',exact:true}).click();await file.locator('.faultDialog[open]').waitFor({state:'detached'});
 await file.locator('.compareButton:visible').click();const ocmp=file.locator('.compareDialog[open]');await ocmp.waitFor();await ocmp.getByRole('tab',{name:'Drag race',exact:true}).click();await file.waitForFunction(()=>document.querySelectorAll('.dragTable tbody tr').length===4,null,{timeout:8000});assert.ok((await ocmp.locator('.dragTable').textContent()).includes('400 m'));await ocmp.getByRole('button',{name:'Close comparison',exact:true}).click();assert.deepEqual(offlineErrors,[]);await offline.close();console.log('PASS offline standalone: embedded gauge and showroom assets, ignition, cooling, fault dialog, drag tab');
}finally{await browser?.close();server.kill();}
