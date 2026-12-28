import test from 'node:test';
import assert from 'node:assert/strict';
import {initialPower,advancePower,acceleratorTarget} from '../src/core/drivetrain/power.js';
const base={ignition:true,hybrid:false,targetRPM:3000,load:.2,mode:'auto'};
const run=(s,c,t)=>{for(let i=0;i<Math.round(t*20);i++)s=advancePower(s,c,.05);return s;};
test('ignition cranks then reaches requested RPM; stop coasts to zero',()=>{let s=advancePower(initialPower(),base,.05);assert.equal(s.phase,'cranking');assert.equal(s.combustion,false);s=run(s,base,3);assert.equal(s.rpm,3000);assert.equal(s.phase,'running');s=run(s,{...base,ignition:false},3);assert.equal(s.rpm,0);assert.equal(s.phase,'off');});
test('hybrid EV runs motor without piston combustion and consumes battery',()=>{const s=run(initialPower(),{...base,hybrid:true,mode:'ev',load:.4},3);assert.equal(s.rpm,0);assert.equal(s.generatorKW,0);assert.ok(s.motorRPM>0&&s.motorKW>0&&s.soc<65);});
test('auto hybrid starts for high demand then stops for light demand',()=>{const c={...base,hybrid:true,load:.8};let s=run(initialPower(),c,3);assert.ok(s.combustion&&s.generatorKW>0);s=run(s,{...c,load:.1},3);assert.equal(s.rpm,0);assert.equal(s.phase,'standby');assert.ok(s.motorKW>0);});
test('charge mode can replenish battery without motor demand',()=>{const s=run(initialPower(),{...base,hybrid:true,mode:'charge',load:0},5);assert.ok(s.soc>65);assert.ok(s.batteryKW<0);assert.equal(s.motorKW,0);});
test('auto starts on low battery and maintains hysteresis',()=>{const s=run({...initialPower(),soc:29},{...base,hybrid:true,load:.1},3);assert.ok(s.wantsEngine&&s.combustion);});
test('off stops both machines and EV cannot drain below battery reserve',()=>{let s=run({...initialPower(),soc:1.01},{...base,hybrid:true,mode:'ev',load:1},5);assert.ok(s.soc>=1);s=run(s,{...base,hybrid:true,ignition:false},4);assert.equal(s.motorRPM,0);assert.equal(s.motorKW,0);assert.equal(s.rpm,0);});

test('accelerator starts from idle, is progressive and respects engine ceilings',()=>{assert.equal(acceleratorTarget(0,9000),800);assert.equal(acceleratorTarget(1,9000),9000);assert.ok(acceleratorTarget(.5,9000)>800&&acceleratorTarget(.5,9000)<4900);assert.equal(acceleratorTarget(1,9000,true),6500);});
test('pressing accelerator raises RPM gradually; release returns to idle',()=>{let s=run(initialPower(),{...base,targetRPM:9000,throttle:0},2);assert.equal(s.rpm,800);const pressed={...base,targetRPM:9000,throttle:1};s=advancePower(s,pressed,.05);assert.ok(s.rpm>800&&s.rpm<9000);s=run(s,pressed,4);assert.equal(s.rpm,9000);s=run(s,{...pressed,throttle:0},4);assert.equal(s.rpm,800);});
test('hybrid accelerator triggers demand and auto restart but EV stays electric',()=>{const c={...base,hybrid:true,targetRPM:6500,load:.1,throttle:1};let s=run(initialPower(),c,4);assert.ok(s.combustion&&s.motorKW>20);s=run(s,{...c,throttle:0},5);assert.equal(s.rpm,0);assert.ok(s.motorKW<10);const ev=run(initialPower(),{...c,mode:'ev'},4);assert.equal(ev.rpm,0);assert.ok(ev.motorKW>20);});
test('accelerator cannot start ignition when switched off',()=>{const s=run(initialPower(),{...base,ignition:false,throttle:1},2);assert.equal(s.rpm,0);assert.equal(s.phase,'off');});
