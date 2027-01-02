import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {firingFrequency,cycleFrequency,eventsPerRevolution,firingSchedule,bankPattern,toneProfile,exhaustSamples,exhaustHarmonics,harmonicSpectrum,audioParams,blowOffEvent,masterGain,MAX_HARMONICS,cycleDegrees,EXHAUST_PRESETS,EXHAUST_TUNING_DEFAULTS,exhaustTuning} from '../src/audioModel.js';
const E=id=>ENGINES.find(e=>e.id===id);
const finiteTree=o=>Object.values(o).every(v=>typeof v==='number'?Number.isFinite(v):v===null||typeof v!=='object'||finiteTree(v));
test('firing frequency follows stroke architecture: 4-stroke n/120, 2-stroke n/60, rotary per eccentric rev',()=>{
 assert.ok(Math.abs(firingFrequency(3000,E('i4'))-100)<1e-9); // 3000*4/120
 assert.ok(Math.abs(firingFrequency(3000,E('i6'))-150)<1e-9);
 assert.ok(Math.abs(firingFrequency(3000,E('v12'))-300)<1e-9);
 assert.ok(Math.abs(firingFrequency(3000,E('i3'))-75)<1e-9);
 assert.ok(Math.abs(firingFrequency(3000,E('two250'))-50)<1e-9); // 3000*1/60
 assert.ok(Math.abs(firingFrequency(3000,E('rotary'))-100)<1e-9); // 2 rotors per rev
 assert.equal(eventsPerRevolution(E('i4')),2);assert.equal(eventsPerRevolution(E('two250')),1);assert.equal(eventsPerRevolution(E('rotary')),2);
 assert.equal(cycleDegrees(E('i4')),720);assert.equal(cycleDegrees(E('two250')),360);assert.equal(cycleDegrees(E('rotary')),360);
 assert.ok(Math.abs(cycleFrequency(3000,E('i4'))-25)<1e-9); // 3000/120
 assert.ok(Math.abs(cycleFrequency(3000,E('two250'))-50)<1e-9);
 assert.ok(Math.abs(cycleFrequency(3000,E('rotary'))-50)<1e-9);
 assert.equal(firingFrequency(NaN,E('i4')),0);assert.equal(firingFrequency(-500,E('i4')),0);
});
test('firing order produces distinct per-bank pulse intervals: crossplane burble vs flat-plane even pulses',()=>{
 const c=bankPattern(E('v8c')),f=bankPattern(E('v8f')),b4=bankPattern(E('boxer4')),i4=bankPattern(E('i4')),i6=bankPattern(E('i6'));
 assert.equal(c.banks.length,2);assert.ok(c.banks.every(b=>b.irregular));
 assert.deepEqual([...c.banks[0].intervals].sort((a,b)=>a-b),[90,180,180,270]);
 assert.ok(f.banks.every(b=>!b.irregular&&b.intervals.every(x=>x===180)));assert.equal(f.alternates,true);
 assert.equal(c.alternates,false);
 assert.deepEqual([...b4.banks[0].intervals].sort((a,b)=>a-b),[180,540]);
 assert.equal(i4.banks.length,1);assert.ok(i4.banks[0].intervals.every(x=>x===180));
 assert.ok(i6.banks[0].intervals.every(x=>x===120));
 // Schedule is in firing order with 720° spacing.
 const s=firingSchedule(E('v8c'));assert.equal(s.length,8);assert.equal(s[0].cylinder,1);assert.equal(s[1].cylinder,8);assert.ok(s.every(x=>x.bank===1||x.bank===-1));
});
test('bank harmonic spectra separate engine architectures (crossplane vs flat-plane, odd cylinder rumble, six/three harmonics)',()=>{
 const v8c=harmonicSpectrum(E('v8c'),{bank:1}),v8f=harmonicSpectrum(E('v8f'),{bank:1});
 // Flat-plane banks fire evenly every 180° → only harmonics 2, 4, 6… survive in the cycle domain.
 assert.ok(v8f[0]+v8f[1]+v8f[2]<.02,'flat-plane even bank has no low-order content');
 assert.ok(v8f[3]>.2,'flat-plane 4th harmonic dominates');
 // Crossplane bank fires unevenly → energy spread across several low harmonics.
 assert.ok(v8c[0]>.05&&v8c[2]>.1&&v8c[4]>.05&&v8c[7]>.08);
 const dist=(a,b)=>a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0);
 assert.ok(dist(v8c,v8f)>.5,'crossplane and flat-plane spectra must differ');
 const i4=harmonicSpectrum(E('i4')),i3=harmonicSpectrum(E('i3')),i6=harmonicSpectrum(E('i6')),b4=harmonicSpectrum(E('boxer4'),{bank:1});
 assert.ok(i4[0]+i4[1]+i4[2]<.02&&i4[3]>.3,'I4 has 4th-order firing tone');
 assert.ok(i3[0]>.2&&i3[2]>.15,'I3 keeps half-order rumble and 3rd-order firing');
 assert.ok(i6[5]>.4,'I6 is dominated by its 6th order');
 assert.ok(b4[0]>.2,'boxer bank keeps half-order burble');
 assert.ok(dist(i4,b4)>.2);
});
test('periodic-wave harmonics are finite, DC-free and the waveform is normalised for every preset',()=>{
 for(const e of ENGINES){
  const s=exhaustSamples(e,{samples:256});let peak=0;for(const v of s){assert.ok(Number.isFinite(v));peak=Math.max(peak,Math.abs(v));}
  assert.ok(peak>.99&&peak<1.0001,e.id);
  const bp=bankPattern(e);
  for(const bank of [null,...bp.banks.slice(0,2).map(b=>b.bank)]){
   const h=exhaustHarmonics(e,{bank,harmonics:MAX_HARMONICS});
   assert.equal(h.real.length,MAX_HARMONICS+1);assert.equal(h.real[0],0);assert.equal(h.imag[0],0);
   assert.ok(finiteTree({r:[...h.real],i:[...h.imag]}),e.id);
   assert.ok([...h.real,...h.imag].some(x=>Math.abs(x)>1e-4),e.id+' has content');
  }
  assert.ok(finiteTree(toneProfile(e)),e.id);
 }
});
test('audio parameters respond to rpm, load, fuel cut, knock, diesel, two-stroke, rotary and turbo state',()=>{
 const i4=E('i4');
 const low=audioParams({engine:i4,rpm:800,throttle:0}),high=audioParams({engine:i4,rpm:6000,throttle:1});
 assert.ok(high.firingHz>low.firingHz&&high.exhaustGain>low.exhaustGain&&high.cutoffHz>low.cutoffHz);
 assert.ok(Math.abs(low.firingHz-800*4/120)<1e-3);
 const cut=audioParams({engine:i4,rpm:6800,throttle:1,fuelCut:true,combustion:true});
 assert.ok(cut.exhaustGain<.1&&cut.popRateHz>0&&cut.popGain>0&&cut.running===false);
 assert.equal(audioParams({engine:i4,rpm:6800,throttle:1,fuelCut:false}).popRateHz,0);
 const quiet=audioParams({engine:i4,rpm:4000,throttle:1,knock:.2}),ping=audioParams({engine:i4,rpm:4000,throttle:1,knock:.9});
 assert.equal(quiet.knockGain,0);assert.ok(ping.knockGain>0&&ping.knockHz>=2200&&ping.knockHz<=6400);
 const diesel=audioParams({engine:E('diesel6'),rpm:1500,throttle:.6}),gas=audioParams({engine:E('i6'),rpm:1500,throttle:.6});
 assert.ok(diesel.dieselClatterGain>0&&diesel.dieselClatterHz>gas.dieselClatterHz-20);assert.equal(gas.dieselClatterGain,0);
 const ts=audioParams({engine:E('two250'),rpm:6000,throttle:1});
 assert.ok(ts.twoStrokeGain>0&&Math.abs(ts.twoStrokeHz-(600+ts.firingHz*4))<.11&&ts.twoStrokeHz>=600&&ts.rotaryGain===0,'v3.19.0 two-stroke ring sits in the audible band: '+ts.twoStrokeHz);
 const rot=audioParams({engine:E('rotary'),rpm:5000,throttle:1});
 assert.ok(rot.rotaryGain>0&&Math.abs(rot.rotaryHz-(180+rot.firingHz*6))<.11&&rot.rotaryHz>=200&&rot.twoStrokeGain===0,'v3.19.0 rotary buzz sits in the audible band: '+rot.rotaryHz);
 const noBoost=audioParams({engine:i4,rpm:4000,throttle:1,boost:0,turboShaftRPM:0}),boosted=audioParams({engine:i4,rpm:4000,throttle:1,boost:1.4,turboShaftRPM:140000});
 assert.ok(boosted.turboWhistleGain>noBoost.turboWhistleGain&&boosted.turboWhistleHz>noBoost.turboWhistleHz);
 assert.ok(Math.abs(noBoost.turboWhistleGain)<1e-9);
 const base=audioParams({engine:i4,rpm:2000,throttle:.5,fuelCut:true,combustion:true}),faster=audioParams({engine:i4,rpm:6000,throttle:.5,fuelCut:true,combustion:true});
 assert.ok(faster.popRateHz>base.popRateHz,'higher rpm overrun pops faster');
});
test('hybrid/EV motor whine follows motor speed and power, and dies with the motor',()=>{
 const h=E('hybrid');
 const ev=audioParams({engine:h,rpm:0,throttle:.5,combustion:false,motorKW:45,motorRPM:9000});
 assert.equal(ev.exhaustGain,0);assert.ok(ev.motorWhineGain>0);
 assert.ok(Math.abs(ev.motorWhineHz-9000/60*6)<1e-6);
 const slow=audioParams({engine:h,rpm:0,throttle:.2,combustion:false,motorKW:10,motorRPM:2000});
 assert.ok(ev.motorWhineHz>slow.motorWhineHz&&ev.motorWhineGain>=slow.motorWhineGain);assert.ok(ev.motorWhineGain<=.12,'v3.19.0 EV whine stays subtle: '+ev.motorWhineGain);
 const standby=audioParams({engine:h,rpm:0,throttle:0,combustion:false,motorKW:0,motorRPM:0,regenKW:0});
 // v3.19.0: a hybrid at rest in EV / auto-stop standby is never silent — a 92 Hz inverter ready hum plays.
 // v3.19.0: the inverter hum is dialled down ~16 dB (0.028 standby) but stays softly audible (>0).
 assert.ok(standby.motorWhineGain>=.002&&standby.motorWhineGain<=.02,`EV standby hum softly audible (v4.2.0 near-silent): ${standby.motorWhineGain}`);assert.equal(standby.motorWhineHz,92);
 assert.ok(standby.evHumGain>0&&standby.exhaustGain===0);
 const regen=audioParams({engine:h,rpm:0,throttle:0,combustion:false,motorKW:0,motorRPM:7000,regenKW:30});
 assert.ok(regen.motorWhineGain>standby.motorWhineGain);
 // Non-hybrids have no EV standby hum at all.
 assert.equal(audioParams({engine:E('i4'),rpm:0,throttle:0,combustion:false}).motorWhineGain,0);
});
test('blow-off and wastegate flutter trigger only when closing the throttle under boost',()=>{
 const closed=blowOffEvent({boost:1.2,throttle:1,fuelCut:false},{throttle:0,boost:1.1,fuelCut:false});
 assert.equal(closed.trigger,true);assert.ok(closed.intensity>0&&closed.duration>0);
 assert.equal(blowOffEvent({boost:.1,throttle:1,fuelCut:false},{throttle:0,boost:.1,fuelCut:false}).trigger,false);
 assert.equal(blowOffEvent({boost:1.2,throttle:1,fuelCut:false},{throttle:.9,boost:1.2,fuelCut:false}).trigger,false);
 const limiter=blowOffEvent({boost:1.5,throttle:1,fuelCut:false},{throttle:1,boost:1.5,fuelCut:true});
 assert.equal(limiter.trigger,true);
 assert.equal(blowOffEvent({},{}).trigger,false);
});
test('sanitised telemetry stays finite and bounded; master gain never exceeds the safe ceiling',()=>{
 const bad=audioParams({engine:E('i4'),rpm:NaN,throttle:NaN,load:undefined,manifoldBar:NaN,knock:NaN,boost:Infinity,turboShaftRPM:NaN,motorKW:NaN,motorRPM:-5,regenKW:NaN});
 assert.ok(finiteTree(bad));
 assert.ok(bad.rpm===0&&bad.exhaustGain===0&&bad.motorWhineGain===0);
 const wild=audioParams({engine:E('w16'),rpm:999999,throttle:99,knock:9,boost:50,turboShaftRPM:9999999,motorKW:9999,motorRPM:99999});
 assert.ok(finiteTree(wild));
 assert.ok(wild.rpm<=20000&&wild.load<=1&&wild.knockGain<=.24&&wild.turboWhistleGain<=.11&&wild.motorWhineGain<=.02&&wild.cutoffHz<=9000);
 for(const v of [0,.25,.55,1,2,-1,NaN]){const g=masterGain(v);assert.ok(Number.isFinite(g)&&g>=0&&g<=.5);}
 assert.ok(masterGain(1)>masterGain(.55)&&masterGain(.55)>masterGain(0));
 assert.ok(masterGain(1,.4)<masterGain(1,1));
});

test('v3.5 exhaust presets are ordered Stock < Sport < Track for loudness, brightness and pop maps',()=>{
 assert.deepEqual(Object.keys(EXHAUST_PRESETS),['stock','sport','track']);
 const stock=exhaustTuning({preset:'stock'}),sport=exhaustTuning({preset:'sport'}),track=exhaustTuning({preset:'track'});
 assert.ok(stock.exhaustScale<sport.exhaustScale&&sport.exhaustScale<track.exhaustScale);
 assert.ok(stock.cutoffScale<sport.cutoffScale&&sport.cutoffScale<track.cutoffScale);
 assert.ok(stock.drive<sport.drive&&sport.drive<track.drive);
 assert.ok(stock.popScale<sport.popScale&&sport.popScale<track.popScale);
 assert.ok(stock.popRateScale<sport.popRateScale&&sport.popRateScale<track.popRateScale);
 assert.equal(EXHAUST_TUNING_DEFAULTS.preset,'stock');
 const def=exhaustTuning({});
 assert.equal(def.exhaustScale,1);assert.equal(def.mechScale,1);assert.equal(def.cutoffScale,1);assert.ok(Math.abs(def.drive-1)<1e-9);
});

test('v3.5 pop & bang intensity scales pop gain and rate from silent to maximum',()=>{
 const off=audioParams({engine:E('v8c'),rpm:6000,throttle:1,fuelCut:true,exhaustPreset:'track',popIntensity:0});
 assert.equal(off.popGain,0);assert.equal(off.popRateHz,0);
 const half=audioParams({engine:E('v8c'),rpm:6000,throttle:1,fuelCut:true,exhaustPreset:'sport',popIntensity:.5});
 const full=audioParams({engine:E('v8c'),rpm:6000,throttle:1,fuelCut:true,exhaustPreset:'sport',popIntensity:1});
 assert.ok(half.popGain>0&&full.popGain>half.popGain);
 assert.ok(half.popRateHz>0&&full.popRateHz>half.popRateHz);
 assert.ok(full.popGain<=.8&&full.popRateHz<=9.5);
});

test('v3.5 exhaust/mechanical balance trades exhaust layers against induction and motor layers',()=>{
 const exhaustHeavy=audioParams({engine:E('hybrid_diesel'),rpm:3500,throttle:1,boost:1.2,turboShaftRPM:90000,motorKW:30,motorRPM:6000,exhaustPreset:'sport',balance:1});
 const mechHeavy=audioParams({engine:E('hybrid_diesel'),rpm:3500,throttle:1,boost:1.2,turboShaftRPM:90000,motorKW:30,motorRPM:6000,exhaustPreset:'sport',balance:0});
 assert.ok(exhaustHeavy.exhaustGain>mechHeavy.exhaustGain);
 assert.ok(exhaustHeavy.noiseGain<mechHeavy.noiseGain);
 assert.ok(exhaustHeavy.turboWhistleGain<mechHeavy.turboWhistleGain);
 assert.ok(exhaustHeavy.motorWhineGain<mechHeavy.motorWhineGain);
 assert.ok(exhaustHeavy.cutoffHz>mechHeavy.cutoffHz);
 assert.ok(exhaustHeavy.dieselClatterGain<mechHeavy.dieselClatterGain);
});

test('v3.5 exhaust tuning sanitises unknown presets and non-finite input for every engine',()=>{
 const bad=exhaustTuning({preset:'nuclear',popIntensity:NaN,balance:99});
 assert.equal(bad.preset,'stock');assert.equal(bad.popIntensity,EXHAUST_TUNING_DEFAULTS.popIntensity);assert.equal(bad.balance,1);
 assert.ok(finiteTree(bad));
 for(const preset of ['stock','sport','track'])for(const engine of ENGINES){
  const p=audioParams({engine,rpm:5000,throttle:1,fuelCut:true,manifoldBar:1.4,boost:1,knock:.7,turboShaftRPM:90000,motorKW:30,motorRPM:5000,exhaustPreset:preset,popIntensity:1,balance:.8});
  assert.ok(finiteTree(p),preset+' '+engine.id);
  assert.ok(p.exhaustGain<=1.6&&p.popGain<=.8&&p.cutoffHz<=11000&&p.turboWhistleGain<=.18&&p.motorWhineGain<=.14&&p.rumbleGain<=.55);
 }
});
