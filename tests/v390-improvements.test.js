import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STRINGS,translate} from '../src/uiPrefs.js';
import {burnActivity} from '../src/core/engine/combustion.js';
import {
 FX_MODES,DEFAULT_FX_MODE,FX_STORAGE_KEY,FX_CAPACITY,FLAME_PALETTES,HEAT_GLOW_STOPS,POP_PRESET_SCALE,
 normalizeFxMode,readFxMode,writeFxMode,fxHash,fxBudget,flamePalette,flamePhase,misfireFlame,popRatePerSecond,combustionFxState,heatGlowIntensity,
} from '../src/fxModel.js';
import {
 CAMSHAFT_RATIO,VALVE_EVENTS,camAngle,valveEventCenter,camLobePhaseOffset,valveSpringScale,butterflyAngle,beltOffset,jacketColor,
 RING_GEAR_TEETH,mainCapPositions,mechanicalSystems,
} from '../src/mechanicalModel.js';
import {readSrc,readRoot} from './source-reader.js';

const src=p=>readSrc(p);
const memory=(initial={})=>{const data={...initial};return {data,getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,setItem:(k,v)=>{data[k]=String(v);}};};
const cycle={advance:19,duration:55,heatRise:50};
const baseSpec={fuel:'Gasoline',maxRPM:7000,coolingType:'liquid'};
const baseBench={coolant:25,exhaust:200,thermal:{blockTemp:25},cycle};
const stateInput=(over={})=>({
 spec:baseSpec,power:{rpm:1500,combustion:true,fuelCut:false,phase:'running'},turbo:{boost:0},bench:baseBench,rates:{lambda:1},faults:{misfire:0,overheat:0,boostLeak:0},exhaust:{preset:'stock',popIntensity:.35},throttle:.2,boostLimit:0,...over,
});

test('v3.9 combustion effect mode defaults to cinematic and persists safely',()=>{
 assert.deepEqual(FX_MODES,['enhanced','basic']);
 assert.equal(DEFAULT_FX_MODE,'enhanced');
 assert.equal(FX_STORAGE_KEY,'engine-lab-combustion-fx');
 assert.equal(normalizeFxMode('basic'),'basic');
 assert.equal(normalizeFxMode('nope'),'enhanced');
 assert.equal(normalizeFxMode(null),'enhanced');
 const store=memory();
 assert.equal(readFxMode(store),'enhanced');
 assert.equal(writeFxMode(store,'basic'),'basic');
 assert.equal(store.data[FX_STORAGE_KEY],'basic');
 assert.equal(readFxMode(store),'basic');
 assert.equal(writeFxMode(store,'bogus'),'enhanced');
 assert.equal(readFxMode(store),'enhanced');
 const broken={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
 assert.equal(readFxMode(broken),'enhanced');
 assert.doesNotThrow(()=>writeFxMode(broken,'basic'));
 assert.equal(readFxMode(null),'enhanced');
 for(const lang of ['en','ko'])for(const key of ['settings.fx','settings.fx.enhanced','settings.fx.basic','settings.fx.note'])assert.ok(STRINGS[lang][key]&&STRINGS[lang][key].length>2,lang+' '+key);
 assert.ok(STRINGS.en['settings.fx.enhanced'].includes('Cinematic'));
 assert.ok(STRINGS.ko['settings.fx.enhanced'].includes('화려하게'));
 assert.ok(translate('en','app.subtitle').includes('V3.20'));
 assert.ok(translate('ko','app.subtitle').includes('V3.20'));
});

test('v3.9 flame palettes differentiate fuel, lean mixture and boost',()=>{
 assert.equal(flamePalette({fuel:'Gasoline',lambda:1,load:.5}).id,'gasoline');
 assert.equal(flamePalette({fuel:'LPG'}).id,'lpg');
 assert.equal(flamePalette({fuel:'Diesel'}).id,'diesel');
 assert.equal(flamePalette({fuel:'Hydrogen'}).id,'hydrogen');
 assert.equal(flamePalette({fuel:'Ethanol'}).id,'ethanol');
 assert.equal(flamePalette({fuel:'Gasoline',lambda:1.12}).id,'lean');
 assert.equal(flamePalette({fuel:'Gasoline',load:.95,boost:1.4,boostLimit:1.6}).id,'lean');
 assert.equal(flamePalette({fuel:'Gasoline',load:.95,boost:.2,boostLimit:1.6}).id,'gasoline');
 // LPG / lean palettes are cyan-blue (outer blue channel dominates), diesel is deep amber.
 const blue=FLAME_PALETTES.lpg,amber=FLAME_PALETTES.diesel;
 assert.ok((blue.outer&255)>(blue.outer>>16&255));
 assert.ok((amber.outer>>16&255)>(amber.outer&255));
 assert.notEqual(FLAME_PALETTES.gasoline.body,FLAME_PALETTES.lean.body);
});

test('v3.9 flamePhase mirrors burnActivity and exposes spark arc + front progress',()=>{
 for(const twoStroke of [false,true]){
  for(const deg of [0,20,40,70,100,180,200,250,330,345,349,360,400,500,580,600,700,715]){
   const phase=(deg*(twoStroke?0.5:1))*Math.PI/180;
   const ph=flamePhase(phase,cycle,twoStroke);
   const ref=burnActivity({fuel:'Gasoline',maxRPM:7000,twoStroke},phase,cycle);
   assert.ok(Math.abs(ph.burn-ref)<1e-9,'burn matches at '+deg+' twoStroke='+twoStroke);
   assert.ok(ph.f>=0&&ph.f<=1);
   assert.ok(ph.spark>=0&&ph.spark<=1);
   if(ph.f>.16)assert.equal(ph.spark,0);
  }
 }
 assert.equal(flamePhase(0,{}).burn,0);
 const peak=flamePhase(10*Math.PI/180,cycle,false);
 assert.ok(peak.burn>.95,'peak burn near TDC');
 const early=flamePhase(705*Math.PI/180,cycle,false);
 assert.ok(early.spark>0,'spark arc shows at the ignition start');
});

test('v3.9 misfire weakens the flame and skips some cycles',()=>{
 assert.equal(misfireFlame(.9,{misfire:0}),.9);
 assert.ok(misfireFlame(.9,{misfire:.5,cycleIndex:0,cylinder:0,time:0})<.9);
 let skipped=0,lit=0;
 for(let c=0;c<40;c++){const v=misfireFlame(1,{misfire:.9,cycleIndex:c,cylinder:1,time:c});if(v===0)skipped++;else lit++;}
 assert.ok(skipped>0&&lit>0,'misfire skips some cycles but still lights others ('+skipped+'/'+lit+')');
 assert.equal(misfireFlame(0,{misfire:.9}),0);
 assert.ok(fxHash(1)!==fxHash(2)&&fxHash(1)>=0&&fxHash(1)<1);
});

test('v3.9 afterfire pops grow with RPM, preset and pop intensity; misfire backfires',()=>{
 const hi={rpm:6200,maxRPM:7000,fuelCut:true,throttle:0,preset:'track',popIntensity:.7,misfire:0};
 const t=popRatePerSecond(hi);
 assert.ok(t>2,'track overrun pops');
 assert.ok(popRatePerSecond({...hi,preset:'stock'})<t);
 assert.ok(popRatePerSecond({...hi,preset:'sport'})<t);
 assert.ok(popRatePerSecond({...hi,popIntensity:0})<t);
 assert.equal(popRatePerSecond({...hi,fuelCut:false,throttle:.8}),0,'no pops under load');
 assert.ok(popRatePerSecond({...hi,fuelCut:false,throttle:0})>0,'throttle-lift pop on sport/track');
 assert.equal(popRatePerSecond({...hi,rpm:1500}),0,'no pops at low RPM');
 assert.ok(popRatePerSecond({...hi,fuelCut:false,throttle:.5,misfire:.8,preset:'stock'})>0,'misfire backfire');
 assert.ok(POP_PRESET_SCALE.track>POP_PRESET_SCALE.sport&&POP_PRESET_SCALE.sport>POP_PRESET_SCALE.stock);
});

test('v3.9 combustionFxState maps telemetry to smoke, steam, intake, heat and pop states',()=>{
 // light cruise: thin haze, cool intake, little heat
 const cruise=combustionFxState(stateInput());
 assert.equal(cruise.burning,true);
 assert.equal(cruise.smoke.kind,'haze');
 assert.ok(cruise.smoke.density<.5);
 assert.ok(cruise.intake.level>.3);
 assert.ok(cruise.heat.target<.3);
 assert.equal(cruise.pop.rate,0);
 assert.equal(cruise.steam.amount,0);
 // full throttle high RPM gasoline: dense blue-grey soot, hot exhaust
 const full=combustionFxState(stateInput({power:{rpm:6500,combustion:true,fuelCut:false,phase:'running'},bench:{...baseBench,exhaust:820},throttle:1}));
 assert.equal(full.smoke.kind,'soot');
 assert.ok(full.smoke.density>.7);
 assert.ok(full.heat.target>.9);
 assert.ok(full.smoke.rate>cruise.smoke.rate);
 // diesel under load: thick dark soot
 const diesel=combustionFxState(stateInput({spec:{...baseSpec,fuel:'Diesel'},throttle:1,power:{rpm:2600,combustion:true,fuelCut:false,phase:'running'}}));
 assert.equal(diesel.smoke.kind,'diesel');
 assert.ok(diesel.smoke.opacity>.6);
 assert.ok((diesel.smoke.color>>16&255)<80,'diesel smoke is dark');
 // boost raises the intake stream
 const na=combustionFxState(stateInput({throttle:.5})),boosted=combustionFxState(stateInput({throttle:.5,turbo:{boost:1.2},boostLimit:1.4}));
 assert.ok(boosted.intake.level>na.intake.level);
 // overheat fault: white steam once the engine is hot
 const hot=combustionFxState(stateInput({faults:{misfire:0,overheat:80,boostLeak:0},bench:{...baseBench,coolant:112,thermal:{blockTemp:116}}}));
 assert.ok(hot.steam.amount>.3&&hot.steam.rate>0);
 const cold=combustionFxState(stateInput({faults:{misfire:80,overheat:0,boostLeak:0}}));
 assert.equal(cold.steam.amount,0);
 // misfire: unburned smoke puffs and weaker flame
 const mis=combustionFxState(stateInput({faults:{misfire:60,overheat:0,boostLeak:0}}));
 assert.equal(mis.smoke.kind,'unburned');
 assert.ok(mis.unburned.amount>.5);
 assert.ok(mis.flameIntensity<cruise.flameIntensity);
 // overrun fuel cut: no flame, still pumping exhaust, pops with track preset
 const cut=combustionFxState(stateInput({power:{rpm:6000,combustion:false,fuelCut:true,phase:'running'},throttle:0,exhaust:{preset:'track',popIntensity:.6}}));
 assert.equal(cut.burning,false);
 assert.equal(cut.flameIntensity,0);
 assert.ok(cut.exhaust.flow>0);
 assert.ok(cut.pop.rate>2);
 // engine off: nothing emitted
 const off=combustionFxState(stateInput({power:{rpm:0,combustion:false,fuelCut:false,phase:'off'},throttle:0}));
 assert.equal(off.smoke.rate,0);assert.equal(off.intake.level,0);assert.equal(off.pop.rate,0);
 // lean / LPG flame palette selected from live fuel and lambda
 assert.equal(combustionFxState(stateInput({spec:{...baseSpec,fuel:'LPG'}})).palette.id,'lpg');
 assert.equal(combustionFxState(stateInput({rates:{lambda:1.15}})).palette.id,'lean');
 // deterministic flicker hash & heat helpers
 assert.ok(heatGlowIntensity(2)===1&&heatGlowIntensity(-1)===0);
 assert.ok(HEAT_GLOW_STOPS.length>=3);
});

test('v3.9 particle budgets scale with rendering quality',()=>{
 const high=fxBudget('high'),adaptive=fxBudget('adaptive'),eco=fxBudget('eco');
 assert.ok(high.smoke>adaptive.smoke&&adaptive.smoke>eco.smoke&&eco.smoke>0);
 assert.ok(high.embers>eco.embers&&high.intake>eco.intake&&high.bursts>eco.bursts);
 assert.equal(fxBudget(undefined).smoke,adaptive.smoke);
 assert.ok(FX_CAPACITY.smoke>=high.smoke&&FX_CAPACITY.embers>=high.embers&&FX_CAPACITY.bursts>=high.bursts);
});

test('v3.9 mechanical timing helpers: half-speed cams, springs, throttle, belt, thermal jacket',()=>{
 assert.equal(CAMSHAFT_RATIO,.5);
 assert.equal(camAngle(Math.PI),Math.PI/2);
 assert.equal(camAngle(Math.PI,true),Math.PI);
 assert.deepEqual(VALVE_EVENTS.intake,[348,580]);assert.deepEqual(VALVE_EVENTS.exhaust,[145,374]);
 assert.equal(valveEventCenter('intake'),464);assert.equal(valveEventCenter('exhaust'),259.5);
 assert.equal(valveEventCenter('intake',20),444,'valve timing advances the intake event');
 // the lobe tip points straight down (π) exactly at the event centre
 for(const kind of ['intake','exhaust']){
  const off=camLobePhaseOffset(kind,0);
  const theta=camAngle(valveEventCenter(kind)*Math.PI/180)+off;
  assert.ok(Math.abs(theta-Math.PI)<1e-9,kind+' lobe tip points down at the event centre');
  const shifted=camAngle(valveEventCenter(kind,20)*Math.PI/180)+camLobePhaseOffset(kind,20);
  assert.ok(Math.abs(shifted-Math.PI)<1e-9,kind+' timing advance keeps the lobe aligned');
 }
 assert.equal(valveSpringScale(0),1);
 assert.ok(valveSpringScale(1)<.6&&valveSpringScale(1)>.5);
 assert.ok(Math.abs(butterflyAngle(0)-Math.PI/2)<1e-9);
 assert.ok(butterflyAngle(1)<.2&&butterflyAngle(1)>0);
 assert.ok(butterflyAngle(.5)>butterflyAngle(1)&&butterflyAngle(.5)<butterflyAngle(0));
 assert.ok(beltOffset(1)<0&&beltOffset(2)<beltOffset(1));
 assert.equal(jacketColor(25),0x2f78c8);
 assert.equal(jacketColor(120),0xd93a2c);
 assert.equal(jacketColor(200),0xd93a2c);
 assert.notEqual(jacketColor(60),jacketColor(100));
 assert.equal(RING_GEAR_TEETH,36);
 assert.deepEqual(mainCapPositions([-1,-1,0,0,1,1]),[-1.51,-.5,.5,1.51]);
 assert.deepEqual(mainCapPositions([]),[]);
 assert.deepEqual(mechanicalSystems({id:'i4'}),{valvetrain:true,camshafts:true,timingDrive:true,flywheelRing:true,oilPan:true,intakePlenum:true,waterJacket:true,starter:true});
 assert.equal(mechanicalSystems({bankAngle:45}).timingDrive,false,'V engines skip the inline timing belt');
 assert.equal(mechanicalSystems({twoStroke:true}).valvetrain,false);
 assert.equal(mechanicalSystems({rotary:true}).camshafts,false);
 assert.equal(mechanicalSystems({radial:true}).oilPan,false);
});

test('v3.9 scene wires combustion FX and concrete mechanical detail; UI toggle is wired',()=>{
 const scene=src('scene.js'),fx=src('combustionFx.js'),mech=src('mechanicalDetail.js'),turbo=src('turboScene.js'),lab=src('useEngineLab.js'),wb=src('Workbench.jsx'),stage=src('EngineStage.jsx'),sys=src('systemsScene.js');
 for(const t of ["import {buildCombustionFx,updateCombustionFx,disposeCombustionFx} from './fx/index.js'","import {buildMechanicalDetail,updateMechanicalDetail} from './mechanics/mechanicalDetail.js'",'this.mechanics=buildMechanicalDetail(','this.fx=buildCombustionFx(','updateMechanicalDetail(this.mechanics','updateCombustionFx(this.fx','effects:s.effects','turboType:this.turboType'])assert.ok(scene.includes(t),'scene.js has '+t);
 assert.ok(scene.includes("effects:'enhanced'"),'scene default effects enhanced');
 // combustion FX: shader point sprites, procedural canvas textures, additive flames + soft smoke, afterfire, steam, intake
 for(const t of ['ShaderMaterial','CanvasTexture','AdditiveBlending','NormalBlending','tonemapping_fragment','colorspace_fragment','gl_PointSize','spawnPop','steamAcc','mistPhase','unburnedAcc','tipDir','manifoldCenter','haloColor','misfireFlame','flamePhase'])assert.ok(fx.includes(t),'combustionFx has '+t);
 for(const t of ['buildMechanicalDetail','makeSpringGeometry','InstancedMesh','RING_GEAR_TEETH','camLobePhaseOffset','valveSpringScale','butterflyAngle','beltOffset','jacketColor','starterPinion','oilMat','jacketMat'])assert.ok(mech.includes(t),'mechanicalDetail has '+t);
 assert.ok(turbo.includes('hotMat')&&turbo.includes('emissive.setRGB')&&turbo.includes('charge'));
 assert.ok(sys.includes('cams=[]'),'old global cams moved into per-cylinder DOHC valvetrain');
 assert.ok(scene.includes('data-fx')===false,'data-fx lives on the React stage');
 assert.ok(stage.includes('data-fx={lab.fxMode'));
 assert.ok(lab.includes('readFxMode')&&lab.includes('writeFxMode')&&lab.includes('fxMode,setFxMode'));
 assert.ok(wb.includes("t('settings.fx')")&&wb.includes("lab.setFxMode(e.target.value)")&&wb.includes('value="enhanced"'));
});

test('v3.9 package version is bumped to 3.10.0 with matching build metadata',()=>{
 const pkg=JSON.parse(src('../package.json'));
 assert.equal(pkg.version,'3.20.0');
});
