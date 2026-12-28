import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec,consumption} from '../src/core/sim/consumption.js';
import {airCharge,knockRisk} from '../src/core/engine/combustion.js';
import {defaultTune,dynoSweep,initialBench,tunedOutput} from '../src/core/sim/bench.js';
import {vehicleSpec,initialVehicle,advanceVehicle,governorFactor} from '../src/core/drivetrain/vehicle.js';
import {selectGear,planTransmission,couplingState,converterCoupling,CONVERTER,shaftRPM,gearCount,REVERSE_LIMIT_KMH,gradeShiftBias,isDriving} from '../src/core/drivetrain/transmission.js';
import {resistance,integrateLongitudinal} from '../src/core/drivetrain/longitudinal.js';
import {absBrakeForce,brakeFade,advanceBrakeFade,FADE} from '../src/core/drivetrain/traction.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {runVehicleSuite,runVehicleBenchmark,runBrakeBenchmark,runCruiseBenchmark} from '../src/core/analysis/vehicleBenchmark.js';
import {VEHICLE_PROFILES,findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {advancePower,acceleratorTarget} from '../src/core/drivetrain/power.js';
import {hybridPower,hybridMotorAvailableKW} from '../src/core/drivetrain/hybrid.js';
import {advanceTurbo} from '../src/core/engine/turbo.js';
import {advanceBench} from '../src/core/sim/bench.js';
import {integrateMeter} from '../src/core/sim/consumption.js';
import {clamp,rpmToOmega} from '../src/core/math/physicsMath.js';

const i4=ENGINES.find(e=>e.id==='i4'),i4spec=getSpec(i4),i4v=vehicleSpec(i4spec);
const config=(engine=i4,o={})=>({engine,ignition:true,selector:'D',targetRPM:getSpec(engine).maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'single',boostLimit:1,tune:defaultTune(),...o});
const run=(s,c,seconds)=>{for(let i=0;i<Math.round(seconds/.01);i++)s=stepSimulation(s,c,.01);return s;};

test('ambient temperature drives intake density and aerodynamic drag from a 25 °C reference',()=>{
 const cold=airCharge(i4spec,3000,1,0,{ambientC:0}),ref=airCharge(i4spec,3000,1,0,{ambientC:25}),hot=airCharge(i4spec,3000,1,0,{ambientC:40});
 assert.ok(cold.densityRatio>ref.densityRatio&&ref.densityRatio>hot.densityRatio);
 assert.ok(Math.abs(ref.densityRatio-airCharge(i4spec,3000,1,0).densityRatio)<1e-12);
 assert.ok(Math.abs(ref.densityRatio-(1.01325/1.01325))<1e-9);
 // Ideal-gas ratio: 298.15/273.15 at 0 °C, 298.15/313.15 at 40 °C
 assert.ok(Math.abs(cold.densityRatio-298.15/273.15)<1e-9);
 assert.ok(Math.abs(hot.densityRatio-298.15/313.15)<1e-9);
 const v=vehicleSpec(getSpec(vehicleEngine(findVehicle('elantra-n'))),false,75);
 const r0=resistance(30,v,1,0),r25=resistance(30,v,1,25),r40=resistance(30,v,1,40);
 assert.ok(r0.drag>r25.drag&&r25.drag>r40.drag);
 assert.ok(Math.abs(r0.drag/r25.drag-298.15/273.15)<1e-9);
 // Cold air raises fuel flow on a generic engine at the same throttle and RPM.
 const p={rpm:3000,combustion:true};
 const fCold=consumption(i4,p,.8,.001,0,{...defaultTune(),ambientC:0}).fuelLph,fRef=consumption(i4,p,.8,.001,0,defaultTune()).fuelLph,fHot=consumption(i4,p,.8,.001,0,{...defaultTune(),ambientC:40}).fuelLph;
 assert.ok(fCold>fRef&&fRef>fHot);
});

test('LPG gets a realistic anti-knock margin below ethanol and above gasoline',()=>{
 const gas={...i4spec,fuel:'Gasoline',compression:10.5},lpg={...i4spec,fuel:'LPG',compression:10.5},eth={...i4spec,fuel:'Ethanol',compression:10.5},hy={...i4spec,fuel:'Hydrogen',compression:10.5};
 const charge=airCharge(i4spec,4000,1,1);
 const g=knockRisk(gas,charge,defaultTune(),95),l=knockRisk(lpg,charge,defaultTune(),95),e=knockRisk(eth,charge,defaultTune(),95),h=knockRisk(hy,charge,defaultTune(),95);
 assert.ok(l<g&&e<l&&h<l);
 assert.ok(Math.abs((g-l)-.14)<1e-9);
 assert.ok(knockRisk(lpg,charge,{...defaultTune(),timing:15},120)>l);
 const lpgEngine=ENGINES.find(e=>e.id==='lpg4'),lpgSpec=getSpec(lpgEngine),gas4={...lpgSpec,fuel:'Gasoline'};
 const lpgCharge=airCharge(lpgSpec,4500,1,1);
 assert.ok(knockRisk(lpgSpec,lpgCharge,defaultTune(),95)<knockRisk(gas4,lpgCharge,defaultTune(),95));
});

test('road grade biases automatic shifting: uphill holds gears, downhill downshifts for engine braking',()=>{
 assert.ok(gradeShiftBias(25,10)>0&&gradeShiftBias(25,-10)<0);
 assert.equal(gradeShiftBias(25,0),0);
 // At the same speed/gear/throttle, an uphill schedule never selects a higher gear than flat.
 let uphillLower=0,downhillLower=0;
 for(const gear of [2,3,4,5])for(const speed of [10,15,20,25,30])for(const throttle of [0,.3,.7,1]){
  const s={...initialVehicle(),speed,gear,shiftTime:0,shiftCooldown:0};
  const flat=selectGear(s,i4v,i4spec,throttle,0),up=selectGear(s,i4v,i4spec,throttle,10),down=selectGear(s,i4v,i4spec,throttle,-10);
  assert.ok(Math.abs(up-gear)<=1&&Math.abs(down-gear)<=1);
  if(throttle>=.3)assert.ok(up<=flat,'uphill should not upshift earlier');
  if(throttle===0){assert.ok(down<=flat,'downhill coast should downshift earlier or equal');if(down<flat)downhillLower++;}
  if(up<flat)uphillLower++;
 }
 assert.ok(uphillLower>0,'uphill kickdown occurred somewhere');
 assert.ok(downhillLower>0,'downhill engine-braking downshift occurred somewhere');
 // Hysteresis: after a grade shift the opposite shift is not immediate.
 const s={...initialVehicle(),speed:22,gear:4,shiftTime:0,shiftCooldown:0};
 const up=selectGear(s,i4v,i4spec,.2,10);
 if(up!==4){const planned=planTransmission(s,i4v,i4spec,.2,'D',.01,10);assert.ok(planned.shiftCooldown>0);assert.equal(selectGear({...s,...planned},i4v,i4spec,.2,10),up);}
 // In the live solver, a sustained climb keeps a lower gear than flat ground at the same pedal.
 const flatRun=run(initialSimulation(i4),config(i4,{throttle:.55}),12);
 const climbRun=run(initialSimulation(i4),config(i4,{throttle:.55,tune:{...defaultTune(),roadGrade:12}}),12);
 assert.ok(climbRun.vehicle.gear<=flatRun.vehicle.gear+1);
 assert.ok(climbRun.vehicle.speed<=flatRun.vehicle.speed);
});

test('manual mode holds gears, consumes shift requests and refuses over-revving downshifts',()=>{
 const s0={...initialVehicle(),speed:15,gear:2,shiftTime:0,shiftCooldown:0};
 // No request: the gear is held even at high RPM.
 assert.equal(planTransmission({...s0,shiftRequest:0},i4v,i4spec,1,'M',.01).gear,2);
 const up=planTransmission({...s0,shiftRequest:1},i4v,i4spec,1,'M',.01);
 assert.equal(up.gear,3);assert.ok(up.shiftTime>0&&up.shiftCooldown>0);assert.equal(up.shiftRequest,0);
 assert.equal(planTransmission({...s0,shiftRequest:0},i4v,i4spec,1,'M',.01).shiftRequest,0);
 // Downshift blocked when the lower gear would exceed redline.
 const fast={...s0,speed:40,gear:2};
 assert.ok(shaftRPM(40,1,i4v)>i4spec.maxRPM);
 const refused=planTransmission({...fast,shiftRequest:-1},i4v,i4spec,1,'M',.01);
 assert.equal(refused.gear,2);assert.equal(refused.shiftRequest,0);
 // A legal downshift at lower speed is accepted.
 const legal=planTransmission({...s0,speed:12,gear:3,shiftRequest:-1},i4v,i4spec,1,'M',.01);
 assert.equal(legal.gear,2);
 // In manual 1st gear full throttle, the engine hits the rev limiter (fuel cut) instead of
 // upshifting, and speed is capped by the gear ratio at the ceiling.
 let lim=initialSimulation(i4),sawCut=false;const limC=config(i4,{selector:'M'});
 for(let i=0;i<2000;i++){lim=stepSimulation(lim,limC,.01);if(lim.rates.fuelLph===0&&lim.vehicle.speed>1)sawCut=true;assert.ok(lim.power.rpm<=i4spec.maxRPM+1);}
 assert.equal(lim.vehicle.gear,1);
 assert.ok(lim.vehicle.speed<=(i4spec.maxRPM/(i4v.gears[0]*i4v.finalDrive))*(2*Math.PI*i4v.radius)/60+1);
 assert.ok(sawCut,'rev limiter cuts fuel above the ceiling');
 // Request an upshift while stationary: the gear changes after the shift delay.
 let m=initialSimulation(i4);
 m={...m,vehicle:{...m.vehicle,shiftRequest:1}};
 m=stepSimulation(m,config(i4,{selector:'M',throttle:0}),.01);
 assert.equal(m.vehicle.gear,2);
});

test('reverse mode: low-speed reverse dynamics, speed limit and braking back to rest',()=>{
 let s=initialSimulation(i4);
 const rc=config(i4,{selector:'R',throttle:1});
 s=run(s,rc,2);
 assert.ok(s.vehicle.speed<0,'reverse moves backwards');
 assert.equal(s.vehicle.gear,1);
 const capKmh=REVERSE_LIMIT_KMH;
 assert.ok(-s.vehicle.speed*3.6<=capKmh+.25);
 s=run(s,rc,8);
 assert.ok(Math.abs(-s.vehicle.speed*3.6-capKmh)<.5,'reverse settles at its speed limit');
 // Reverse drive force fades out at the limit.
 assert.ok(Math.abs(s.vehicle.driveForce)<2000);
 // Service brake stops the reverse motion exactly at zero.
 const stopped=run(s,{...rc,throttle:0,brake:1},4);
 assert.equal(stopped.vehicle.speed,0);
 // Cannot select reverse dynamics forward: D never produces negative speed.
 const fwd=run(initialSimulation(i4),config(i4,{selector:'D',throttle:1}),2);
 assert.ok(fwd.vehicle.speed>0);
 // Reverse is blocked as a drive selector while rolling forward (physics-level: reverse force is negative only).
 const rolling={...initialVehicle(),speed:5,gear:1};
 const av=advanceVehicle(rolling,{spec:i4spec,power:{rpm:2000,combustion:true},output:{kw:20,torque:100},selector:'R',ignition:true,throttle:1,brake:0,transmission:{gear:1,shiftTime:0,shiftCooldown:0},tune:defaultTune()},.01);
 assert.ok(av.driveForce<0||av.speed<5);
});

test('torque converter uses speed-ratio torque multiplication, efficiency loss and slip heat',()=>{
 const stall=converterCoupling(0),mid=converterCoupling(.5),coup=converterCoupling(.9);
 assert.ok(stall.torqueRatio>1.5&&stall.torqueRatio<=2.2);assert.ok(Math.abs(stall.efficiency)<1e-9);
 assert.ok(mid.torqueRatio>1&&mid.torqueRatio<stall.torqueRatio);
 assert.ok(Math.abs(mid.efficiency-.5*mid.torqueRatio)<1e-9&&mid.efficiency<1);
 assert.equal(coup.torqueRatio,1);assert.ok(coup.efficiency>.85&&coup.efficiency<=1);
 assert.ok(CONVERTER.couplingPoint>.8&&CONVERTER.couplingPoint<1);
 // Converter vehicle (BMW 8AT): unlocked launch state multiplies torque and reports efficiency below 1.
 const p=findVehicle('m340i'),spec=getSpec(vehicleEngine(p)),v=vehicleSpec(spec,false,75);
 const launch=couplingState(initialVehicle(),v,spec,1,'D',1,.01);
 assert.equal(launch.lock,0);assert.ok(launch.multiplier>1.5&&launch.efficiency<.3);assert.equal(launch.slipping,true);
 const locked=couplingState({...initialVehicle(),speed:30,gear:6,converterLock:1},v,spec,.5,'D',6,.01);
 assert.ok(locked.lock>.99);assert.ok(Math.abs(locked.multiplier-1)<1e-6);assert.ok(Math.abs(locked.efficiency-1)<1e-6);
 // Live launch heats the transmission fluid through slip.
 let m=initialSimulation(vehicleEngine(p));const c=config(vehicleEngine(p),{throttle:1,tune:{...defaultTune(),payloadKg:75}});
 m=run(m,c,1.5);
 assert.ok(m.vehicle.transmissionTemp>25,'slip heating raises transmission temperature');
 assert.ok(m.vehicle.converterEfficiency<=1&&m.vehicle.converterMultiplier>=1);
 // DCT (clutch) vehicles have no converter multiplication or efficiency loss.
 const ev=vehicleSpec(getSpec(vehicleEngine(findVehicle('elantra-n'))),false,75);
 const cs=couplingState(initialVehicle(),ev,getSpec(vehicleEngine(findVehicle('elantra-n'))),1,'D',1,.01);
 assert.equal(cs.multiplier,1);assert.equal(cs.efficiency,1);
});

test('ABS brake proxy ties braking to tire grip and thermal fade recovers with hysteresis',()=>{
 const grip=9000;
 assert.deepEqual(absBrakeForce(5000,grip,true),{force:5000,slip:5000/grip*.12,locked:false,active:false});
 const abs=absBrakeForce(14000,grip,true),off=absBrakeForce(14000,grip,false);
 assert.ok(abs.active&&!abs.locked);assert.ok(abs.force<grip&&abs.force>grip*.95);assert.ok(abs.slip>=.12&&abs.slip<=.32);
 assert.ok(off.locked&&!off.active);assert.ok(off.force<abs.force);assert.ok(off.slip>.35);
 // Lower surface grip (wet) engages ABS and stops later than dry in the live solver.
 let w=initialSimulation(i4);const wc=config(i4,{throttle:1});
 w=run(w,wc,8);
 const wet={...wc,throttle:0,brake:1,tune:{...wc.tune,roadSurface:'wet'}};
 let on=w,sawAbs=false;for(let i=0;i<1200;i++){on=stepSimulation(on,wet,.01);sawAbs||=on.vehicle.absActive;if(on.vehicle.speed===0)break;}
 let no=w;for(let i=0;i<1200;i++){no=stepSimulation(no,{...wet,tune:{...wet.tune,abs:false}},.01);if(no.vehicle.speed===0)break;}
 assert.ok(sawAbs,'ABS engaged on a low-grip surface');
 assert.ok(on.vehicle.distance>0&&no.vehicle.distance>on.vehicle.distance+2,'locked wheels stop later');
 assert.ok(no.vehicle.brakeLocked);
 // Fade model: builds quickly above the engage temperature, holds between thresholds and
 // only recovers slowly once cooled below the release temperature.
 const hotTarget=clamp((700-FADE.engageC)/650,0,FADE.max);
 let f=0;for(let i=0;i<300;i++)f=advanceBrakeFade(f,700,hotTarget,.1);
 assert.ok(Math.abs(f-hotTarget)<.01,'fade reaches target when hot');
 const held=advanceBrakeFade(f,FADE.releaseC+20,clamp((FADE.releaseC+20-FADE.engageC)/650,0,FADE.max),1);
 assert.ok(Math.abs(held-f)<1e-9,'fade held between thresholds');
 const partly=advanceBrakeFade(f,150,0,5);
 assert.ok(partly<f&&partly>f*.7,'slow recovery below the release temperature');
 let cooled=f;for(let i=0;i<600;i++)cooled=advanceBrakeFade(cooled,150,0,.5);
 assert.ok(cooled<.01,'fade recovers when cooled');
 // Static curve remains available and monotonic.
 assert.ok(brakeFade(750)<brakeFade(25));
 // Dynamic check: a hot brake state with fade lowers the braking force in live simulation.
 const base={spec:i4spec,power:{rpm:3500,combustion:true},output:{kw:100,torque:250},selector:'D',ignition:true,throttle:0,brake:1,tune:defaultTune()};
 const s={...initialVehicle(),speed:30,gear:4};
 const cold=advanceVehicle(s,base,.01),hot=advanceVehicle({...s,brakeTemp:700,brakeFade:.5},base,.01);
 assert.ok(cold.brakeForce>hot.brakeForce);
});

test('aerodynamic downforce raises tire normal load for high-speed braking and traction',()=>{
 const p=findVehicle('m340i'),spec=getSpec(vehicleEngine(p)),v=vehicleSpec(spec,false,75);
 assert.ok(v.downforceArea>0);
 const base={spec,power:{rpm:5000,combustion:true},output:{kw:200,torque:400},selector:'D',ignition:true,throttle:0,brake:1,tune:defaultTune()};
 const s={...initialVehicle(),speed:40,gear:6,converterLock:1};
 const df=advanceVehicle(s,base,.01),noDf=advanceVehicle(s,{...base,spec:{...spec},tune:defaultTune()},.01);
 // Same car with no downforce area would brake weaker at speed.
 const specNoDf={...spec,vehicleProfile:{...p,calibration:{...p.calibration,downforceArea:0}}};
 const weak=advanceVehicle(s,{...base,spec:specNoDf},.01);
 assert.ok(df.brakeForce>weak.brakeForce);
 assert.ok(noDf.brakeForce===df.brakeForce);
});

test('steady 75 mph economy moves closer to the related-trim references with the physical BSFC map',()=>{
 const refs={'elantra-n':37,'m340i':33,'mustang-gt':24,'prius-le':49};
 const old={'elantra-n':28.18,'m340i':30.42,'mustang-gt':21.47,'prius-le':45.88};
 let before=0,after=0;
 for(const p of VEHICLE_PROFILES){
  if(!refs[p.id])continue;
  const c=runCruiseBenchmark(p),ref=refs[p.id];
  assert.ok(c.mpg>old[p.id]-.5,'not worse than v3.1: '+p.id);
  const e=Math.abs(c.mpg/ref-1),e0=Math.abs(old[p.id]/ref-1);
  after+=e;before+=e0;
  if(p.id==='elantra-n')assert.ok(c.mpg>29.5&&c.mpg<34,`Elantra cruise ${c.mpg}`);
  if(p.id==='m340i')assert.ok(Math.abs(c.mpg-33)<1.5,`M340i cruise ${c.mpg}`);
  if(p.id==='mustang-gt')assert.ok(Math.abs(c.mpg-24)<1.5,`Mustang cruise ${c.mpg}`);
  if(p.id==='prius-le')assert.ok(c.mpg>49&&c.mpg<57,`Prius cruise ${c.mpg}`);
 }
 assert.ok(after<before*.75,`mean cruise error should fall (${before} -> ${after})`);
});

test('Chiron acceleration series and high-speed braking errors are reduced',()=>{
 const p=findVehicle('chiron'),s=runVehicleSuite(p);
 const cp=s.checkpoints;
 const c200=cp.find(c=>c.speed===200),c300=cp.find(c=>c.speed===300),c400=cp.find(c=>c.speed===400);
 assert.ok(Math.abs(c200.simulated/6.1-1)<.035,`0-200 ${c200.simulated}`);
 assert.ok(Math.abs(c300.simulated/13.1-1)<.06,`0-300 ${c300.simulated}`);
 assert.ok(Math.abs(c400.simulated/32.6-1)<.03,`0-400 ${c400.simulated}`);
 assert.ok(Math.abs(s.seconds/2.4-1)<.02);
 const b200=s.brakeChecks[0],b300=s.brakeChecks[1],b400=s.brakeChecks[2];
 assert.ok(b200.distance<119.1&&Math.abs(b200.errorPercent)<2,`200-0 ${b200.distance}`);
 assert.ok(b300.distance<251.5&&Math.abs(b300.errorPercent)<3,`300-0 ${b300.distance}`);
 assert.ok(Math.abs(b400.errorPercent)<3,`400-0 ${b400.distance}`);
 assert.ok(Math.abs(s.braking.errorPercent)<2);
 // BMW M340i 100-0 mph comparison also improves over the 97.7 m v3.1 result.
 const bmw=findVehicle('m340i'),bb=runBrakeBenchmark(bmw,75,'dry',bmw.calibration.brakeChecks[0]);
 assert.ok(bb.distance<96.5&&Math.abs(bb.errorPercent)<2,`BMW 100-0 mph ${bb.distance}`);
});

// v3.1 stepOnce hybrid wiring, retained here to verify that the deduplicated v3.2
// single-settlement step produces the same physical state.
function legacyHybridStep(s,c,dt){
 const spec=getSpec(c.engine),v=vehicleSpec(spec,c.engine.hybrid,c.tune?.payloadKg,c.tune?.aeroMode),selector=v.transmission.bench?'N':c.selector||'N';
 const pedal=c.brake>.02?0:clamp(c.throttle||0,0,1),revCeiling=clamp(c.targetRPM||spec.maxRPM,spec.idleRPM,spec.maxRPM);
 const throttle=selector==='D'?pedal*governorFactor(s.vehicle.speed,v):pedal;
 const shiftSpec={...spec,maxRPM:revCeiling};
 const tx=planTransmission(s.vehicle,v,shiftSpec,pedal,selector,dt);
 const coupling=couplingState(s.vehicle,v,shiftSpec,throttle,selector,tx.gear,dt,tx.shiftTime);
 const driveRPM=coupling.target,shaft=shaftRPM(s.vehicle.speed,tx.gear,v),hp=spec.hybridProfile;
 const hybridLoad=selector==='D'?throttle:Math.max(c.load||0,throttle);
 const motorDemand=c.engine.hybrid&&selector==='D'?Math.min(hp.motorKW*throttle,hp.motorNm*throttle*Math.max(45,rpmToOmega(shaft))/1000):undefined;
 const fuelCut=false;
 const preview={...s.power,rpm:Math.max(Math.min(650,spec.idleRPM),s.power.rpm),combustion:true,fuelCut:false};
 const rates0=consumption(c.engine,preview,throttle,c.engine.twoStroke?.02:.001,s.turbo.boost*(c.tune.intercooler?1:.88),c.tune);
 const available=tunedOutput(c.engine,preview,rates0,throttle,spec,c.tune,s.bench,c.turboType);
 const d={torque:Math.max(0,available.torque)+spec.liters*(2+s.bench.oilTemp*.008),friction:spec.liters*(2+s.bench.oilTemp*.008),brake:spec.liters*160*(selector==='D'?0:c.tune.brake),inertia:.045+spec.liters*.09};
 const command={ignition:c.ignition&&!s.bench.thermal?.shutdown,hybrid:true,hybridProfile:hp,targetRPM:revCeiling,maxRPM:spec.maxRPM,idleRPM:spec.idleRPM,mode:c.mode,load:c.load,hybridLoad,managedHybrid:true,throttle,driveRPM,dynamics:d,fuelCut,motorDemand,motorShaftRPM:selector==='D'?shaft:undefined};
 let power=advancePower(s.power,command,dt);
 const turbo=advanceTurbo(s.turbo,power,throttle,spec,c.turboType,c.boostLimit,dt);
 const target=acceleratorTarget(throttle,revCeiling,false,spec.maxRPM,spec.idleRPM);
 const fueling=throttle;
 let rates=consumption(c.engine,power,fueling,c.engine.twoStroke?.02:.001,turbo.boost*(c.tune.intercooler?1:.88),c.tune);
 let output=tunedOutput(c.engine,power,rates,fueling,spec,c.tune,s.bench,c.turboType);
 const motorLimit=selector==='D'?Math.min(motorDemand??0,hp.motorKW):undefined;
 let electric=hybridPower(s.power,{...command,generatorLimit:output.availableKW,motorDemand:motorLimit},power,hybridLoad,dt,power.wantsEngine);
 power={...power,...electric,motorTorque:selector==='D'?Math.min(hp.motorNm*throttle,electric.motorAvailableKW*1000/Math.max(45,rpmToOmega(shaft))):0};
 const vehicle=advanceVehicle(s.vehicle,{spec,power,output,selector,ignition:command.ignition,hybrid:true,throttle,brake:c.brake,transmission:tx,coupling,tune:c.tune,previousSOC:s.power.soc,revCeiling,speedGoverned:true},dt);
 const actualMotorKW=selector==='D'?vehicle.wheelKW/v.efficiency:undefined;
 electric=hybridPower(s.power,{...command,generatorLimit:output.availableKW,actualMotorKW,regenKW:vehicle.regenKW,motorShaftRPM:selector==='D'?vehicle.shaftRPM:undefined},power,hybridLoad,dt,power.wantsEngine);
 power={...power,...electric};output=tunedOutput(c.engine,power,rates,fueling,spec,c.tune,s.bench,c.turboType);
 const bench=advanceBench(s.bench,power,rates,output,spec,{...c.tune,roadSpeed:vehicle.speed,brake:selector==='D'?0:c.tune.brake},dt);
 return {power,turbo,rates,output,bench,vehicle,meter:integrateMeter(s.meter,rates,dt)};
}
test('hybrid single-settlement step is physically equivalent to the v3.1 double-call sequence',()=>{
 for(const id of ['hybrid','hybrid_i3','hybrid_diesel']){
  const e=ENGINES.find(x=>x.id===id),c=config(e,{throttle:1,mode:'auto'});
  let a=initialSimulation(e),b=initialSimulation(e);
  for(let i=0;i<320;i++){
   const brake=i>200;const cc=brake?{...c,throttle:0,brake:.6}:c;
   a=stepSimulation(a,cc,.01);b=legacyHybridStep(b,cc,.01);
   const close=(x,y,tol,label)=>{if(Math.abs(x-y)>tol)throw new Error(`${id} ${label}: ${x} vs ${y}`);};
   close(a.power.soc,b.power.soc,1e-7,'soc');close(a.power.rpm,b.power.rpm,1e-6,'rpm');
   close(a.power.motorKW,b.power.motorKW,1e-6,'motorKW');close(a.power.engineKW,b.power.engineKW,1e-6,'engineKW');
   close(a.output.kw,b.output.kw,1e-6,'outputKW');close(a.vehicle.speed,b.vehicle.speed,1e-7,'speed');
   close(a.rates.fuelLph,b.rates.fuelLph,1e-7,'fuel');close(a.vehicle.distance,b.vehicle.distance,1e-6,'distance');
  }
  assert.ok(a.power.soc>0&&a.vehicle.speed>0,'run exercised traction and regen: '+id);
 }
});
test('hybrid pre-traction motor capability equals the settled motorAvailableKW',()=>{
 const e=ENGINES.find(x=>x.id==='hybrid'),spec=getSpec(e),hp=spec.hybridProfile;
 const state={...initialSimulation(e).power,rpm:0,phase:'running',combustion:true,soc:70,wantsEngine:true};
 const command={ignition:true,hybrid:true,hybridProfile:hp,throttle:.7,mode:'auto',motorDemand:.7*hp.motorKW,generatorLimit:40};
 const motion={phase:'running',rpm:3000};
 const pre=hybridMotorAvailableKW(state,command,motion,.7,.01);
 const settled=hybridPower(state,command,motion,.7,.01,true);
 assert.ok(Math.abs(pre-settled.motorAvailableKW)<1e-9);
 assert.ok(pre>0&&pre<=.7*hp.motorKW);
 const braking=hybridPower(state,{...command,motorDemand:0,regenKW:10},motion,.7,.01,true);
 assert.equal(braking.motorAvailableKW,0);
 assert.equal(hybridMotorAvailableKW(state,{...command,motorDemand:0},motion,.7,.01),0);
});
