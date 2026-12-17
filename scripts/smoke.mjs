import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173'],{stdio:'inherit'});
let browser;
try{
 const url='http://127.0.0.1:4173';for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [name,options] of [['desktop',{viewport:{width:1366,height:900}}],['android',{...devices['Pixel 7']}]]) {
 const context=await browser.newContext({...options,serviceWorkers:'block'});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error')console.log(name,msg.text());});
 await page.goto(url,{waitUntil:'networkidle'});await page.locator('.engineApp').waitFor({state:'visible',timeout:20000});const monitor=page.locator(name==='android'?'.mobileConsole .monitorPanel':'.powerPanel .monitorPanel');await monitor.waitFor({state:'visible'});assert.equal(await monitor.locator('.monitorDiagnostics').count(),1);
 if(name==='android'){await page.locator('.taskbar .taskIgnition').click();await page.waitForTimeout(1300);await page.locator('.consoleHeadingActions').getByRole('button',{name:'Lab',exact:true}).click();await page.locator('.mobileConsole .engineering').waitFor({state:'visible'});await page.locator('.mobileConsole').getByRole('button',{name:'Full RPM sweep'}).click();await page.locator('.mobileConsole .dynoChart').waitFor({state:'visible'});await page.locator('.taskbar').getByRole('button',{name:'Monitor',exact:true}).click();await monitor.waitFor({state:'visible'});await page.locator('.taskbar').getByRole('button',{name:'Engines',exact:true}).click();await page.locator('#mobileEngine').selectOption('i4');await page.locator('.stageTop h2').filter({hasText:'Inline four'}).waitFor();await page.locator('.taskbar').getByRole('button',{name:'Monitor',exact:true}).click();await monitor.waitFor({state:'visible'});}
 await page.waitForTimeout(400);assert.deepEqual(errors,[],name+' browser runtime errors');assert.equal(await page.locator('.appRecovery').count(),0,name+' recovery screen');console.log(name+' startup and monitor verified');await context.close();
 }
}finally{await browser?.close();server.kill();}
