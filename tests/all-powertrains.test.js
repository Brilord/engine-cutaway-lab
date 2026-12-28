import test from 'node:test';
import assert from 'node:assert/strict';
import {TEST_MODELS,checkId,runPowertrainChecks} from '../src/core/analysis/powertrainChecks.js';
import {VEHICLE_PROFILES,findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {runTopSpeedBenchmark,runVehicleSuite} from '../src/core/analysis/vehicleBenchmark.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {vehicleSpec,governorFactor} from '../src/core/drivetrain/vehicle.js';
import {resistance} from '../src/core/drivetrain/longitudinal.js';

for(const engine of TEST_MODELS)test('full solver scenario: '+checkId(engine),()=>{
 const r=runPowertrainChecks(engine);
 assert.equal(r.passed,r.total,r.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));
 assert.ok(r.peakRPM>0&&r.peakKW>0);
});
for(const p of VEHICLE_PROFILES)test('120-second top speed, stable gear and cooling: '+p.id,()=>{
 const r=runTopSpeedBenchmark(p);
 assert.ok(r.stable,p.id+' final 10s not stable');
 assert.ok(Math.abs(r.errorPercent)<1,p.id+' speed limit '+r.finalSpeed);
 assert.ok(r.maximum<=r.target+.01);
 assert.ok(r.peakCoolant<110&&!r.shutdown&&r.health>=99);
 if(p.id==='chiron'){assert.equal(r.finalGear,7);assert.ok(r.finalSpeed>418);}
 if(p.id==='elantra-n')assert.ok(r.gearMax>=6);
});
test('Chiron aero modes use distinct manufacturer limits and drag; road mode never reaches 400',()=>{
 const p=findVehicle('chiron'),spec=getSpec(vehicleEngine(p)),top=vehicleSpec(spec,false,75,'top'),road=vehicleSpec(spec,false,75,'road'),handling=vehicleSpec(spec,false,75,'handling');
 assert.equal(top.topKmh,420);assert.equal(road.topKmh,380);assert.equal(handling.topKmh,380);
 assert.ok(top.cdA<road.cdA&&road.cdA<handling.cdA);
 assert.ok(resistance(100,top,1).drag<resistance(100,road,1).drag);
 const r=runTopSpeedBenchmark(p,75,'road'),h=runTopSpeedBenchmark(p,75,'handling');
 assert.ok(r.finalSpeed>378&&r.maximum<=380);assert.ok(h.finalSpeed>378&&h.maximum<=380);
 assert.equal(governorFactor(380/3.6,road),0);assert.equal(governorFactor(380/3.6,top),1);
});
test('Chiron long acceleration and independent high-speed braking comparison',()=>{
 const p=findVehicle('chiron'),s=runVehicleSuite(p);
 const a=s.checkpoints.find(c=>c.speed===400);assert.ok(a.fit);assert.ok(Math.abs(a.simulated/32.6-1)<.03);
 assert.equal(s.brakeChecks.length,3);
 for(const b of s.brakeChecks){assert.ok(b.distance>0&&b.seconds>0&&Math.abs(b.errorPercent)<15);assert.equal(b.points.at(-1).speed,0);}
 assert.ok(s.brakeChecks[0].distance<s.brakeChecks[1].distance&&s.brakeChecks[1].distance<s.brakeChecks[2].distance);
});
