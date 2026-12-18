import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
async function assertCockpitFits(page,label){
 const layout=await page.evaluate(()=>{
  const viewport=window.visualViewport,nav=document.querySelector('.taskbar'),app=document.querySelector('.engineApp'),rect=nav.getBoundingClientRect();
  return {width:viewport?.width||innerWidth,height:viewport?.height||innerHeight,nav:{left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom},appHeight:app.getBoundingClientRect().height,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,buttons:[...nav.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {label:b.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};})};
 });
 assert.ok(layout.nav.bottom<=layout.height+1,label+' taskbar below viewport: '+JSON.stringify(layout));
 assert.ok(layout.nav.left>=-1&&layout.nav.right<=layout.width+1,label+' taskbar horizontally clipped');
 assert.ok(layout.scrollWidth<=layout.width+1&&layout.scrollHeight<=layout.height+1,label+' document scrolls');
 assert.equal(layout.buttons.length,12,label+' all controls rendered');
 for(const b of layout.buttons){assert.ok(b.width>0&&b.height>=38&&b.left>=layout.nav.left-1&&b.right<=layout.nav.right+1&&b.top>=layout.nav.top-1&&b.bottom<=layout.nav.bottom+1,label+' clipped '+JSON.stringify(b));}
}
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173'],{stdio:'inherit'});
let browser;
try{
 const url='http://127.0.0.1:4173';for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [name,options] of [['desktop',{viewport:{width:1366,height:900}}],['android',{...devices['Pixel 7']}]]) {
 const context=await browser.newContext({...options,serviceWorkers:'block'});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error')console.log(name,msg.text());});
 await page.goto(url,{waitUntil:'networkidle'});await page.locator('.engineApp').waitFor({state:'visible',timeout:20000});const monitor=page.locator(name==='android'?'.mobileConsole .monitorPanel':'.powerPanel .monitorPanel');await monitor.waitFor({state:'visible'});assert.equal(await monitor.locator('.monitorDiagnostics').count(),1);
 assert.equal(await page.locator('.analogFace').count(),2);
 await page.waitForFunction(()=>[...document.querySelectorAll('.analogFace')].every(x=>x.complete&&x.naturalWidth>0));
 if(name==='desktop'){
  const panel=page.locator('.powerPanel');
  await panel.getByLabel('Road surface',{exact:true}).selectOption('wet');
  await panel.getByLabel('Driven axle',{exact:true}).selectOption('AWD');
  await panel.getByRole('button',{name:'Start engine',exact:true}).click();
  await page.waitForTimeout(1600);
  await panel.getByRole('button',{name:'Systems',exact:true}).click();
  await panel.getByRole('region',{name:'Cooling system'}).waitFor();
  await panel.getByLabel('Fan control').selectOption('manual');
  await panel.getByLabel('Thermostat').selectOption('closed');
  await panel.getByLabel('Thermostat').selectOption('auto');
  await panel.getByLabel('Fan control').selectOption('auto');
  await panel.getByRole('img',{name:'Engine block, coolant and radiator outlet temperature trends'}).waitFor();
  await page.getByRole('button',{name:'Install or download app'}).click();
  const downloaded=page.waitForEvent('download');
  await page.getByRole('link',{name:'Download full offline app (.html) ↓'}).click();
  const file=await downloaded; assert.equal(file.suggestedFilename(),'Engine-Lab-Full.html');
  assert.ok(readFileSync(await file.path(),'utf8').includes('data-standalone="true"'));
  await page.getByRole('button',{name:'Close install panel'}).click();
  await panel.getByRole('button',{name:'Cycle',exact:true}).click();
  await panel.getByRole('img',{name:'Modeled cylinder pressure-volume loop'}).waitFor();
  const profiles=page.locator('.enginePanel .vehicleProfilePanel');
  await profiles.getByLabel('Vehicle configuration').selectOption('elantra-n');
  await page.locator('.stageTop h2').filter({hasText:'Elantra N'}).waitFor();
  assert.equal(await panel.locator('[data-testid="gear-count"]').textContent(),'8');
  await profiles.getByRole('button',{name:'Run performance tests'}).click();
  await profiles.getByRole('img',{name:'Simulated launch speed over time'}).waitFor();
  await profiles.getByText('BRAKING DISTANCE',{exact:true}).waitFor();
  await profiles.getByText('STEADY HIGHWAY ESTIMATE',{exact:true}).waitFor();
  await profiles.getByRole('img',{name:'Simulated top speed endurance run'}).waitFor();
  await profiles.getByLabel('Vehicle configuration').selectOption('mustang-gt');
  await page.locator('.stageTop h2').filter({hasText:'Mustang GT'}).waitFor();
  assert.equal(await panel.locator('[data-testid="gear-count"]').textContent(),'10');
  await profiles.getByLabel('Vehicle configuration').selectOption('chiron');
  await profiles.getByLabel('Aero and speed mode').selectOption('road');
  await profiles.getByText('380 km/h',{exact:true}).waitFor();
  await profiles.getByLabel('Aero and speed mode').selectOption('top');
  await profiles.getByRole('button',{name:'Run performance tests'}).click();
  await profiles.getByText('HIGH-SPEED BRAKING',{exact:true}).waitFor();
  await panel.getByRole('button',{name:'Tests',exact:true}).click();
  await panel.getByRole('button',{name:'Test current model'}).click();
  await panel.locator('[data-testid="physics-passed"]').filter({hasText:'12/12'}).waitFor({timeout:20000});
 }
 if(name==='android'){await assertCockpitFits(page,'initial mobile');await page.locator('.taskbar .taskIgnition').click();await page.waitForTimeout(1300);const pedal=page.locator('.taskbar .acceleratorPedal');await pedal.hover();await page.mouse.down();await page.waitForTimeout(3500);await page.mouse.up();const speed=await page.locator('.stageDrive [data-testid="vehicle-speed"]').textContent();assert.ok(Number(speed)>0,'accelerator should move simulated vehicle');const brake=page.locator('.taskbar .brakePedal');await brake.hover();await page.mouse.down();await page.waitForTimeout(3500);await page.mouse.up();assert.ok(Number(await page.locator('.stageDrive [data-testid="vehicle-speed"]').textContent())<Number(speed),'brakes reduce speed');await page.locator('.consoleHeadingActions').getByRole('button',{name:'Lab',exact:true}).click();await page.locator('.mobileConsole .engineering').waitFor({state:'visible'});await page.locator('.mobileConsole').getByRole('button',{name:'Full RPM sweep'}).click();await page.locator('.mobileConsole .dynoChart').waitFor({state:'visible'});await page.locator('.mobileConsole').getByRole('button',{name:'Tests',exact:true}).click();await page.locator('.mobileConsole').getByRole('button',{name:'Test current model'}).click();await page.locator('.mobileConsole [data-testid="physics-passed"]').waitFor({timeout:20000});
 await page.locator('.mobileConsole').getByRole('button',{name:'Cycle',exact:true}).click();
 await page.locator('.mobileConsole').getByRole('img',{name:'Modeled cylinder pressure-volume loop'}).waitFor();await page.locator('.taskbar').getByRole('button',{name:'Monitor',exact:true}).click();await monitor.waitFor({state:'visible'});await page.locator('.taskbar').getByRole('button',{name:'Engines',exact:true}).click();await page.locator('#mobileEngine').selectOption('i4');await page.locator('.stageTop h2').filter({hasText:'Inline four'}).waitFor();await page.locator('.taskbar').getByRole('button',{name:'Monitor',exact:true}).click();await monitor.waitFor({state:'visible'});}
 if(name==='android'){
  for(const size of [{width:320,height:480},{width:360,height:640},{width:393,height:600},{width:412,height:915},{width:740,height:360},{width:915,height:412}]){
   await page.setViewportSize(size);await page.waitForTimeout(200);
   await assertCockpitFits(page,JSON.stringify(size));
   await page.locator('.taskbar').getByRole('button',{name:'Engines',exact:true}).click();
   await assertCockpitFits(page,'engines '+JSON.stringify(size));
   await page.locator('.taskbar').getByRole('button',{name:'Monitor',exact:true}).click();
   await assertCockpitFits(page,'monitor '+JSON.stringify(size));
  }
  await page.setViewportSize({width:412,height:915});await page.waitForTimeout(200);
  await page.locator('.taskbar').getByRole('button',{name:'Engines',exact:true}).click();await page.locator('#mobileEngine').selectOption('hybrid_v6');
  await page.locator('.stageTop h2').filter({hasText:'V6 range extender'}).waitFor();
  await page.locator('.taskbar').getByRole('button',{name:'Power',exact:true}).click();
  await page.locator('.mobileConsole').getByRole('button',{name:'Hybrid ⚡',exact:true}).click();
  await page.locator('.mobileConsole .hybridSpec').getByText('150 kW',{exact:true}).waitFor();
  await page.locator('.mobileConsole .batteryBox').getByText('Battery · 18 kWh',{exact:true}).waitFor();
  await assertCockpitFits(page,'V6 hybrid');
  await page.locator('.taskbar').getByRole('button',{name:'Engines',exact:true}).click();await page.locator('#mobileEngine').selectOption('truck13');
  await page.locator('.stageTop h2').filter({hasText:'Truck diesel I6'}).waitFor();
  await page.locator('.taskbar').getByRole('button',{name:'Monitor',exact:true}).click();
  await page.locator('.mobileConsole').getByRole('button',{name:'Drive',exact:true}).click();
  await page.locator('.mobileConsole [data-testid="gear-count"]').filter({hasText:'12'}).waitFor();
  assert.equal(await page.locator('.mobileConsole .gearRow').count(),13);
 await page.locator('.mobileConsole').getByLabel('Road surface',{exact:true}).selectOption('ice');
 await page.locator('.mobileConsole').getByLabel('Driven axle',{exact:true}).selectOption('AWD');
 await assertCockpitFits(page,'realism controls');
  await assertCockpitFits(page,'12-speed truck');
  await page.evaluate(()=>document.documentElement.style.setProperty('--native-bottom-clearance','24px'));
  await assertCockpitFits(page,'native safe clearance');
  await page.locator('.taskbar').getByRole('button',{name:'Engines',exact:true}).click();
  const profiles=page.locator('.mobileConsole .vehicleProfilePanel');
  await profiles.getByLabel('Vehicle configuration').selectOption('prius-le');
  await page.locator('.stageTop h2').filter({hasText:'Prius LE'}).waitFor();
  await profiles.getByRole('button',{name:'Run performance tests'}).click();
  await profiles.getByRole('img',{name:'Simulated launch speed over time'}).waitFor();
  await profiles.getByText('BRAKING DISTANCE',{exact:true}).waitFor();
  await profiles.getByText('STEADY HIGHWAY ESTIMATE',{exact:true}).waitFor();
  await assertCockpitFits(page,'Prius benchmark');
  await page.locator('.taskbar').getByRole('button',{name:'Monitor',exact:true}).click();
  await page.locator('.mobileConsole').getByRole('button',{name:'Drive',exact:true}).click();
  await page.locator('.mobileConsole .transmissionPanel').getByText('e-CVT',{exact:true}).waitFor();
  await assertCockpitFits(page,'Prius e-CVT');
 }
 await page.waitForTimeout(400);assert.deepEqual(errors,[],name+' browser runtime errors');assert.equal(await page.locator('.appRecovery').count(),0,name+' recovery screen');console.log(name+' startup and monitor verified');await context.close();
 }
 // Open the actual downloadable file with all HTTP traffic disabled.
 const offline=await browser.newContext({viewport:{width:1366,height:900},offline:true,serviceWorkers:'block'});
 const local=await offline.newPage(),errors=[];
 local.on('pageerror',e=>errors.push(e.message));
 await local.goto(pathToFileURL(resolve('dist/downloads/Engine-Lab-Full.html')).href);
 await local.locator('.engineApp').waitFor({state:'visible',timeout:20000});
 await local.waitForFunction(()=>[...document.querySelectorAll('.analogFace')].every(x=>x.complete&&x.naturalWidth>0));
 assert.equal(await local.locator('.viewport canvas').count(),1);
 await local.locator('.enginePanel .vehicleProfilePanel').getByLabel('Vehicle configuration').selectOption('chiron');
 await local.locator('.stageTop h2').filter({hasText:'Chiron'}).waitFor();
 await local.locator('.powerPanel').getByRole('button',{name:'Start engine',exact:true}).click();
 await local.waitForFunction(()=>Number(document.querySelector('[data-testid="analog-rpm"]').textContent.replaceAll(',',''))>0);
 await local.locator('.powerPanel').getByRole('button',{name:'Systems',exact:true}).click();
 await local.getByRole('region',{name:'Cooling system'}).waitFor();
 assert.deepEqual(errors,[]);console.log('full downloaded HTML runs with HTTP disabled');await offline.close();
}finally{await browser?.close();server.kill();}
