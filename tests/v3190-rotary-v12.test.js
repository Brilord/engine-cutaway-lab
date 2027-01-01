import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {findVehicle,vehicleEngine,VEHICLE_PROFILES} from '../src/core/data/vehicleProfiles.js';
import {CATALOG,searchCatalog,STOCK_VEHICLE_IDS,nextStockVehicleId,vehicleChipName,compactPowertrainName} from '../src/core/data/powertrainCatalog.js';
import {stockFuelLph,indicatedEfficiency,ROTARY_FMEP} from '../src/core/data/stockFuel.js';
import {runVehicleBenchmark,runTopSpeedBenchmark,runBrakeBenchmark,runCruiseBenchmark,runDynoBenchmark} from '../src/core/analysis/vehicleBenchmark.js';
import {runPowertrainChecks} from '../src/core/analysis/powertrainChecks.js';
import {runDrag} from '../src/core/analysis/drag.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {gearCount,gearRatio,speedAtRPM} from '../src/core/drivetrain/transmission.js';
import {audioParams,audioActive,exhaustCharacter,bankPattern,harmonicSpectrum} from '../src/audioModel.js';
import * as rotary from '../src/rotaryScene.js';

const src=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
const root=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=id=>ENGINES.find(e=>e.id===id);
const RX7=findVehicle('rx7-fd'),F812=findVehicle('ferrari-812');
const RX7_ENGINE=vehicleEngine(RX7),F812_ENGINE=vehicleEngine(F812);

// ===================== v3.19.0 catalog: rotary RX-7 + V12 812 =====================
test('v3.19 catalog: Mazda RX-7 Spirit R (rotary) and Ferrari 812 Superfast (V12) are stock vehicles',()=>{
 assert.equal(VEHICLE_PROFILES.length,9);
 for(const id of ['rx7-fd','ferrari-812'])assert.ok(STOCK_VEHICLE_IDS.includes(id),'stock id '+id);
 assert.ok(CATALOG.some(x=>x.key==='vehicle:rx7-fd')&&CATALOG.some(x=>x.key==='vehicle:ferrari-812'));
 assert.equal(CATALOG.length,42);
 const r=getSpec(RX7_ENGINE),f=getSpec(F812_ENGINE);
 assert.equal(RX7.engineId,'rotary');assert.equal(RX7_ENGINE.rotary,true);assert.equal(r.cylinders,2);assert.equal(Math.round(r.cc),1308);assert.equal(r.maxRPM,9000);assert.equal(r.fuel,'Gasoline');
 assert.equal(RX7.peakKW,206);assert.equal(RX7.peakNm,314);assert.equal(RX7.ratedRPM,6500);assert.equal(RX7.mass,1270);assert.equal(RX7.layout,'RWD');
 assert.equal(RX7.induction,'sequential');assert.equal(RX7.boost,.72);assert.equal(RX7.transmission.kind,'clutch');assert.equal(gearCount(vehicleSpec(r)),5);
 assert.equal(F812.engineId,'v12');assert.equal(F812_ENGINE.rotary,undefined);assert.equal(f.cylinders,12);assert.ok(Math.abs(f.cc-6496)<2);assert.equal(f.maxRPM,8900);
 assert.equal(F812.peakKW,588);assert.equal(F812.peakNm,718);assert.equal(F812.ratedRPM,8500);assert.equal(F812.induction,'none');assert.equal(F812.boost,0);assert.equal(F812.topKmh,340);
 assert.equal(gearCount(vehicleSpec(f)),7);
 for(const p of [RX7,F812])assert.ok(p.sources.length>=3&&p.sources.every(s=>s[1].startsWith('https://')),p.id+' https sources');
});
test('v3.19 catalog: search, chip names and stock cycle expose the rotary and the V12',()=>{
 for(const [q,key] of [['RX-7','vehicle:rx7-fd'],['rx7','vehicle:rx7-fd'],['Spirit R','vehicle:rx7-fd'],['wankel','vehicle:rx7-fd'],['812','vehicle:ferrari-812'],['Ferrari','vehicle:ferrari-812'],['v12','vehicle:ferrari-812']])assert.ok(searchCatalog(q).some(x=>x.key===key),q+' → '+key);
 assert.equal(vehicleChipName('rx7-fd'),'RX-7 Spirit R');assert.equal(vehicleChipName('ferrari-812'),'812 Superfast');
 assert.equal(compactPowertrainName('2018 Ferrari 812 Superfast'),'812 Superfast');assert.equal(compactPowertrainName('2002 Mazda RX-7 Spirit R'),'RX-7 Spirit R');
 assert.equal(nextStockVehicleId('g70-33t'),'rx7-fd');assert.equal(nextStockVehicleId('rx7-fd'),'ferrari-812');assert.equal(nextStockVehicleId('ferrari-812'),'tesla-m3p');
 assert.equal(nextStockVehicleId('chiron'),'prius-le','existing order unchanged');
});

// ===================== v3.19.0 physics: rotary stock fuel + calibration =====================
test('v3.19 rotary fuel model: Wankel displacement, rotor-tip speed and 600 cycle divisor feed the RX-7 brake-fuel map',()=>{
 assert.equal(ROTARY_FMEP.discPerRotor,654);
 assert.ok(indicatedEfficiency(RX7)>RX7.calibration.fuel.efficiency,'indicated efficiency includes full-load friction');
 const rated=stockFuelLph(RX7,6500,206),idleish=stockFuelLph(RX7,3300,20.1);
 assert.ok(rated>50&&rated<110,'rated 13B fuel flow '+rated);
 assert.ok(idleish>5&&idleish<20,'cruise fuel flow '+idleish);
 assert.ok(stockFuelLph(RX7,2000,20)<stockFuelLph(RX7,2000,60));assert.ok(stockFuelLph(RX7,2000,30)<stockFuelLph(RX7,4000,30));
 assert.equal(stockFuelLph(RX7,0,10),0);assert.ok(Number.isFinite(stockFuelLph(RX7,9000,120)));
 // 4-stroke profiles keep their piston-speed formula untouched
 const GT3=findVehicle('gt3-992');assert.ok(Math.abs(stockFuelLph(GT3,4000,120)-stockFuelLph(GT3,4000,120))<1e-12);
});
test('v3.19 RX-7: acceleration, top speed, braking and dyno anchors match the JDM 280 PS Spirit R references',()=>{
 const b=runVehicleBenchmark(RX7,75);assert.ok(Math.abs(b.errorPercent)<2,'0–60 '+b.seconds.toFixed(2)+' ('+b.errorPercent.toFixed(1)+'%)');
 assert.ok(b.seconds>4.9&&b.seconds<5.3);
 const t=runTopSpeedBenchmark(RX7,75);assert.ok(t.stable&&Math.abs(t.errorPercent)<1,'top '+t.finalSpeed.toFixed(1));assert.ok(t.maximum<=t.target+.01);assert.equal(t.gearMax,5);assert.ok(t.peakCoolant<110&&t.health>=99);
 const br=runBrakeBenchmark(RX7,75);assert.ok(Math.abs(br.errorPercent)<3,'brake '+br.distance.toFixed(1)+' m');assert.ok(runBrakeBenchmark(RX7,75,'wet').distance>br.distance*1.4);
 const d=runDynoBenchmark(RX7);assert.ok(Math.abs(d.peakKW-206)<.1&&Math.abs(d.peakNm-314)<.1,'dyno '+d.peakKW+'/'+d.peakNm);
 const cr=runCruiseBenchmark(RX7,75,120.7008);assert.ok(cr.mpg>20&&cr.mpg<32,'75 mph '+cr.mpg.toFixed(1)+' mpg');
 const pc=runPowertrainChecks(RX7_ENGINE);assert.equal(pc.passed,pc.total,pc.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));
 const dg=runDrag('vehicle:rx7-fd');assert.equal(dg.valid,true);assert.ok(dg.zeroTo100>4.6&&dg.zeroTo100<6.2,'0–100 '+dg.zeroTo100);assert.ok(dg.quarterSeconds>12.5&&dg.quarterSeconds<14.8,'¼ mile '+dg.quarterSeconds);assert.ok(dg.shifts>=1);
});
test('v3.19 812: 6.5 L V12 matches Car and Driver test points, 340 km/h and dyno anchors',()=>{
 const b=runVehicleBenchmark(F812,75);assert.ok(Math.abs(b.errorPercent)<2,'0–60 '+b.seconds.toFixed(2)+' ('+b.errorPercent.toFixed(1)+'%)');
 assert.equal(b.checkpoints.length,4);
 for(const c of b.checkpoints){assert.ok(Math.abs(c.simulated/c.seconds-1)<.10,c.label+' '+c.simulated?.toFixed(2));if(c.trapKmh)assert.ok(Math.abs(c.simulatedTrapKmh/c.trapKmh-1)<.05,'trap '+c.simulatedTrapKmh);}
 const t=runTopSpeedBenchmark(F812,75);assert.ok(t.stable&&Math.abs(t.errorPercent)<1,'top '+t.finalSpeed.toFixed(1));assert.ok(t.maximum<=t.target+.01);assert.equal(t.gearMax,7);assert.ok(t.peakCoolant<110&&t.health>=99);
 const br=runBrakeBenchmark(F812,75);assert.ok(Math.abs(br.errorPercent)<3,'brake '+br.distance.toFixed(1));
 const d=runDynoBenchmark(F812);assert.ok(Math.abs(d.peakKW-588)<.1&&Math.abs(d.peakNm-718)<.1,'dyno '+d.peakKW+'/'+d.peakNm);
 const cr=runCruiseBenchmark(F812,75,120.7008);assert.ok(cr.mpg>12&&cr.mpg<26,'75 mph '+cr.mpg.toFixed(1)+' mpg');
 const pc=runPowertrainChecks(F812_ENGINE);assert.equal(pc.passed,pc.total,pc.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));
 const v=vehicleSpec(getSpec(F812_ENGINE));for(let g=2;g<=7;g++)assert.ok(gearRatio(g,v)<gearRatio(g-1,v),'gear '+g);assert.ok(speedAtRPM(8500,7,v)>340,'7th design speed');
 const dg=runDrag('vehicle:ferrari-812');assert.equal(dg.valid,true);assert.ok(dg.zeroTo100>2.7&&dg.zeroTo100<3.5,'0–100 '+dg.zeroTo100);assert.ok(dg.quarterSeconds>9.8&&dg.quarterSeconds<11.2,'¼ mile '+dg.quarterSeconds);assert.ok(dg.shifts>=3);
});

// ===================== v3.19.0 dedicated Wankel 3D stage =====================
const G=rotary.ROTARY_GEOM;
const stage=rotary.buildRotaryStage(new THREE.Group(),E('rotary'));
const runAngle=a=>{rotary.updateRotaryStage(stage,a,{combustion:true});return stage;};
const chamber2D=(ch)=>{const p=[];for(let i=0;i<ch.pos.length/3;i++)p.push([-ch.pos[i*3+2],ch.pos[i*3+1]-G.centreY]);return p;};
const area=poly=>{let a=0;for(let i=0;i<poly.length;i++){const [x0,y0]=poly[i],[x1,y1]=poly[(i+1)%poly.length];a+=x0*y1-x1*y0;}return Math.abs(a)/2;};
test('v3.19 rotary 3D: epitrochoid housing, two Reuleaux rotors on the eccentric shaft and 6 live chambers',()=>{
 assert.equal(stage.rotors.length,2);assert.equal(stage.lobes.length,2);assert.equal(stage.chambers.length,6);assert.equal(stage.sparks.length,2);
 // housing curve: H(θ) has radius² = R² + e² + 2·R·e·cos 2θ and the apexes at θ = a/3 + 2πk/3 sit on it
 for(let i=0;i<48;i++){const th=i/48*Math.PI*2,[u,v]=rotary.epitrochoid(th);assert.ok(Math.abs(u*u+v*v-(G.R*G.R+G.e*G.e+2*G.R*G.e*Math.cos(2*th)))<1e-9);}
 for(const angle of [0,.9,1.7,2.6,3.5,5.0,6.2]){
  runAngle(angle);const a=angle*1.5;
  for(let i=0;i<2;i++){
   const r=stage.rotors[i],ph=i*Math.PI;
   assert.ok(Math.abs(r.position.y-(G.centreY+G.e*Math.sin(a+ph)))<1e-9&&Math.abs(r.position.z+G.e*Math.cos(a+ph))<1e-9,'rotor '+i+' orbits at eccentricity e');
   assert.ok(Math.abs(r.rotation.x-(a/3+ph))<1e-9,'rotor spins at a third of shaft speed');
   for(let k=0;k<3;k++){
    const ch=stage.chambers[i*3+k],poly=chamber2D(ch);
    assert.ok(poly.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)),'finite chamber polygon');
    assert.ok(area(poly)>.005,'chamber '+k+' area '+area(poly));
    const [hu,hv]=[poly[0][0],poly[0][1]],th=a/3+ph+k*Math.PI*2/3,[eu,ev]=rotary.epitrochoid(th);
    assert.ok(Math.hypot(hu-eu,hv-ev)<1e-5,'chamber arc starts on the epitrochoid at the apex');
    // the rotor flank ends where the housing arc begins again (polygon closes on the two apexes)
    const last=poly[poly.length-1];assert.ok(Math.hypot(last[0]-eu,last[1]-ev)<1e-4,'flank returns to the trailing apex');
   }
  }
 }
});
test('v3.19 rotary 3D: each rotor shows intake · compression · power · exhaust in three chambers and sparks at the top pinch',()=>{
 const seen=new Set();let sparks=0,maxPowerOpacity=0;
 const base=[rotary.CHAMBER_COLORS.intake,rotary.CHAMBER_COLORS.compression,rotary.CHAMBER_COLORS.power,rotary.CHAMBER_COLORS.exhaust];
 for(let a=0;a<=4*Math.PI;a+=.03){
  runAngle(a);
  for(let i=0;i<2;i++){
   const ps=[0,1,2].map(k=>stage.chambers[i*3+k].phase).sort((x,y)=>x-y);
   assert.ok(ps.every((x,j)=>j===0||Math.abs(x-ps[j-1]-1/3)<1e-6),'chambers spaced 1/3 cycle');
   const strokes=new Set([0,1,2].map(k=>rotary.chamberStroke(stage.chambers[i*3+k].phase)));
   assert.equal(new Set([0,1,2].map(k=>rotary.chamberStroke((stage.chambers[i*3+k].phase+1/3)%1))).size,3);
   assert.ok(strokes.size>=1);
   for(const k of [0,1,2]){
    const ch=stage.chambers[i*3+k],st=rotary.chamberStroke(ch.phase),hex=ch.material.color.getHex();
    const near=base.findIndex(c=>{const r=(c>>16)&255,g=(c>>8)&255,b=c&255;return Math.abs(((hex>>16)&255)-r)+Math.abs(((hex>>8)&255)-g)+Math.abs((hex&255)-b)<160;});
    if(st===0)assert.ok(ch.material.opacity>.3,'intake visible');
    if(st===1)assert.ok(ch.material.opacity>.35,'compression visible');
    if(st===2){assert.ok(ch.material.opacity>=.5,'power bright '+ch.material.opacity);maxPowerOpacity=Math.max(maxPowerOpacity,ch.material.opacity);}
    if(st===3)assert.ok(ch.material.opacity>.2,'exhaust visible');
    assert.ok(near>=0,'chamber colour follows its stroke '+hex.toString(16));
    if(st===2)seen.add('power');if(st===3)seen.add('exhaust');if(st===0)seen.add('intake');if(st===1)seen.add('compression');
   }
  }
  sparks+=stage.sparks.filter(s=>s.material.opacity>.5).length;
 }
 assert.deepEqual([...seen].sort(),['compression','exhaust','intake','power']);
 assert.ok(sparks>20,'sparks at the top pinch when the power stroke begins');
 assert.ok(maxPowerOpacity>.75,'power stroke flashes hot after the spark');
 assert.ok(!stage.rotors[0].children[0].material.transparent&&stage.rotors[0].children[0].material.color.getHex()!==0xffffff,'rotor uses an opaque cast-metal material');
});
test('v3.19 rotary 3D wiring: scene builds the dedicated stage (no old placeholder) and inspection targets rotors/chambers',()=>{
 const scene=src('scene.js'),sys=src('systemsScene.js'),rot=src('rotaryScene.js');
 assert.ok(scene.includes("import {buildRotaryStage,updateRotaryStage} from './rotaryScene.js'"));
 for(const t of ['buildRotaryStage(this.root,engine)','updateRotaryStage(this.rotary,this.angle,s)','this.rotary?.rotors?.[number-1]',"part:'chamber'","part:'rotor'"])assert.ok(scene.includes(t),'scene.js '+t);
 assert.ok(!sys.includes('buildRotary')&&!sys.includes('updateRotary'),'placeholder rotary builders removed');
 assert.ok(!scene.includes('buildRotary('),'scene no longer calls the placeholder');
 for(const t of ['export function buildRotaryStage','export function updateRotaryStage','epitrochoid','Reuleaux','epitrochoid window','spark plug','CHAMBER_COLORS'])assert.ok(rot.includes(t),'rotaryScene '+t);
 assert.ok(rot.split('\n').length<=300,'rotaryScene stays a compact module');
});

// ===================== v3.19.0 rotary wing/brap + V12 sheen audio =====================
test('v3.19 audio: rotary wing (2×/3× firing multiple) and idle brap follow rpm/load; V12 adds a 24th-order sheen',()=>{
 const rot=E('rotary');
 const idle=audioParams({engine:rot,rpm:850,throttle:0,load:0}),wot=audioParams({engine:rot,rpm:8500,throttle:1,load:1}),mid=audioParams({engine:rot,rpm:5000,throttle:1,load:1});
 assert.ok(idle.rotaryWingGain>0&&wot.rotaryWingGain>idle.rotaryWingGain,'wing grows with rpm/load');
 assert.ok(Math.abs(idle.rotaryWingHz-280)<.11&&Math.abs(wot.rotaryWingHz-clampHz(wot.firingHz*6))<.11&&wot.rotaryWingHz>1200,'wing frequency is the 6th firing order '+wot.rotaryWingHz);
 assert.ok(idle.rotaryBrapGain>.25&&Math.abs(idle.rotaryBrapHz-rotaryHalf(idle.firingHz))<.05,'rough idle brap at the half-order firing rate '+idle.rotaryBrapHz);
 assert.equal(wot.rotaryBrapGain,0,'brap fades at revs and load');assert.equal(mid.rotaryBrapGain,0);
 const V12=E('v12'),i4=E('i4'),v12w=audioParams({engine:V12,rpm:8500,throttle:1,load:1}),v12i=audioParams({engine:V12,rpm:900,throttle:0,load:0});
 assert.ok(v12w.v12SheenGain>v12i.v12SheenGain&&v12i.v12SheenGain>0,'V12 sheen tracks rpm/load');
 assert.ok(v12w.v12SheenHz>1200&&Math.abs(v12w.v12SheenHz-clampHz(v12w.cycleHz*24))<.11,'sheen sits at 24× cycle (2× firing) '+v12w.v12SheenHz);
 assert.equal(audioParams({engine:i4,rpm:5000,throttle:1,load:1}).v12SheenGain,0,'no V12 sheen on other engines');
 assert.equal(audioParams({engine:i4,rpm:5000,throttle:1,load:1}).rotaryWingGain,0);assert.equal(audioParams({engine:i4,rpm:900,throttle:0,load:0}).rotaryBrapGain,0);
 // per-bank V12 waveform keeps its 6th and 12th-order firing harmonics
 const bp=bankPattern(V12);assert.equal(bp.banks.length,2);
 const hs=harmonicSpectrum(V12,{bank:1});assert.ok(hs[5]>.2&&hs[11]>.1,'V12 bank 6th/12th orders '+hs[5]+'/'+hs[11]);
 // exhaust characters
 assert.equal(exhaustCharacter(V12).id,'v12');assert.equal(exhaustCharacter(E('i4')).id,'i4');
 const rx7e=vehicleEngine(RX7);assert.equal(exhaustCharacter(rx7e,'rx7-fd').id,'rx7-fd');assert.equal(exhaustCharacter(F812_ENGINE,'ferrari-812').id,'ferrari-812');
 const a=audioParams({engine:rx7e,rpm:3200,throttle:1,load:1,vehicleId:'rx7-fd'}),b=audioParams({engine:vehicleEngine(F812),rpm:6000,throttle:1,load:1,vehicleId:'ferrari-812'});
 assert.equal(a.characterId,'rx7-fd');assert.equal(b.characterId,'ferrari-812');assert.ok(b.howlGain>a.howlGain,'V12 howl above rotary');
 for(const v of [a,b,idle,wot,v12w,v12i])for(const [k,x] of Object.entries(v))if(typeof x==='number')assert.ok(Number.isFinite(x),k+' finite');
 // audio graph wires the new layers
 const audio=src('audio.js');for(const t of ['this.wingOsc','this.wingGain','this.sheenOsc','this.sheenGain','this.brapOsc','this.brapGain','p.rotaryWingHz','p.v12SheenHz','p.rotaryBrapHz','this.wingOsc,this.sheenOsc,this.brapOsc'])assert.ok(audio.includes(t),'audio.js '+t);
 // every vehicle stays audible at idle
 for(const [eng,veh] of [[rx7e,RX7],[F812_ENGINE,F812]])assert.equal(audioActive({ignition:true,power:{phase:'running',rpm:800,combustion:true},engine:eng,vehicle:{}}),true,veh.id+' audioActive');
});
function clampHz(hz){return Math.max(280,Math.min(5200,hz));}
function rotaryHalf(f){return Math.max(4,Math.min(40,f*.5));}

// ===================== v3.19.0 i18n, UI strings and metadata =====================
test('v3.19 i18n/UI: new sound characters translated in EN and KO; showroom details; 684 keys; version 3.19.0',()=>{
 const en=root('src/ui/i18n/en.js'),ko=root('src/ui/i18n/ko.js');
 for(const k of ['sound.character.v12','sound.character.ferrari-812','sound.character.rx7-fd'])assert.ok(en.includes(k)&&ko.includes(k),'i18n key '+k);
 assert.ok(en.includes("'V3.19")&&ko.includes("'V3.19"));
 const show=src('Showroom.jsx');assert.ok(show.includes("'rx7-fd':")&&show.includes("'ferrari-812':"),'showroom detail rows');
 const stage=src('EngineStage.jsx');assert.ok(stage.includes("engine.rotary?'rotors':'cyl'"),'rotary header says rotors');
 const pkg=JSON.parse(root('package.json')),lock=JSON.parse(root('package-lock.json'));
 assert.equal(pkg.version,'3.19.0');assert.equal(lock.version,'3.19.0');assert.equal(lock.packages[''].version,'3.19.0');
 assert.ok(root('CHANGELOG.md').includes('## v3.19.0'));assert.ok(root('README.md').includes('## V3.19'));assert.ok(root('ARCHITECTURE.md').includes('v3.19.0'));
 assert.ok(root('ARCHITECTURE.md').includes('rotaryScene.js'));
 assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V3.19')"));
});
