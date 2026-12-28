import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec,customSpec} from '../src/core/sim/consumption.js';
import {vehicleSpec,initialVehicle} from '../src/core/drivetrain/vehicle.js';
import {gearCount,gearRatio,speedAtRPM,shaftRPM,selectGear,planTransmission,shiftThresholds} from '../src/core/drivetrain/transmission.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const engine=id=>ENGINES.find(e=>e.id===id);
const config=e=>({engine:e,ignition:true,selector:'D',targetRPM:getSpec(e).maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'single',boostLimit:1,tune:defaultTune()});

test('all engine applications select the appropriate number of gears',()=>{
 const expected={single:6,i2:6,i3:5,i4:6,i5:8,i6:8,v6:8,v8c:8,v8f:7,diesel4:8,diesel6:10,ethanol4:6,lpg4:5,boxer4:7,boxer6:7,v10:7,v12:8,w16:7,rotary:7,two250:6,truck13:12,marine100:1,radial9:1,hydrogen4:6};
 for(const e of ENGINES){
  const s=getSpec(e),v=vehicleSpec(s,e.hybrid);
  assert.equal(gearCount(v),e.hybrid?1:expected[e.id],e.id);
  assert.ok(v.gears.every((r,i)=>r>0&&(i===0||r<v.gears[i-1])),e.id);
  assert.ok(v.finalDrive>0);
  if(e.hybrid)near(gearRatio(1,v),s.hybridProfile.motorRatio);
  else if(!v.transmission.bench)near(speedAtRPM(s.maxRPM,gearCount(v),v),v.transmission.designKmh);
 }
});
test('gear ratios and road speeds are inverse calculations; custom redline rematches final drive',()=>{
 for(const e of ENGINES){
  const s=getSpec(e),v=vehicleSpec(s,e.hybrid);
  for(let g=1;g<=gearCount(v);g++){
   const rpm=e.hybrid?s.hybridProfile.motorMaxRPM:s.maxRPM;
   near(shaftRPM(speedAtRPM(rpm,g,v)/3.6,g,v),rpm);
   if(g>1)assert.ok(speedAtRPM(rpm,g,v)>speedAtRPM(rpm,g-1,v));
  }
 }
 const e=engine('i4'),s=getSpec(e),v=vehicleSpec(s);
 const modified=getSpec({...e,customSpec:customSpec(e,{...s,maxRPM:5000})}),m=vehicleSpec(modified);
 assert.ok(m.finalDrive<v.finalDrive);
 near(speedAtRPM(modified.maxRPM,gearCount(m),m),v.transmission.designKmh);
});
test('shift thresholds work across all gearboxes without immediate reverse shifts',()=>{
 for(const e of ENGINES){
  const s=getSpec(e),v=vehicleSpec(s,e.hybrid),n=gearCount(v);
  for(const throttle of [0,.25,.5,.75,1])for(let g=1;g<=n;g++){
   const {up,down}=shiftThresholds(v,s,throttle);
   assert.ok(up>down);
   for(let speed=1;speed<130;speed+=.75){
    const state={...initialVehicle(),speed,gear:g},next=selectGear(state,v,s,throttle);
    assert.ok(next>=1&&next<=n&&Math.abs(next-g)<=1,e.id);
    if(next!==g){
     const planned=planTransmission(state,v,s,throttle,'D',.01);
     assert.equal(planned.gear,next);assert.ok(planned.shiftCooldown>0);
     assert.notEqual(selectGear({...state,gear:next},v,s,throttle),g,e.id);
     if(next<g)assert.ok(shaftRPM(speed,next,v)<s.maxRPM);
    }
   }
  }
 }
});
test('each multi-speed representative upshifts and brakes back to first gear',()=>{
 for(const id of ['i3','i4','v8f','diesel4','diesel6','truck13','w16','two250']){
  const e=engine(id),s=getSpec(e),v=vehicleSpec(s),c=config(e);let state=initialSimulation(e),highest=1;
  for(let i=0;i<1000;i++){state=stepSimulation(state,c,.05);highest=Math.max(highest,state.vehicle.gear);assert.ok(state.vehicle.gear<=gearCount(v));}
  assert.ok(highest>1,id+' should upshift');assert.ok(state.vehicle.speed>0,id);
  for(let i=0;i<500;i++)state=stepSimulation(state,{...c,brake:1},.05);
  assert.equal(state.vehicle.speed,0,id);assert.equal(state.vehicle.gear,1,id);
 }
});
test('fixed reductions remain one speed and hybrid gearing is independent of crankshaft redline',()=>{
 for(const e of ENGINES.filter(x=>x.hybrid||['marine100','radial9'].includes(x.id))){
  const s=getSpec(e),v=vehicleSpec(s,e.hybrid);
  assert.equal(selectGear({...initialVehicle(),speed:30,gear:8},v,s,1),1);
  assert.equal(gearCount(v),1);
  if(e.hybrid){const changed=vehicleSpec({...s,maxRPM:2000},true);near(gearRatio(1,v),gearRatio(1,changed));}
 }
});
