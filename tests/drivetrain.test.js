import test from 'node:test';
import assert from 'node:assert/strict';
import {initialDrive,advance,shift,restart,engagement,telemetry,GEARS,CAR} from '../src/drivetrain.js';
const control={throttle:0,clutch:1,brake:0,road:'flat'};
function run(s,c,seconds){for(let i=0;i<Math.round(seconds*120);i++)s=advance(s,c,1/120);return s;}
test('clutch pedal has progressive engagement and open endpoints',()=>{assert.equal(engagement(1),0);assert.equal(engagement(0),1);assert.ok(engagement(.4)>engagement(.6));});
test('neutral revs without moving on level road',()=>{const s=run(initialDrive(),{...control,throttle:.8},2);assert.equal(s.v,0);assert.ok(telemetry(s).rpm>2000);});
test('open clutch transmits no torque in first gear',()=>{const s=run(shift(initialDrive(),1,1),{...control,throttle:.8},2);assert.equal(s.torque,0);assert.equal(s.v,0);});
test('clutch dumps at idle stall engine',()=>{const s=run(shift(initialDrive(),1,1),{...control,clutch:0},1);assert.equal(s.stalled,true);assert.equal(s.w,0);});
test('progressive launch accelerates and can synchronize',()=>{let s=shift(initialDrive(),1,1);s=run(s,{...control,throttle:.65},.3);s=run(s,{...control,clutch:.53,throttle:.7},2);s=run(s,{...control,clutch:0,throttle:.7},2);assert.equal(s.stalled,false);assert.ok(s.v>3);assert.ok(s.locked);assert.ok(Math.abs(s.slip)<1e-7);});
test('gear selection requires clutch or neutral and stalled restart requires safety',()=>{let s=initialDrive();assert.equal(shift(s,2,0).gear,0);s={...shift(s,1,1),stalled:true,w:0};assert.equal(restart(s,0).stalled,true);assert.equal(restart(s,1).stalled,false);});
test('grade causes rollback; brake holds; wet traction limits force',()=>{const hill=run(initialDrive(),{...control,road:'hill'},2);assert.ok(hill.v<0);assert.equal(run(initialDrive(),{...control,road:'hill',brake:1},2).v,0);let s={...shift(initialDrive(),1,1),w:500};s=advance(s,{...control,clutch:0,road:'wet'},1/120);assert.ok(Math.abs(s.torque*GEARS[1]*CAR.finalDrive/CAR.wheelRadius)<=CAR.mass*9.81*.46+1e-6);});
test('slip dissipates power and braking reduces speed',()=>{let s={...shift(initialDrive(),1,1),w:350};s=run(s,{...control,clutch:.55,throttle:.4},.4);assert.ok(s.temp>25);const v=run({...s,v:20,gear:0},{...control,brake:1},1).v;assert.ok(v<20);});
