// Pure UI preferences, simple/plain-language translations and status badges (v3.4.0–v3.5.0).
// No DOM and no React: every function is importable in Node unit tests.
import {EXHAUST_PRESETS,EXHAUST_TUNING_DEFAULTS,exhaustTuning,EXHAUST_ROOMS,EXHAUST_SPACE_DEFAULTS,exhaustSpace} from './audioModel.js';
import {CLUSTER_STORAGE_KEY,normalizeClusterStyle,nextClusterStyle,readClusterStyle,writeClusterStyle} from './clusterStyles.js';
export {CLUSTER_STYLE_IDS,CLUSTER_STYLES,CLUSTER_STYLE_META,nextClusterStyle,normalizeClusterStyle,readClusterStyle,writeClusterStyle,CLUSTER_STORAGE_KEY,DEFAULT_CLUSTER_STYLE} from './clusterStyles.js';

export const LANGS=['en','ko'];
export const VIEW_MODES=['simple','pro'];
export const STORAGE_KEYS={mode:'engine-lab-ui-mode',lang:'engine-lab-ui-lang',tips:'engine-lab-ui-tips',cluster:CLUSTER_STORAGE_KEY};
export const EXHAUST_STORAGE_KEY='engine-lab-exhaust-tuning';
// Exhaust tuning preferences (v3.5.0): preset + pop & bang intensity + exhaust/mechanical balance.
export function readExhaustTuning(storage){
 let raw=null;try{raw=JSON.parse(storage?.getItem(EXHAUST_STORAGE_KEY)||'null');}catch{}
 const preset=raw&&EXHAUST_PRESETS[raw.preset]?raw.preset:EXHAUST_TUNING_DEFAULTS.preset;
 const popIntensity=Number.isFinite(raw?.popIntensity)?Math.max(0,Math.min(1,raw.popIntensity)):EXHAUST_TUNING_DEFAULTS.popIntensity;
 const balance=Number.isFinite(raw?.balance)?Math.max(0,Math.min(1,raw.balance)):EXHAUST_TUNING_DEFAULTS.balance;
 return {preset,popIntensity,balance};
}
export function writeExhaustTuning(storage,value){
 try{const t=exhaustTuning(value||{});storage?.setItem(EXHAUST_STORAGE_KEY,JSON.stringify({preset:t.preset,popIntensity:t.popIntensity,balance:t.balance}));}catch{}
}
// v3.11.0: exhaust room ambience (off/street/tunnel/dyno) + volume boost (1.0–2.0). Kept in its own
// key so the v3.5 tuning record stays byte-compatible.
export const EXHAUST_SPACE_STORAGE_KEY='engine-lab-exhaust-space';
export function readExhaustSpace(storage){
 let raw=null;try{raw=JSON.parse(storage?.getItem(EXHAUST_SPACE_STORAGE_KEY)||'null');}catch{}
 const s=exhaustSpace({room:raw&&EXHAUST_ROOMS[raw.room]?raw.room:EXHAUST_SPACE_DEFAULTS.room,boost:Number.isFinite(raw?.boost)?raw.boost:EXHAUST_SPACE_DEFAULTS.boost});
 return {room:s.room,boost:s.boost};
}
export function writeExhaustSpace(storage,value){
 try{const s=exhaustSpace(value||{});storage?.setItem(EXHAUST_SPACE_STORAGE_KEY,JSON.stringify({room:s.room,boost:s.boost}));}catch{}
}

export const normalizeMode=value=>value==='pro'?'pro':'simple';
export const normalizeLang=value=>LANGS.includes(value)?value:'en';
export const detectLanguage=browserLanguage=>String(browserLanguage||'').toLowerCase().startsWith('ko')?'ko':'en';

// localStorage may be unavailable (private mode, Node tests). Falls back to safe defaults.
export function readUiPrefs(storage,browserLanguage){
 let mode=null,lang=null,tipsDismissed=false;
 try{
  if(storage){
   mode=storage.getItem(STORAGE_KEYS.mode);
   lang=storage.getItem(STORAGE_KEYS.lang);
   tipsDismissed=storage.getItem(STORAGE_KEYS.tips)==='dismissed';
  }
 }catch{}
 return {mode:mode==='pro'||mode==='simple'?mode:'simple',lang:LANGS.includes(lang)?lang:detectLanguage(browserLanguage),tipsDismissed};
}

export function writeUiPref(storage,key,value){try{if(storage&&STORAGE_KEYS[key])storage.setItem(STORAGE_KEYS[key],key==='cluster'?normalizeClusterStyle(value):String(value));}catch{}}

// Plain-language glossary. Each entry: [term shown, one-sentence explanation].
export const TERMS={
 bsfc:{en:['BSFC','Brake-specific fuel consumption: grams of fuel burned per kWh of useful work. Lower is more efficient.'],ko:['BSFC(비출력 연료소비율)','일한 에너지 1 kWh를 얻는 데 쓴 연료량(g). 낮을수록 효율적이에요.']},
 manifold:{en:['Manifold pressure','Air pressure inside the intake manifold (absolute). Boost raises it above 1 bar.'],ko:['매니폴드 압력(흡기압)','흡기관 안의 절대 공기 압력. 부스트가 걸리면 1 bar보다 높아져요.']},
 afr:{en:['AFR (air-fuel ratio)','Parts of air mixed with one part of fuel. About 14.7:1 is chemically ideal for gasoline.'],ko:['AFR(공연비)','공기와 연료의 비율. 가솔린은 14.7:1이 이론적으로 가장 완전한 연소예요.']},
 knock:{en:['Knock','Fuel ignites early by itself (detonation) and can damage the engine. Heat, lean mixture and boost raise the risk.'],ko:['노킹','불꽃점화 전에 연료가 저절로 터지는 현상. 열·희박 혼합기·부스트가 높을수록 위험이 커져요.']},
 fade:{en:['Brake fade','Overheated brakes lose grip: the pedal feels the same but the car stops slower.'],ko:['브레이크 페이드','브레이크가 뜨거워져 힘이 약해지는 현상. 페달은 같아도 차가 덜 멈춰요.']},
 converter:{en:['Torque converter','Fluid coupling between engine and gearbox. It multiplies torque at low speed and slips until it locks.'],ko:['토크 컨버터','엔진과 변속기를 잇는 유체 커플링. 저속에서 토크를 키우고 락업 전에는 미끄러져요.']},
 misfire:{en:['Misfire','A cylinder fails to burn its charge, so power drops and unburned fuel leaves in the exhaust.'],ko:['실화(Misfire)','실린더에 불이 붙지 않아 힘이 줄고, 탄 연료가 그대로 배기로 나가는 현상.']},
 bmep:{en:['BMEP','Brake mean effective pressure: the engine’s average push expressed as a pressure for one cycle.'],ko:['BMEP(평균유효압력)','엔진이 한 사이클에 미는 힘을 압력으로 바꾼 값. 클수록 힘차게 밀어요.']},
 fuelcut:{en:['Fuel cut','The ECU briefly stops injecting fuel at the rev limit or while coasting with the throttle closed.'],ko:['연료 차단','회전 한계에 닿거나 가속 페달을 떼고 타력으로 달릴 때 ECU가 연료를 잠깐 끊는 것.']},
 boost:{en:['Boost','Extra intake pressure pushed in by a turbo or supercharger, so more air and fuel can burn.'],ko:['부스트','터보·슈퍼차저가 공기를 더 밀어 넣어 만드는 추가 흡기 압력.']},
 torque:{en:['Torque','Turning force at the crankshaft in newton-metres (Nm). Power is torque × rpm.'],ko:['토크','크랭크축이 돌리는 힘(Nm). 마력은 토크 × 회전수예요.']},
 redline:{en:['Rev limit','The highest safe engine speed. Above it the limiter cuts fuel to protect the engine.'],ko:['회전 한계(레드라인)','엔진이 안전하게 돌 수 있는 최고 회전수. 넘으면 연료를 끊어 보호해요.']},
 thermal:{en:['Temperature','How hot the engine is. Overheating cuts power and can trigger protection.'],ko:['온도','엔진이 얼마나 뜨거운지. 과열되면 출력이 줄고 보호 기능이 걸려요.']},
 boostleak:{en:['Boost leak','Pressurised intake air escapes before the cylinders, so the turbo cannot reach its target boost.'],ko:['부스트 리크','과급된 흡기 공기가 실린더 전에 빠져나가 터보가 목표 부스트에 못 미치는 현상.']},
 limp:{en:['Limp mode','When the engine is too hot, the ECU cuts power to protect it.'],ko:['림프 모드','엔진이 너무 뜨거울 때 보호를 위해 ECU가 출력을 줄이는 상태.']},
};

export function termInfo(lang,key){
 const resolved=TERMS[key]?key:'torque',entry=TERMS[resolved],l=normalizeLang(lang);
 const t=entry[l]||entry.en;
 return {key:resolved,term:t[0],short:t[1]};
}

export const STRINGS={
 en:{
  'app.subtitle':'V3.11 · Rich exhaust sound · Maximum graphics · mobile ready',
  'cluster.button':'Cluster','cluster.title':'Instrument cluster style','cluster.sub':'Pick a look for the live gauges','cluster.close':'Close cluster style picker','cluster.listAria':'Instrument cluster styles','cluster.switchAria':'Instrument cluster style — current: {name}. Tap to change.','cluster.next':'Next cluster style','cluster.nextAria':'Switch to the next instrument cluster style','cluster.note':'The style only changes how the gauges look — every value comes from the same live simulation.',
  'cluster.speed':'SPEED','cluster.rpm':'RPM','cluster.power':'POWER','cluster.delta':'Δ 0–100','cluster.throttle':'THROTTLE','cluster.brake':'BRAKE','cluster.gearLabel':'GEAR','cluster.limit':'limit','cluster.redline':'REDLINE','cluster.tempShort':'TEMP','cluster.boostShort':'BOOST','cluster.oilShort':'OIL','cluster.hp':'hp','cluster.nm':'Nm','cluster.zeroTo100':'0–100','cluster.kmh':'km/h',
  'cluster.style.classic':'Classic Analog','cluster.style.classic.short':'Classic','cluster.style.classic.desc':'Twin analog dials with red needles and a classic centre gear',
  'cluster.style.digital-bar':'Digital Bar','cluster.style.digital-bar.short':'Digital','cluster.style.digital-bar.desc':'S2000-inspired segmented RPM arc with crisp digital speed and gear',
  'cluster.style.f1-shift':'F1 Shift-Light','cluster.style.f1-shift.short':'F1','cluster.style.f1-shift.desc':'Green→amber→red LED shift strip, huge gear and boost/0–100 telemetry',
  'cluster.style.sport-gt':'Sport GT','cluster.style.sport-gt.short':'Sport GT','cluster.style.sport-gt.desc':'Porsche-style central tach flanked by compact speed, boost, oil and temp dials',
  'cluster.style.jdm-amber':'JDM Retro Amber','cluster.style.jdm-amber.short':'JDM','cluster.style.jdm-amber.desc':'Warm amber backlit 90s Japanese dials with redline glow and mini indicators',
  'cluster.style.cyber-neon':'Cyber Neon Arc','cluster.style.cyber-neon.short':'Neon','cluster.style.cyber-neon.desc':'Glowing cyan and magenta dual arcs with a high-contrast digital readout',
  'cluster.style.minimal':'Minimal Clean','cluster.style.minimal.short':'Minimal','cluster.style.minimal.desc':'Thin EV-inspired ring with large, legible speed, RPM and power numbers',
  'cluster.style.track':'Track Telemetry','cluster.style.track.short':'Track','cluster.style.track.desc':'Dual rings, boost/oil/temp bars, power, 0–100, trip and throttle/brake load',
  'header.switch':'Switch engine','header.settings':'Workspace settings','header.install':'Install or download app','header.installShort':'Install',
  'header.sound':'Engine sound','header.sound.on':'Sound on','header.sound.off':'Sound off','header.sound.ariaOn':'Turn engine sound off','header.sound.ariaOff':'Turn engine sound on',
  'header.lang.short':'한','header.lang.aria':'Switch language to Korean',
  'mode.toPro':'Pro mode','mode.toSimple':'Simple mode','mode.toPro.short':'Pro','mode.toSimple.short':'Simple','mode.proAria':'Switch to Pro mode (tuning, tests and data)','mode.simpleAria':'Switch to Simple mode (just driving)',
  'header.help':'Quick guide','header.modeLabel':'View mode',
  'ws.drive':'Drive','ws.engine':'Engineering','ws.dyno':'Dyno','ws.tests':'Testing','ws.systems':'Systems','ws.engine.compact':'Engine',
  'ws.sub.drive':'Live telemetry','ws.sub.engine':'Components & combustion','ws.sub.dyno':'Performance & tuning','ws.sub.tests':'Validation & benchmarks','ws.sub.systems':'Thermal management',
  'ws.expand':'Expand','ws.hide':'Hide','ws.expandPanel':'Expand workspace panel','ws.collapsePanel':'Collapse workspace panel','ws.expandView':'Expand 3D view','ws.showPanel':'Show workspace panel','ws.panelAria':'{name} workspace',
  'stage.change':'Change','stage.select':'Select vehicle or engine','stage.paused':'PAUSED','stage.thermalCut':'THERMAL CUT','stage.resetView':'Reset view (home)','stage.orbit':'Automatic orbit','stage.inspect':'Inspect piston close-up',
  'stage.realtime':'Real-time','stage.slowmo':'{n}× slow motion','stage.hint.drag':'Drag to orbit · Tap a component','stage.hint.tap':'Tap a part to learn it · drag to orbit',
  'stage.gear':'GEAR','stage.shifting':'SHIFTING','stage.bench':'BENCH','stage.ready':'Ready for ignition','stage.nominal':'Systems nominal',
  'stage.meter.boost':'BOOST','stage.meter.oil':'OIL','stage.meter.coolant':'COOLANT','stage.meter.metal':'METAL','stage.meter.trip':'TRIP','stage.meter.fuel':'FUEL','stage.meter.page':'Switch instrument data page','stage.meter.speedAria':'Open drivetrain monitoring',
  'stage.legend.coolant':'Coolant','stage.legend.oil':'Oil','stage.legend.intake':'Intake','stage.legend.exhaust':'Exhaust',
  'stage.heat.legend':'Metal temperature · estimate','stage.heat.overlay':'3D thermal overlay',
  'cockpit.start':'Start','cockpit.stop':'Stop','cockpit.startEngine':'Start engine','cockpit.stopEngine':'Stop engine','cockpit.pause':'Pause','cockpit.resume':'Resume',
  'cockpit.running':'Engine running','cockpit.off':'Engine off','cockpit.paused':'Paused','cockpit.educational':'Educational simulation',
  'pedal.brake':'BRAKE','pedal.accel':'ACCELERATOR','pedal.hold':'HOLD · DRAG DOWN TO REDUCE','pedal.startToRev':'START ENGINE TO REV',
  'pedal.accelAria':'Hold accelerator; drag vertically to adjust; release to idle','pedal.brakeAria':'Hold brake; drag down for partial braking',
  'gear.selectorAria':'Transmission selector','gear.down':'Shift down','gear.up':'Shift up','gear.manualAria':'Manual shift paddles',
  'drive.shifting':'SHIFTING','drive.manual':'MANUAL','drive.reverse':'REVERSE','drive.edrive':'E-DRIVE','drive.gear':'GEAR',
  'badge.temp':'Temp','badge.knock':'Knock','badge.fuelCut':'Fuel','badge.brakeFade':'Brakes','badge.boost':'Boost',
  'badge.temp.ok':'Normal','badge.temp.hot':'Hot','badge.temp.overheat':'Overheat','badge.temp.shutdown':'Shutdown',
  'badge.knock.low':'Low','badge.knock.rising':'Caution','badge.knock.high':'Danger','badge.knock.na':'N/A',
  'badge.fuelCut.flow':'Flowing','badge.fuelCut.cut':'Cut',
  'badge.fade.ok':'Normal','badge.fade.fading':'Fading','badge.fade.hot':'Overheated',
  'badge.boost.idle':'Idle','badge.boost.low':'Low','badge.boost.spool':'Spooling','badge.boost.high':'Boost',
  'badge.aria':'{label}: {status} {value}',
  'tips.title':'Quick start','tips.1':'Pick a vehicle or engine with the chip at the bottom left','tips.2':'Press Start, then hold the accelerator pedal','tips.3':'Sound turns on with the engine — tap the speaker to mute','tips.4':'Tap a part in 3D to learn it; Lab opens cutaway, compare, drag and faults','tips.hide':'Hide tips','tips.show':'Quick tips',
  'settings.title':'Workspace settings','settings.sub':'Appearance and performance','settings.quality':'Rendering quality',
  'settings.quality.eco':'Efficiency · 30 FPS, no shadows','settings.quality.adaptive':'Adaptive · frame-load based','settings.quality.high':'Maximum · shadows, reflections, full effects (default)',
  'settings.quality.note':'Maximum is the default: soft shadows, environment reflections, pixel density up to 2× and the full combustion, smoke and afterfire effects. Adaptive lowers pixel density under sustained frame load; Efficiency targets 30 FPS without shadows or reflections. Pixel density and framebuffer size are capped so mobile WebViews stay stable. Quality never changes engine physics.',
  'settings.fx':'Combustion & smoke effects','settings.fx.enhanced':'Cinematic · flames, smoke, afterfire','settings.fx.basic':'Basic · chamber glow only',
  'settings.fx.note':'Cinematic draws volumetric flames, intake/exhaust gas, smoke, steam and exhaust afterfire with particle budgets that follow the rendering quality. Basic shows only the simple chamber glow.',
  'settings.sound':'Sound on','settings.soundOff':'Sound off','settings.volume':'Volume {n}%','settings.volumeAria':'Engine audio volume',
  'settings.audioNote':'Engine sound is synthesised live from the firing order, firing frequency, boost, knock and hybrid motor state (procedural Web Audio, no recordings).',
  'settings.width':'Desktop panel width {n} px','settings.reset':'Reset to defaults',
  'settings.note':'Simulation and rendering are independent. No engine performance values change when graphics quality changes.',
  'settings.language':'Language','settings.viewMode':'View mode','settings.mode.simple':'Simple · just driving','settings.mode.pro':'Pro · all panels and data','settings.close':'Close workspace settings',
  'picker.title':'Choose engine or vehicle','picker.current':'Current: {name}','picker.search':'Search engines and vehicles','picker.placeholder':'Search V8, diesel, Chiron…',
  'picker.engines':'Engines','picker.vehicles':'Vehicles','picker.all':'All','picker.families':'Engine configuration',
  'picker.family.All':'All','picker.family.Inline / single':'Inline / single','picker.family.V / W':'V / W','picker.family.Boxer':'Boxer','picker.family.Hybrid':'Hybrid','picker.family.Rotary':'Rotary','picker.family.Two-stroke':'Two-stroke','picker.family.Heavy duty':'Heavy duty','picker.family.Radial':'Radial',
  'picker.resetNote':'Switching to a different powertrain stops the engine and resets the simulation.','picker.recent':'Recently used','picker.matches':'{n} matches','picker.match':'1 match',
  'picker.engineConfigs':'Engine configurations','picker.stockVehicles':'Stock vehicles',
  'picker.caption':'AI-generated studio illustrations, not manufacturer photos. Ratings and mass come from profile data; some limits are related-trim assumptions.',
  'picker.empty':'No matching powertrains','picker.emptyHint':'Try a cylinder count, fuel type, or vehicle name.','picker.showAll':'Show all {n}','picker.close':'Close engine picker','picker.clear':'Clear search',
  'picker.selectVehicle':'Select {name}','picker.selectEngine':'Select generic {name}','picker.switchBack':'Switch back to {name}','picker.active':'ACTIVE',
  'drive.revLimit':'Drive rev limit','drive.requestedRpm':'Requested RPM','drive.revCeiling':'Rev ceiling','drive.mass':'Driver / cargo mass','drive.aero':'Aero / speed mode',
  'drive.section':'Drivetrain and road conditions','drive.keyboard':'Keyboard: Space / ↑ throttle, B / ↓ brake, 1–5 workspaces. Release to idle.',
  'drive.headline.road':'Vehicle road model','drive.headline.bench':'Stationary shaft test','drive.headline.rep':'Representative drivetrain',
  'drive.resetTrip':'Reset trip (stopped)',
  'drive.note':'P: parked; R: reverse (max 20 km/h); N: neutral bench; D: automatic; M: manual with − / + paddles. Hold pedals; drag down for partial force. Speed is simulated, not GPS.',
  'eng.cutaway':'Cutaway controls','eng.playback':'Playback','eng.speed.real':'Real-time','eng.speed.4':'4× slower','eng.speed.10':'10× slower','eng.speed.40':'40× slower','eng.speed.100':'100× slower',
  'eng.inspectCyl':'Inspect cylinder','eng.housing':'Housing opacity','eng.resetCamera':'Reset camera','eng.orbit':'Orbit','eng.explode':'Explode','eng.assemble':'Assemble','eng.step':'Step 15°',
  'eng.combustion':'Combustion and pressure','eng.firingOrder':'Firing order: {order}','eng.spec':'Engine specification','eng.builder':'Custom engine builder','eng.induction':'Induction',
  'eng.stockInduction':'Stock induction · {type} · modeled boost limit {limit} bar.','eng.glossary':'Plain-language glossary','eng.glossaryNote':'Tap a highlighted term anywhere to see a short explanation.',
  'bench.tab.dyno':'Dyno','bench.tab.systems':'Systems','bench.tab.tune':'Tune','bench.tab.cycle':'Cycle','bench.tab.data':'Data','bench.tab.tests':'Tests',
  'bench.fullSweep':'Full RPM sweep','bench.clearGraph':'Clear graph','bench.compare':'Compare powertrain','bench.warmNote':'Warm steady-state crank sweep, not measured dyno data. Comparison powertrains use stock baseline induction; live neutral load uses dynamometer brake. Tap the chart or use the RPM slider.',
  'tests.benchmarks':'Vehicle performance benchmarks',
  'tests.testCurrent':'Test current model','tests.testAll':'Test all models','tests.title':'PHYSICS TEST LAB',
  'systems.note':'Color indicates the simulated lumped metal temperatures, not per-cylinder sensor or CFD measurements.',
  'term.tap':'Tap for meaning',
  'install.title':'INSTALL ENGINE LAB','install.choose':'Choose a full offline download or install the web app.','install.download':'Download full offline app (.html) ↓',
  'install.downloadNote':'One self-contained HTML file includes all 3D engines, physics, audio, gauges and tools. Save it and open it in a WebGL-capable browser; no server or connection required.',
  'install.installNow':'Install web app now','install.android':'Android: Chrome menu → Install app / Add to Home screen.','install.windows':'Windows: Chrome or Edge menu → Install Engine Cutaway Lab.',
  'install.releases':'Android APK / Windows EXE releases ↗','install.releasesNote':'Native packages are built for each version and appear on GitHub Releases when their builds succeed. Android debug builds and unsigned Windows executables may show installation warnings.',
  'install.close':'Close install panel','install.downloads':'Downloads',
  'recovery.title':'Engine Lab needs a restart','recovery.body':'The simulator encountered an unexpected error. Your saved setups are retained.','recovery.reload':'Reload simulator','recovery.refresh':'Refresh offline files','recovery.details':'Technical details',
  'spec.displacement':'DISPLACEMENT','spec.cylFuel':'CYLINDERS / FUEL','spec.boreStroke':'BORE × STROKE','spec.compression':'COMPRESSION','spec.ignition':'IGNITION','spec.revCeiling':'REV CEILING','spec.transmission':'TRANSMISSION',
  'spec.battery':'BATTERY','spec.motor':'ELECTRIC MOTOR','spec.generator':'GENERATOR','spec.motorTorque':'MOTOR TORQUE','spec.ratioBasis':'RATIO BASIS','spec.reduction':'REDUCTION','spec.finalDrive':'FINAL DRIVE','spec.overallOnly':'Overall only','spec.rotaryChambers':'Rotary chambers','spec.rotors':'rotors',
  'turbo.boost':'BOOST','turbo.shaft':'TURBO SHAFT','turbo.power':'ENGINE POWER','turbo.limit':'Boost limit','turbo.note':'Gauge boost above atmosphere. Turbine speed and output are simulated; no measured dyno data.',
  'hybrid.title':'HYBRID ENERGY FLOW','hybrid.auto':'Auto','hybrid.ev':'EV only','hybrid.charge':'Charge','hybrid.motorMax':'MOTOR MAX','hybrid.motorTorque':'MOTOR TORQUE MAX','hybrid.genMax':'GENERATOR MAX','hybrid.demand':'Neutral bench motor demand','hybrid.battery':'Battery · {kwh} kWh','hybrid.standby':'Standby','hybrid.discharging':'Discharging','hybrid.charging':'Charging','hybrid.regen':'Regen +{kw} kW','hybrid.reset':'Reset demo battery to 65%',
  'hybrid.state.ev':'EV','hybrid.state.hybrid':'HYBRID','hybrid.state.charge':'CHG','hybrid.state.regen':'REGEN','hybrid.state.standby':'READY','hybrid.state.off':'OFF',
  'hybrid.hud.charging':'Charging +{kw} kW','hybrid.hud.discharging':'Discharging −{kw} kW','hybrid.hud.aria':'Hybrid {state} · battery {soc}% · {flow}',
  'hybrid.band.low':'Auto {n}%','hybrid.band.target':'Target {n}%','hybrid.band.ceiling':'Max {n}%',
  'hybrid.autoNote':'Auto charge-sustaining: below {low}% the engine starts even when stopped and charges to {target}%, then stops; charging and regen stop at the {ceiling}% guard, and braking or coasting above walking pace recovers energy.',
  'hybrid.desc.auto':'Auto runs the engine for high demand or low charge, uses surplus generator output to refill the battery and coasts on the motor when light.',
  'hybrid.desc.ev':'EV keeps the combustion engine off and drives on the battery alone (the reserve floor still protects the battery).',
  'hybrid.desc.charge':'Charge runs the generator engine to fill the battery up to its manual ceiling and never above it.',
  'hybrid.desc.note':'Drive uses the accelerator; the demand slider is for the neutral test bench. Motor and generator ratings are simulated limits, not manufacturer specifications.',
  'phase.stalled':'STALLED','phase.off':'OFF','phase.cranking':'CRANKING','phase.running':'RUNNING','phase.stopping':'STOPPING','phase.standby':'AUTO STOP / READY',
  'stroke.power':'Power','stroke.exhaust':'Exhaust','stroke.intake':'Intake','stroke.compression':'Compression',
  'comb.peakPressure':'PEAK PRESSURE','comb.burnDuration':'BURN DURATION','comb.rotaryNote':'Reciprocating chamber geometry is not applicable to a Wankel rotor.','comb.startNote':'Start the engine to inspect the modeled pressure cycle.','comb.pv':'PRESSURE × VOLUME','comb.angle':'PRESSURE × CRANK ANGLE',
  'comb.note':'Absolute pressure from slider-crank volume, polytropic compression and a prescribed finite-duration burn. BMEP and BSFC are derived from estimated brake output. *Knock risk is a relative index, not a probability or a measured knock sensor.',
  'traction.title':'ROAD & TRACTION','traction.normal':'NORMAL','traction.gripLimited':'GRIP LIMITED','traction.cap':'TRACTION CAP','traction.slip':'SLIP INDEX','traction.abs':'ABS / BRAKE SLIP','traction.clutchLock':'CLUTCH LOCK','traction.gearboxTemp':'GEARBOX TEMP','traction.gradeForce':'GRADE FORCE',
  'traction.surface':'Road surface','traction.surface.dry':'Dry asphalt','traction.surface.wet':'Wet asphalt','traction.surface.gravel':'Gravel','traction.surface.ice':'Ice','traction.axle':'Driven axle','traction.axlePreset':'Preset ({layout})','traction.grade':'Road grade','traction.tc':'Traction control','traction.regen':'Regen',
  'traction.note':'Axle load transfer, grip limits, road slope, aerodynamic downforce and thermal brake fade (with cooling hysteresis) affect motion. ABS modulates brake force to tire grip when demand exceeds traction; with ABS off the wheel locks at a lower sliding coefficient. Slip is a demand index, not a full wheel-speed solver.',
  'mon.horsepower':'HORSEPOWER','mon.torque':'TORQUE','mon.rpm':'RPM','mon.throttle':'THROTTLE','mon.fuel':'FUEL','mon.oxygen':'OXYGEN','mon.intakeAir':'INTAKE AIR','mon.oilLoss':'OIL LOSS*','mon.reset':'Reset totals','mon.crankshaft':'Crankshaft','mon.accelerator':'Accelerator',
  'bench.livePeakHp':'LIVE PEAK HP','bench.livePeakTorque':'LIVE PEAK TORQUE','bench.brakeLoad':'BRAKE LOAD','bench.noCompare':'No second powertrain','bench.compareInduction':'Compare induction','bench.dynamometerBrake':'Dynamometer brake','bench.inspectRpm':'Inspect RPM',
  'bench.saveSetup':'Save setup','bench.exportCsv':'Export CSV','bench.dataNote':'Setups stored locally. CSV contains the latest 30 seconds.','bench.oilLevel':'Oil level','bench.repairCool':'Repair / cool','bench.systems3d':'3D systems','bench.oilTemp':'OIL TEMP','bench.oilPressure':'OIL PRESSURE','bench.exhaust':'EXHAUST','bench.condition':'CONDITION','bench.co2':'CO₂ TOTAL',
  'bench.efficiency':'EFFICIENCY','bench.cylPressure':'CYL PRESSURE*','bench.fuelPressure':'FUEL PRESSURE*','bench.timing':'Ignition timing offset','bench.valveTiming':'Valve timing offset','bench.mixture':'Lean mixture trim','bench.intercooler':'Intercooler','bench.labels':'Labels','bench.reset':'Reset','bench.tuneNote':'*Illustrative estimates, not pressure transducer measurements.',
  'cool.circuit':'COOLING CIRCUIT','cool.marine':'MARINE HEAT EXCHANGER','cool.airRadial':'AIR-COOLED RADIAL','cool.warming':'WARMING UP','cool.normal':'NORMAL','cool.highTemp':'HIGH TEMPERATURE','cool.derating':'THERMAL DERATING','cool.shutdown':'THERMAL SHUTDOWN',
  'cool.fanControl':'Fan control','cool.auto':'Automatic temperature control','cool.manual':'Manual fan speed','cool.thermostat':'Thermostat','cool.autoShort':'Automatic','cool.closed':'Stuck closed (fault)','cool.open':'Stuck open (fault)','cool.ambient':'Ambient temperature','cool.pumpEff':'Coolant pump efficiency','cool.fanSpeedLimit':'Fan speed limit','cool.fanSpeed':'Fan speed','cool.controls':'COOLING CONTROLS',
  'tests.note':'Standard unmodified powertrain, independent cold-start scenario with acceleration, coast, brake, cooling and energy checks. Aircraft and marine engines run on a stationary shaft bench.',
  'vehicle.config':'Vehicle configuration','vehicle.generic':'Generic engine lab','vehicle.spec':'VEHICLE SPECIFICATION','vehicle.runTests':'Run performance tests','vehicle.sources':'Specifications & model assumptions',
  'trans.title':'TRANSMISSION','trans.gears':'GEARS','trans.gear':'GEAR','trans.ratio':'RATIO','trans.total':'TOTAL',
  'inspector.selected':'Selected component','inspector.note':'Tap a visible mechanical part in the 3D view, or select a component here. Values are model estimates.',
  'compare.button':'Compare','compare.title':'Compare two powertrains','compare.sub':'Power, torque, acceleration and fuel economy side by side',
  'compare.a':'A · current','compare.b':'B · compare with','compare.swap':'Swap A and B','compare.close':'Close comparison','compare.power':'Power','compare.torque':'Torque',
  'compare.peakPower':'Peak power','compare.peakTorque':'Peak torque','compare.accel':'Acceleration','compare.fuel':'75 mph economy','compare.topSpeed':'Top speed (model)',
  'compare.noRoad':'No road model (engine bench)','compare.delta':'Difference (B − A)','compare.calculating':'Calculating…','compare.rpm':'Engine RPM',
  'compare.aCurve':'A power','compare.aTorque':'A torque','compare.bCurve':'B power','compare.bTorque':'B torque',
  'compare.note':'Curves are warm steady-state sweeps; acceleration and cruise are live solver runs, not measured dyno data. Generic engines have no vehicle or fuel-economy model.',
  'sound.title':'Exhaust sound','sound.preset.stock':'Stock','sound.preset.sport':'Sport','sound.preset.track':'Track',
  'sound.pop':'Pop & bang intensity','sound.balance':'Exhaust ↔ mechanical balance','sound.balanceLeft':'Induction & motor','sound.balanceRight':'Exhaust',
  'sound.tuningNote':'Presets reshape the synthesised exhaust note (brightness, loudness and pop/bang map). No recordings are used.',
  'sound.room':'Exhaust space','sound.room.off':'Off','sound.room.street':'Street','sound.room.tunnel':'Tunnel','sound.room.dyno':'Dyno hall',
  'sound.boost':'Volume boost','sound.characterNote':'Current exhaust character: {name}. Rich pulse layer, low-body thump, howl, overrun rumble and pops are synthesised live — no recordings.',
  'sound.character.elantra-n':'I4 turbo · crackle & bang','sound.character.m340i':'I6 turbo · smooth metallic howl','sound.character.mustang-gt':'V8 crossplane · deep rumble & burble','sound.character.chiron':'W16 quad-turbo · colossal low + wastegate','sound.character.gt3-992':'Flat-6 NA · 9,000 rpm scream','sound.character.g70-33t':'V6 twin-turbo · mid-heavy growl','sound.character.prius-le':'Hybrid · quiet stock',
  'sound.character.i4':'I4 · even-fire growl','sound.character.i6':'I6 · smooth howl','sound.character.v8c':'V8 crossplane · rumble','sound.character.v8f':'V8 flat-plane · sharp howl','sound.character.v6':'V6 · broad growl','sound.character.boxer6':'Flat-6 · high-rev scream','sound.character.boxer4':'Flat-4 · burble','sound.character.w16':'W16 · colossal low','sound.character.diesel':'Diesel · heavy clatter','sound.character.rotary':'Rotary · buzzing rasp','sound.character.twoStroke':'Two-stroke · tinny ring','sound.character.hybrid':'Hybrid · quiet stock','sound.character.generic':'Balanced',
  'fault.button':'Diagnose','fault.buttonAria':'Open fault and diagnostics panel','fault.title':'Fault & diagnostics','fault.sub':'Inject faults and watch the engine react','fault.close':'Close fault panel','fault.resetAll':'Reset all to healthy',
  'fault.status.ok':'Healthy','fault.status.active':'Fault active','fault.status.limp':'Limp mode','fault.badge.aria':'Diagnostics: {status} {value}',
  'fault.intensity':'Intensity','fault.toggleOn':'On','fault.toggleOff':'Off','fault.active.title':'Active faults','fault.active.none':'No active faults — everything is healthy.',
  'fault.loss':'Estimated output loss','fault.summary':'{n} active · estimated output −{loss}%','fault.limpNote':'Temperature is above the protection threshold: limp mode limits output.','fault.tempNow':'Temperature now: {temp}°C',
  'fault.section':'Fault & diagnostics','fault.sectionNote':'Pure model: each fault scales torque, boost or cooling inside the physics solver. 0% is identical to the healthy engine.','fault.simpleNote':'Tap On to inject a fault, then hold the accelerator and watch the engine react.',
  'fault.symptom':'Symptom','fault.cause':'Cause','fault.misfire':'Misfire','fault.boostLeak':'Boost leak','fault.overheat':'Overheat · cooling fault',
  'fault.misfire.symptom':'Torque pulsation, uneven RPM flutter, power drop and irregular exhaust pops.','fault.misfire.cause':'A cylinder fails to ignite its charge, so that firing pulse is lost.',
  'fault.boostLeak.symptom':'Boost stays below the target, mid/high-RPM output drops and air hisses from the leak.','fault.boostLeak.cause':'Pressurised intake air escapes before the intake valves (hose, intercooler or gasket leak).',
  'fault.boostLeak.na':'Naturally aspirated engine — there is no boost to leak, so this fault is inactive.','fault.overheat.symptom':'Coolant temperature climbs quickly, knock risk rises and above the threshold output is limited (limp mode).','fault.overheat.cause':'Heat rejection is degraded (radiator fan, pump or coolant path fault).',
  'fault.proNote':'Pro controls: drag each slider from 0% (healthy) to 100%.',
  'compare.tab.compare':'Compare','compare.tab.drag':'Drag race','compare.tabsAria':'Comparison mode',
  'drag.title':'Drag race battle','drag.sub':'Simulated 0→100 km/h and 400 m (¼ mile) battle','drag.a':'A · Lane 1','drag.b':'B · Lane 2','drag.swap':'Swap lanes A and B',
  'drag.notice':'Drag race needs a stock vehicle with a road model. Generic bench engines are not selectable.','drag.calculating':'Running the solver…','drag.start':'Start','drag.restart':'Race again',
  'drag.readyTitle':'Press Start to launch both lanes','drag.laneA':'Lane A','drag.laneB':'Lane B','drag.speed':'Speed','drag.distance':'Distance','drag.progress':'{p}% of 400 m',
  'drag.metric.0to100':'0→100 km/h','drag.metric.0to60':'0→60 mph','drag.metric.quarter':'400 m (¼ mile)','drag.metric.trap':'Trap speed','drag.metric.delta':'Δ (B − A)','drag.metric':'Metric',
  'drag.winner':'{name} wins!','drag.tie':'Tie!','drag.deltaTime':'Winning margin','drag.deltaTimeValue':'Δ {s} s','drag.deltaTrap':'Trap speed difference','drag.deltaTrapValue':'Δ {v} km/h','drag.deltaZeroTo100':'0→100 difference','drag.finished':'Finish!','drag.finishTime':'{s} s',
  'drag.note':'Standing start at full throttle from the same 100 Hz solver as Drive mode (warm 90 °C engine, preloaded launch, no rollout deduction). Trap speed is the average speed over the last 20.1 m. Model estimates, not measured track times.',
  'drag.pickTitle':'Choose two stock vehicles',
  'status.quiet':'All normal','status.quietAria':'Engine status: all normal. Tap for all readings.','status.allAria':'All status readings','status.details':'All status','status.popTitle':'Engine status',
  'more.title':'Menu','more.sub':'Mode, language, guide and settings','more.close':'Close menu','more.mode.proSub':'All sliders, tests and data','more.mode.simpleSub':'Just drive the engine','more.helpSub':'3-step quick start','more.settingsSub':'Quality, volume, exhaust, layout','more.versionNote':'offline ready',
  'engine.chipAria':'Select vehicle or engine — current: {name}','engine.next':'Next vehicle','engine.nextAria':'Switch to the next vehicle in one tap','gear.chipAria':'Gear {gear} — open gear selector','gear.popoverAria':'Choose gear',
  'lab.button':'Lab','lab.aria':'Lab: cutaway, compare, drag race, faults','lab.title':'Lab','lab.sub':'Cutaway · Compare · Drag race · Faults','lab.close':'Close lab','lab.tabsAria':'Lab sections','lab.tab.cutaway':'Cutaway','lab.tab.compare':'Compare','lab.tab.drag':'Drag race','lab.tab.fault':'Faults','lab.faultDot':'Fault active',
  'cutaway.note':'Playback speed, pause, step, explode, orbit and housing opacity apply to the 3D view right away.',
  'part.title':'Component','part.sub':'Tap a chip to inspect another part','part.close':'Close component info',
  'common.resetTotals':'Reset totals',
 },
 ko:{
  'app.subtitle':'V3.11 · 풍부한 배기음 · 최고 화질 · 모바일 최적화',
  'cluster.button':'계기판','cluster.title':'계기판 스타일','cluster.sub':'실시간 계기를 마음에 드는 모습으로 골라요','cluster.close':'계기판 스타일 닫기','cluster.listAria':'계기판 스타일 목록','cluster.switchAria':'계기판 스타일 — 지금: {name}. 눌러서 바꿔요.','cluster.next':'다음 계기판 스타일','cluster.nextAria':'다음 계기판 스타일로 바꾸기','cluster.note':'스타일은 계기 모습만 바꾸고, 모든 값은 같은 실시간 시뮬레이션에서 나와요.',
  'cluster.speed':'속도','cluster.rpm':'RPM','cluster.power':'출력','cluster.delta':'Δ 0–100','cluster.throttle':'가속','cluster.brake':'브레이크','cluster.gearLabel':'기어','cluster.limit':'한계','cluster.redline':'레드라인','cluster.tempShort':'온도','cluster.boostShort':'부스트','cluster.oilShort':'오일','cluster.hp':'hp','cluster.nm':'Nm','cluster.zeroTo100':'0–100','cluster.kmh':'km/h',
  'cluster.style.classic':'클래식 아날로그','cluster.style.classic.short':'클래식','cluster.style.classic.desc':'빨간 바늘의 클래식 아날로그 2-다이얼과 가운데 기어 표시',
  'cluster.style.digital-bar':'디지털 바','cluster.style.digital-bar.short':'디지털','cluster.style.digital-bar.desc':'S2000에서 영감받은 분할 RPM 아크와 선명한 디지털 속도·기어',
  'cluster.style.f1-shift':'F1 시프트 라이트','cluster.style.f1-shift.short':'F1','cluster.style.f1-shift.desc':'초록→주황→빨강 LED 시프트 바, 큰 기어, 부스트·0–100 계기',
  'cluster.style.sport-gt':'스포츠 GT','cluster.style.sport-gt.short':'스포츠 GT','cluster.style.sport-gt.desc':'포르쉐 풍 중앙 타코미터와 좌우의 속도·부스트·오일·온도 다이얼',
  'cluster.style.jdm-amber':'JDM 레트로 앰버','cluster.style.jdm-amber.short':'JDM','cluster.style.jdm-amber.desc':'90년대 JDM 감성의 따뜻한 앰버 조명·레드라인 글로우·미니 지침',
  'cluster.style.cyber-neon':'사이버 네온 아크','cluster.style.cyber-neon.short':'네온','cluster.style.cyber-neon.desc':'청록·자홍 네온 아크 두 개와 선명한 디지털 표시',
  'cluster.style.minimal':'미니멀 클린','cluster.style.minimal.short':'미니멀','cluster.style.minimal.desc':'EV풍 얇은 링과 크고 읽기 쉬운 속도·RPM·출력 숫자',
  'cluster.style.track':'트랙 텔레메트리','cluster.style.track.short':'트랙','cluster.style.track.desc':'이중 링, 부스트·오일·온도 바, 출력, 0–100, 주행, 가속·브레이크 부하',
  'header.switch':'엔진 바꾸기','header.settings':'화면 설정','header.install':'앱 설치·다운로드','header.installShort':'설치',
  'header.sound':'엔진 소리','header.sound.on':'소리 켜짐','header.sound.off':'소리 꺼짐','header.sound.ariaOn':'엔진 소리 끄기','header.sound.ariaOff':'엔진 소리 켜기',
  'header.lang.short':'EN','header.lang.aria':'Switch language to English',
  'mode.toPro':'전문가 보기','mode.toSimple':'쉬운 보기','mode.toPro.short':'전문','mode.toSimple.short':'쉬움','mode.proAria':'전문가 보기로 전환 (튜닝·검증·전체 데이터)','mode.simpleAria':'쉬운 보기로 전환 (주행만)',
  'header.help':'빠른 안내','header.modeLabel':'보기 모드',
  'ws.drive':'주행','ws.engine':'엔진 구조','ws.dyno':'출력 곡선','ws.tests':'검증','ws.systems':'냉각','ws.engine.compact':'엔진',
  'ws.sub.drive':'실시간 계기·주행','ws.sub.engine':'부품·연소 구조','ws.sub.dyno':'출력·튜닝','ws.sub.tests':'검증·벤치마크','ws.sub.systems':'냉각·열 관리',
  'ws.expand':'펼치기','ws.hide':'접기','ws.expandPanel':'작업 패널 펼치기','ws.collapsePanel':'작업 패널 접기','ws.expandView':'3D 화면 넓히기','ws.showPanel':'작업 패널 보기','ws.panelAria':'{name} 작업공간',
  'stage.change':'변경','stage.select':'차량·엔진 선택','stage.paused':'일시정지','stage.thermalCut':'과열 차단','stage.resetView':'시점 초기화 (홈 뷰)','stage.orbit':'자동 회전','stage.inspect':'피스톤 확대',
  'stage.realtime':'실시간','stage.slowmo':'{n}배 느리게','stage.hint.drag':'끌어서 회전 · 부품을 탭','stage.hint.tap':'부품을 탭하면 설명 · 끌어서 회전',
  'stage.gear':'기어','stage.shifting':'변속 중','stage.bench':'벤치','stage.ready':'시동 준비 완료','stage.nominal':'모든 시스템 정상',
  'stage.meter.boost':'부스트','stage.meter.oil':'오일','stage.meter.coolant':'냉각수','stage.meter.metal':'금속','stage.meter.trip':'주행','stage.meter.fuel':'연료','stage.meter.page':'계기 표시 전환','stage.meter.speedAria':'주행 계기 열기',
  'stage.legend.coolant':'냉각수','stage.legend.oil':'오일','stage.legend.intake':'흡기','stage.legend.exhaust':'배기',
  'stage.heat.legend':'금속 온도 · 추정','stage.heat.overlay':'3D 온도 오버레이',
  'cockpit.start':'시동','cockpit.stop':'정지','cockpit.startEngine':'시동 걸기','cockpit.stopEngine':'시동 끄기','cockpit.pause':'일시정지','cockpit.resume':'계속',
  'cockpit.running':'엔진 작동 중','cockpit.off':'엔진 꺼짐','cockpit.paused':'일시정지됨','cockpit.educational':'교육용 시뮬레이션',
  'pedal.brake':'브레이크','pedal.accel':'가속','pedal.hold':'꾹 누르기 · 아래로 끌면 약하게','pedal.startToRev':'시동 후 밟기',
  'pedal.accelAria':'가속 페달: 누르고 있으면 가속, 아래로 끌면 약하게, 떼면 공회전','pedal.brakeAria':'브레이크: 누르고 있으면 제동, 아래로 끌면 약하게',
  'gear.selectorAria':'변속 선택','gear.down':'저단','gear.up':'고단','gear.manualAria':'수동 변속 패들',
  'drive.shifting':'변속 중','drive.manual':'수동','drive.reverse':'후진','drive.edrive':'전동','drive.gear':'기어',
  'badge.temp':'온도','badge.knock':'노킹','badge.fuelCut':'연료','badge.brakeFade':'브레이크','badge.boost':'부스트',
  'badge.temp.ok':'정상','badge.temp.hot':'뜨거움','badge.temp.overheat':'과열','badge.temp.shutdown':'차단됨',
  'badge.knock.low':'낮음','badge.knock.rising':'주의','badge.knock.high':'위험','badge.knock.na':'없음',
  'badge.fuelCut.flow':'공급 중','badge.fuelCut.cut':'차단 중',
  'badge.fade.ok':'정상','badge.fade.fading':'약해짐','badge.fade.hot':'과열',
  'badge.boost.idle':'대기','badge.boost.low':'약함','badge.boost.spool':'차오름','badge.boost.high':'최대',
  'badge.aria':'{label}: {status} {value}',
  'tips.title':'빠른 시작','tips.1':'아래 왼쪽 차량 칩으로 차량·엔진을 골라요','tips.2':'시동을 누르고 가속 페달을 꾹 눌러요','tips.3':'시동과 함께 소리가 켜지고, 스피커로 끌 수 있어요','tips.4':'3D 부품을 누르면 설명이 나오고, 실험에서 단면·비교·드래그·고장을 열어요','tips.hide':'안내 닫기','tips.show':'도움말',
  'settings.title':'화면 설정','settings.sub':'화면과 성능','settings.quality':'렌더링 품질',
  'settings.quality.eco':'절약 · 30 FPS, 그림자 없음','settings.quality.adaptive':'자동 · 프레임 부하 기준','settings.quality.high':'최고 화질 · 그림자·반사·최대 효과 (기본)',
  'settings.quality.note':'기본값은 최고 화질이에요: 부드러운 그림자, 환경 반사, 최대 2배 픽셀 밀도, 최대 연소·연기·배기 불꽃 효과를 써요. 자동은 프레임 부하가 오래 높으면 해상도를 낮추고, 절약은 그림자·반사 없이 30 FPS를 목표로 해요. 픽셀 밀도와 프레임버퍼 크기는 모바일 WebView가 불안정해지지 않도록 안전 상한이 걸려 있어요. 화질을 바꿔도 엔진 물리 값은 변하지 않아요.',
  'settings.fx':'연소·연기 효과','settings.fx.enhanced':'화려하게 · 화염·연기·배기 불꽃','settings.fx.basic':'기본 · 연소실 발광만',
  'settings.fx.note':'화려하게는 입체 화염, 흡·배기 기류, 연기·수증기, 배기 애프터파이어를 렌더링 품질에 맞춘 파티클 수로 그려요. 기본은 기존의 단순 연소실 발광만 보여줘요.',
  'settings.sound':'소리 켜짐','settings.soundOff':'소리 꺼짐','settings.volume':'음량 {n}%','settings.volumeAria':'엔진 소리 음량',
  'settings.audioNote':'엔진 소리는 점화 순서·점화 주파수·부스트·노킹·하이브리드 모터 상태로 실시간 합성해요 (녹음 없음, Web Audio).',
  'settings.width':'데스크톱 패널 너비 {n} px','settings.reset':'기본값으로 초기화',
  'settings.note':'시뮬레이션과 렌더링은 별개예요. 화질을 바꿔도 엔진 성능 값은 변하지 않아요.',
  'settings.language':'언어','settings.viewMode':'보기 모드','settings.mode.simple':'쉬운 보기 · 주행만','settings.mode.pro':'전문가 보기 · 모든 패널과 데이터','settings.close':'화면 설정 닫기',
  'picker.title':'엔진·차량 고르기','picker.current':'지금: {name}','picker.search':'엔진·차량 검색','picker.placeholder':'예: V8, 디젤, 시론…',
  'picker.engines':'엔진','picker.vehicles':'차량','picker.all':'전체','picker.families':'엔진 형식',
  'picker.family.All':'전체','picker.family.Inline / single':'직렬·단기통','picker.family.V / W':'V·W','picker.family.Boxer':'복서','picker.family.Hybrid':'하이브리드','picker.family.Rotary':'로터리','picker.family.Two-stroke':'2행정','picker.family.Heavy duty':'대형','picker.family.Radial':'성형(래디얼)',
  'picker.resetNote':'다른 파워트레인으로 바꾸면 시동이 꺼지고 시뮬레이션이 초기화돼요.','picker.recent':'최근 사용','picker.matches':'{n}개','picker.match':'1개',
  'picker.engineConfigs':'엔진 구성','picker.stockVehicles':'실차',
  'picker.caption':'AI로 만든 연출 이미지예요(제조사 사진 아님). 제원·질량은 프로필 데이터이고 일부 한계값은 관련 트림 가정이에요.',
  'picker.empty':'맞는 파워트레인이 없어요','picker.emptyHint':'기통 수, 연료 종류, 차량 이름으로 찾아보세요.','picker.showAll':'전체 {n}개 보기','picker.close':'엔진 선택 닫기','picker.clear':'검색 지우기',
  'picker.selectVehicle':'{name} 선택','picker.selectEngine':'일반 엔진 {name} 선택','picker.switchBack':'{name}(으)로 돌아가기','picker.active':'선택됨',
  'drive.revLimit':'주행 회전 한계','drive.requestedRpm':'요청 회전수','drive.revCeiling':'회전 한계','drive.mass':'운전자·화물 무게','drive.aero':'공기역학·속도 모드',
  'drive.section':'구동계·노면 조건','drive.keyboard':'키보드: Space/↑ 가속, B/↓ 브레이크, 1–5 작업공간. 떼면 공회전.',
  'drive.headline.road':'차량 주행 모델','drive.headline.bench':'고정 축 시험','drive.headline.rep':'대표 구동계',
  'drive.resetTrip':'주행 초기화 (정지 중)',
  'drive.note':'P 주차 · R 후진(최대 20 km/h) · N 중립 벤치 · D 자동 · M 수동(− / + 패들). 페달은 누르고 있으면 작동하고 아래로 끌면 약해져요. 속도는 시뮬레이션이고 GPS가 아니에요.',
  'eng.cutaway':'단면 보기 조절','eng.playback':'재생 속도','eng.speed.real':'실시간','eng.speed.4':'4배 느리게','eng.speed.10':'10배 느리게','eng.speed.40':'40배 느리게','eng.speed.100':'100배 느리게',
  'eng.inspectCyl':'실린더 보기','eng.housing':'하우징 투명도','eng.resetCamera':'카메라 초기화','eng.orbit':'회전','eng.explode':'분해','eng.assemble':'조립','eng.step':'15°씩 돌리기',
  'eng.combustion':'연소·압력','eng.firingOrder':'점화 순서: {order}','eng.spec':'엔진 제원','eng.builder':'커스텀 엔진 만들기','eng.induction':'흡기·과급',
  'eng.stockInduction':'기본 흡기 · {type} · 모델 부스트 한계 {limit} bar.','eng.glossary':'쉬운 용어 설명','eng.glossaryNote':'어려운 용어에 표시된 부분을 탭하면 짧은 설명이 보여요.',
  'bench.tab.dyno':'출력 곡선','bench.tab.systems':'냉각 시스템','bench.tab.tune':'튜닝','bench.tab.cycle':'연소 사이클','bench.tab.data':'데이터','bench.tab.tests':'테스트',
  'bench.fullSweep':'전체 RPM 측정','bench.clearGraph':'그래프 지우기','bench.compare':'비교할 파워트레인','bench.warmNote':'따뜻한 정속 크랭크 스윕이고 실측 다이나모 데이터가 아니에요. 비교 대상은 기본 흡기를 쓰고, 중립 부하는 다이나모 브레이크로 걸어요. 차트를 탭하거나 RPM 슬라이더를 움직여 보세요.',
  'tests.benchmarks':'실차 성능 벤치마크',
  'tests.testCurrent':'현재 모델 테스트','tests.testAll':'전체 모델 테스트','tests.title':'물리 테스트 랩',
  'systems.note':'색은 시뮬레이션한 덩어리 금속 온도이고, 실린더별 센서나 CFD 측정값이 아니에요.',
  'term.tap':'탭해서 뜻 보기',
  'install.title':'ENGINE LAB 설치','install.choose':'오프라인 파일을 내려받거나 웹 앱으로 설치하세요.','install.download':'전체 오프라인 앱 내려받기 (.html) ↓',
  'install.downloadNote':'3D 엔진·물리·소리·계기·도구가 모두 들어 있는 파일 하나예요. 저장한 뒤 WebGL을 지원하는 브라우저로 열면 서버나 인터넷 없이 동작해요.',
  'install.installNow':'지금 웹 앱 설치','install.android':'Android: Chrome 메뉴 → 앱 설치 / 홈 화면에 추가.','install.windows':'Windows: Chrome·Edge 메뉴 → Engine Cutaway Lab 설치.',
  'install.releases':'Android APK / Windows EXE 릴리즈 ↗','install.releasesNote':'네이티브 패키지는 버전마다 빌드가 성공하면 GitHub Releases에 올라와요. Android 디버그 빌드와 서명 없는 Windows 실행 파일은 설치 경고가 뜰 수 있어요.',
  'install.close':'설치 창 닫기','install.downloads':'다운로드',
  'recovery.title':'Engine Lab을 다시 시작해 주세요','recovery.body':'시뮬레이터에 예상치 못한 오류가 생겼어요. 저장한 설정은 그대로 남아 있어요.','recovery.reload':'시뮬레이터 새로고침','recovery.refresh':'오프라인 파일 새로고침','recovery.details':'기술 정보',
  'spec.displacement':'배기량','spec.cylFuel':'기통·연료','spec.boreStroke':'보어 × 스트로크','spec.compression':'압축비','spec.ignition':'점화 방식','spec.revCeiling':'회전 한계','spec.transmission':'변속기',
  'spec.battery':'배터리','spec.motor':'전동 모터','spec.generator':'발전기','spec.motorTorque':'모터 토크','spec.ratioBasis':'비율 기준','spec.reduction':'감속비','spec.finalDrive':'최종 감속비','spec.overallOnly':'전체 비율만','spec.rotaryChambers':'로터리 챔버','spec.rotors':'로터',
  'turbo.boost':'부스트','turbo.shaft':'터보 축','turbo.power':'엔진 출력','turbo.limit':'부스트 한계','turbo.note':'대기압보다 높은 부스트 게이지예요. 터빈 속도와 출력은 시뮬레이션이고 실측 다이나모 값이 아니에요.',
  'hybrid.title':'하이브리드 에너지 흐름','hybrid.auto':'자동','hybrid.ev':'EV 전용','hybrid.charge':'충전','hybrid.motorMax':'모터 최대','hybrid.motorTorque':'모터 최대 토크','hybrid.genMax':'발전기 최대','hybrid.demand':'중립 벤치 모터 요구','hybrid.battery':'배터리 · {kwh} kWh','hybrid.standby':'대기','hybrid.discharging':'방전','hybrid.charging':'충전','hybrid.regen':'회생 +{kw} kW','hybrid.reset':'데모 배터리 65%로 초기화',
  'hybrid.state.ev':'EV','hybrid.state.hybrid':'하이브리드','hybrid.state.charge':'충전','hybrid.state.regen':'회생','hybrid.state.standby':'대기','hybrid.state.off':'꺼짐',
  'hybrid.hud.charging':'충전 +{kw} kW','hybrid.hud.discharging':'방전 −{kw} kW','hybrid.hud.aria':'하이브리드 {state} · 배터리 {soc}% · {flow}',
  'hybrid.band.low':'자동 {n}%','hybrid.band.target':'목표 {n}%','hybrid.band.ceiling':'상한 {n}%',
  'hybrid.autoNote':'자동 충전 유지: {low}% 아래로 떨어지면 정차 중에도 엔진이 켜져 {target}%까지 충전한 뒤 꺼지고, 충전·회생은 {ceiling}% 상한에서 멈춰요. 브레이크를 밟거나 발을 떼고 달리면 걸음 속도 이상에서 회생제동으로 에너지를 되찾아요.',
  'hybrid.desc.auto':'자동은 큰 힘이 필요하거나 충전이 낮을 때 엔진을 켜고, 엔진 여유 출력으로 배터리를 채우며, 가벼운 주행은 모터로 굴러가요.',
  'hybrid.desc.ev':'EV 전용은 내연기관을 끄고 배터리만으로 모터를 돌려요(배터리 보호 하한은 유지).',
  'hybrid.desc.charge':'충전 모드는 엔진으로 발전기를 돌려 수동 상한까지 배터리를 채우고 그 위로는 충전하지 않아요.',
  'hybrid.desc.note':'주행에서는 가속 페달을 쓰고, 요구 슬라이더는 중립 테스트 벤치용이에요. 모터·발전기 제원은 시뮬레이션 한계이고 제조사 사양이 아니에요.',
  'phase.stalled':'스톨','phase.off':'꺼짐','phase.cranking':'시동 거는 중','phase.running':'작동 중','phase.stopping':'멈추는 중','phase.standby':'오토 스톱 / 대기',
  'stroke.power':'폭발','stroke.exhaust':'배기','stroke.intake':'흡입','stroke.compression':'압축',
  'comb.peakPressure':'최고 압력','comb.burnDuration':'연소 기간','comb.rotaryNote':'왕켈 로터에는 왕복 챔버 기하가 적용되지 않아요.','comb.startNote':'시동을 걸면 모델링된 압력 사이클을 볼 수 있어요.','comb.pv':'압력 × 부피','comb.angle':'압력 × 크랭크 각',
  'comb.note':'슬라이더-크랭크 부피, 폴리트로픽 압축, 일정 시간 연소로 계산한 절대 압력이에요. BMEP·BSFC는 추정 제동 출력에서 계산해요. *노킹 위험은 상대 지수이고 확률이나 실측 노킹 센서 값이 아니에요.',
  'traction.title':'노면·접지','traction.normal':'정상','traction.gripLimited':'접지 한계','traction.cap':'접지 한계 힘','traction.slip':'슬립 지수','traction.abs':'ABS·브레이크 슬립','traction.clutchLock':'클러치 락업','traction.gearboxTemp':'변속기 온도','traction.gradeForce':'경사 힘',
  'traction.surface':'노면','traction.surface.dry':'마른 아스팔트','traction.surface.wet':'젖은 아스팔트','traction.surface.gravel':'자갈','traction.surface.ice':'빙판','traction.axle':'구동축','traction.axlePreset':'프리셋 ({layout})','traction.grade':'도로 경사','traction.tc':'트랙션 컨트롤','traction.regen':'회생',
  'traction.note':'축 하중 이동, 접지 한계, 도로 경사, 공기역학 다운포스, 브레이크 페이드(냉각 히스테리시스 포함)가 주행에 영향을 줘요. ABS는 요구 제동이 접지를 넘으면 제동력을 접지에 맞춰 조절하고, ABS를 끄면 바퀴가 잠기며 마찰이 낮아져요. 슬립은 요구 지수이고 바퀴 속도 전체를 푸는 모델이 아니에요.',
  'mon.horsepower':'출력','mon.torque':'토크','mon.rpm':'RPM','mon.throttle':'가속','mon.fuel':'연료','mon.oxygen':'산소','mon.intakeAir':'흡기 공기','mon.oilLoss':'오일 손실*','mon.reset':'누적 초기화','mon.crankshaft':'크랭크축','mon.accelerator':'가속 페달',
  'bench.livePeakHp':'현재 최고 출력','bench.livePeakTorque':'현재 최고 토크','bench.brakeLoad':'브레이크 부하','bench.noCompare':'비교 안 함','bench.compareInduction':'흡기 방식 비교','bench.dynamometerBrake':'다이나모 브레이크','bench.inspectRpm':'RPM 살펴보기',
  'bench.saveSetup':'설정 저장','bench.exportCsv':'CSV 내보내기','bench.dataNote':'설정은 이 기기에 저장돼요. CSV에는 최근 30초가 들어가요.','bench.oilLevel':'오일 레벨','bench.repairCool':'수리·냉각','bench.systems3d':'3D 시스템','bench.oilTemp':'오일 온도','bench.oilPressure':'오일 압력','bench.exhaust':'배기','bench.condition':'상태','bench.co2':'CO₂ 누적',
  'bench.efficiency':'효율','bench.cylPressure':'실린더 압력*','bench.fuelPressure':'연료 압력*','bench.timing':'점화 시점 오프셋','bench.valveTiming':'밸브 시점 오프셋','bench.mixture':'희박 혼합기 조정','bench.intercooler':'인터쿨러','bench.labels':'라벨','bench.reset':'초기화','bench.tuneNote':'*예시 추정치이고 압력 센서 측정값이 아니에요.',
  'cool.circuit':'냉각 회로','cool.marine':'선박 열교환기','cool.airRadial':'공랭 성형 엔진','cool.warming':'데워지는 중','cool.normal':'정상','cool.highTemp':'고온','cool.derating':'출력 제한','cool.shutdown':'과열 차단',
  'cool.fanControl':'팬 제어','cool.auto':'온도 자동 제어','cool.manual':'팬 속도 수동','cool.thermostat':'서모스탯','cool.autoShort':'자동','cool.closed':'닫힘 고장','cool.open':'열림 고장','cool.ambient':'외기 온도','cool.pumpEff':'냉각수 펌프 효율','cool.fanSpeedLimit':'팬 속도 한계','cool.fanSpeed':'팬 속도','cool.controls':'냉각 조절',
  'tests.note':'표준 무개조 파워트레인의 독립 냉간 시동 시나리오로 가속·타력·제동·냉각·에너지를 점검해요. 항공·선박 엔진은 고정 축 벤치에서 돌려요.',
  'vehicle.config':'차량 설정','vehicle.generic':'일반 엔진 랩','vehicle.spec':'차량 제원','vehicle.runTests':'성능 테스트 실행','vehicle.sources':'제원·모델 가정',
  'trans.title':'변속기','trans.gears':'단수','trans.gear':'단','trans.ratio':'변속비','trans.total':'총 감속비',
  'inspector.selected':'선택한 부품','inspector.note':'3D 화면의 부품을 탭하거나 여기서 부품을 골라요. 값은 모델 추정치예요.',
  'compare.button':'비교','compare.title':'두 파워트레인 비교','compare.sub':'출력·토크·가속·연비를 나란히 비교해요',
  'compare.a':'A · 현재','compare.b':'B · 비교 대상','compare.swap':'A·B 바꾸기','compare.close':'비교 닫기','compare.power':'출력','compare.torque':'토크',
  'compare.peakPower':'최고 출력','compare.peakTorque':'최고 토크','compare.accel':'가속','compare.fuel':'75 mph 연비','compare.topSpeed':'최고 속도 (모델)',
  'compare.noRoad':'도로 모델 없음 (엔진 벤치)','compare.delta':'차이 (B − A)','compare.calculating':'계산 중…','compare.rpm':'엔진 RPM',
  'compare.aCurve':'A 출력','compare.aTorque':'A 토크','compare.bCurve':'B 출력','compare.bTorque':'B 토크',
  'compare.note':'곡선은 따뜻한 정속 스윕이고, 가속·연비는 실제 솔버를 돌린 값이에요. 실측 다이나모 데이터가 아니며, 일반 엔진은 차량·연비 모델이 없어요.',
  'sound.title':'배기음','sound.preset.stock':'순정','sound.preset.sport':'스포츠','sound.preset.track':'트랙',
  'sound.pop':'팝앤뱅 강도','sound.balance':'배기음 ↔ 기계음 균형','sound.balanceLeft':'흡기·모터','sound.balanceRight':'배기',
  'sound.tuningNote':'프리셋이 합성 배기음의 밝기·음량·팝앤뱅 정도를 바꿔요. 녹음 파일은 쓰지 않아요.',
  'sound.room':'배기 공간감','sound.room.off':'꺼짐','sound.room.street':'거리','sound.room.tunnel':'터널','sound.room.dyno':'다이노 실내',
  'sound.boost':'음량 부스트','sound.characterNote':'지금 배기 성격: {name}. 두꺼운 펄스층·저역 바디·하울·오버런 럼블·팝을 실시간 합성해요 — 녹음 파일은 쓰지 않아요.',
  'sound.character.elantra-n':'I4 터보 · 크래클 팝앤뱅','sound.character.m340i':'I6 터보 · 매끄러운 메탈릭 하울','sound.character.mustang-gt':'V8 크로스플레인 · 묵직한 럼블·버블링','sound.character.chiron':'W16 쿼드터보 · 거대한 저음·웨스트게이트','sound.character.gt3-992':'플랫6 NA · 9,000 rpm 스크림','sound.character.g70-33t':'V6 트윈터보 · 중역 그로울','sound.character.prius-le':'하이브리드 · 조용한 순정',
  'sound.character.i4':'I4 · 균등 점화 그로울','sound.character.i6':'I6 · 부드러운 하울','sound.character.v8c':'V8 크로스플레인 · 럼블','sound.character.v8f':'V8 플랫플레인 · 날카로운 하울','sound.character.v6':'V6 · 넓은 그로울','sound.character.boxer6':'플랫6 · 고회전 스크림','sound.character.boxer4':'플랫4 · 버블','sound.character.w16':'W16 · 거대한 저음','sound.character.diesel':'디젤 · 묵직한 클랫터','sound.character.rotary':'로터리 · 링잉 라스프','sound.character.twoStroke':'2행정 · 얇은 링','sound.character.hybrid':'하이브리드 · 조용한 순정','sound.character.generic':'밸런스',
  'fault.button':'진단','fault.buttonAria':'고장·진단 창 열기','fault.title':'고장·진단','fault.sub':'고장을 일으켜 엔진 반응을 확인해요','fault.close':'고장 창 닫기','fault.resetAll':'모두 정상으로',
  'fault.status.ok':'정상','fault.status.active':'고장 있음','fault.status.limp':'출력 제한(림프)','fault.badge.aria':'진단: {status} {value}',
  'fault.intensity':'강도','fault.toggleOn':'켜기','fault.toggleOff':'끄기','fault.active.title':'현재 활성 고장','fault.active.none':'활성 고장이 없어요 — 모두 정상이에요.',
  'fault.loss':'예상 출력 손실','fault.summary':'{n}개 활성 · 예상 출력 −{loss}%','fault.limpNote':'온도가 보호 임계값을 넘어 출력 제한(림프 모드)이 걸렸어요.','fault.tempNow':'현재 온도: {temp}°C',
  'fault.section':'고장·진단','fault.sectionNote':'순수 모델: 각 고장은 물리 솔버 안에서 토크·부스트·냉각을 바꿔요. 0%는 정상 엔진과 똑같아요.','fault.simpleNote':'켜기를 누르면 고장이 생기고, 가속 페달을 밟아 엔진 반응을 볼 수 있어요.',
  'fault.symptom':'증상','fault.cause':'원인','fault.misfire':'실화','fault.boostLeak':'부스트 리크','fault.overheat':'과열 · 냉각 계통 고장',
  'fault.misfire.symptom':'토크 맥동, RPM 흔들림, 출력 저하, 불규칙한 배기 팝이 생겨요.','fault.misfire.cause':'실린더 점화가 누락되어 그 폭발 펄스가 사라져요.',
  'fault.boostLeak.symptom':'부스트가 목표에 못 미치고 중·고속 출력이 줄며 새는 공기 소리가 나요.','fault.boostLeak.cause':'과급된 흡기 공기가 흡기 밸브 전에 빠져나가요(호스·인터쿨러·개스킷 누설).',
  'fault.boostLeak.na':'자연흡기(NA) 엔진에는 부스트가 없어 이 고장은 비활성이에요.','fault.overheat.symptom':'냉각수 온도가 빠르게 오르고 노킹 위험이 커지며, 임계값을 넘으면 출력이 제한(림프 모드)돼요.','fault.overheat.cause':'열 배출이 나빠진 상태예요(라디에이터 팬·펌프·냉각 경로 고장).',
  'fault.proNote':'전문가 보기: 각 슬라이더를 0%(정상)~100%로 조절해요.',
  'compare.tab.compare':'비교','compare.tab.drag':'드래그 대결','compare.tabsAria':'비교 모드',
  'drag.title':'드래그 대결','drag.sub':'시뮬레이션 0→100 km/h · 400 m(¼마일) 대결','drag.a':'A · 1레인','drag.b':'B · 2레인','drag.swap':'A·B 차선 바꾸기',
  'drag.notice':'드래그 대결은 도로 모델이 있는 실차만 가능해요. 일반 엔진은 선택할 수 없어요.','drag.calculating':'솔버 계산 중…','drag.start':'출발','drag.restart':'다시 달리기',
  'drag.readyTitle':'출발을 누르면 두 차가 동시에 달려요','drag.laneA':'1레인 A','drag.laneB':'2레인 B','drag.speed':'속도','drag.distance':'거리','drag.progress':'400 m 중 {p}%',
  'drag.metric.0to100':'0→100 km/h','drag.metric.0to60':'0→60 mph','drag.metric.quarter':'400 m (¼마일)','drag.metric.trap':'종속도','drag.metric.delta':'Δ (B − A)','drag.metric':'항목',
  'drag.winner':'{name} 승리!','drag.tie':'무승부!','drag.deltaTime':'승부차','drag.deltaTimeValue':'Δ {s}초','drag.deltaTrap':'종속도 차이','drag.deltaTrapValue':'Δ {v} km/h','drag.deltaZeroTo100':'0→100 차이','drag.finished':'결승선 통과!','drag.finishTime':'{s}초',
  'drag.note':'주행 모드와 같은 100 Hz 솔버로 정지 상태에서 전개 스로틀 출발한 기록이에요(90°C 웜업, 예열된 론치, 롤아웃 공제 없음). 종속도는 마지막 20.1 m 구간 평균 속도예요. 실측 서킷 기록이 아닌 모델 추정치예요.',
  'drag.pickTitle':'실차 두 대 고르기',
  'status.quiet':'정상','status.quietAria':'엔진 상태: 정상. 누르면 전체 항목을 보여줘요.','status.allAria':'전체 상태 보기','status.details':'전체 상태','status.popTitle':'엔진 상태',
  'more.title':'메뉴','more.sub':'모드·언어·안내·설정','more.close':'메뉴 닫기','more.mode.proSub':'모든 슬라이더·시험·데이터','more.mode.simpleSub':'운전에만 집중','more.helpSub':'3단계 빠른 사용법','more.settingsSub':'품질·음량·배기음·화면 폭','more.versionNote':'오프라인 지원',
  'engine.chipAria':'차량·엔진 선택 — 현재: {name}','engine.next':'다음 차량','engine.nextAria':'다음 차량으로 한 번에 바꾸기','gear.chipAria':'기어 {gear} — 기어 선택 열기','gear.popoverAria':'기어 선택',
  'lab.button':'실험','lab.aria':'실험: 단면·비교·드래그·고장','lab.title':'실험실','lab.sub':'단면 · 비교 · 드래그 · 고장','lab.close':'실험실 닫기','lab.tabsAria':'실험실 항목','lab.tab.cutaway':'단면','lab.tab.compare':'비교','lab.tab.drag':'드래그','lab.tab.fault':'고장','lab.faultDot':'고장 진행 중',
  'cutaway.note':'재생 속도·일시정지·15° 스텝·분해·자동 회전·하우징 투명도는 3D 화면에 바로 적용돼요.',
  'part.title':'부품','part.sub':'다른 부품 칩을 누르면 바로 바뀌어요','part.close':'부품 정보 닫기',
  'common.resetTotals':'누적 초기화',
 }
};

export function translate(lang,key,params){
 const table=STRINGS[normalizeLang(lang)]||STRINGS.en;
 let str=table[key]??STRINGS.en[key]??key;
 if(params)str=str.replace(/\{(\w+)\}/g,(_,name)=>params[name]??'');
 return str;
}

const clamp01=n=>Math.max(0,Math.min(1,Number.isFinite(+n)?+n:0));

// Turn live solver telemetry into five glanceable status badges.
// severity: ok | warn | danger | active | idle | na
export function statusBadges(state){
 const {spec={},bench={},power={},turbo={},vehicle={},boostLimit=0}=state||{};
 const thermal=bench.thermal||{},air=spec.coolingType==='air';
 const rawTemp=air?(thermal.blockTemp??bench.coolant):bench.coolant;
 const temp=Number.isFinite(rawTemp)?rawTemp:0;
 const warnT=air?180:110,dangerT=air?205:125,shutdown=!!thermal.shutdown;
 const tempSev=shutdown||temp>=dangerT?'danger':temp>=warnT?'warn':'ok';
 const tempStatus=shutdown?'badge.temp.shutdown':temp>=dangerT?'badge.temp.overheat':temp>=warnT?'badge.temp.hot':'badge.temp.ok';

 const knockNA=spec.fuel==='Diesel'||!!spec.rotary;
 const knock=knockNA?null:clamp01(bench.knock);
 const knockSev=knock==null?'na':knock>=.8?'danger':knock>=.55?'warn':'ok';
 const knockStatus=knock==null?'badge.knock.na':knock>=.8?'badge.knock.high':knock>=.55?'badge.knock.rising':'badge.knock.low';

 const fuelCut=!!power.fuelCut;
 const fuelSev=fuelCut?'warn':'ok';
 const fuelStatus=fuelCut?'badge.fuelCut.cut':'badge.fuelCut.flow';

 const fade=clamp01(vehicle.brakeFade);
 const fadeSev=fade>=.6?'danger':fade>=.25?'warn':'ok';
 const fadeStatus=fade>=.6?'badge.fade.hot':fade>=.25?'badge.fade.fading':'badge.fade.ok';

 const boost=Math.max(0,Number(turbo.boost)||0),limit=Math.max(.1,Number(boostLimit)||1),boostPct=clamp01(boost/limit);
 const boostSev=power.combustion&&boost>.05?'active':'idle';
 const boostStatus=boost<=.05?'badge.boost.idle':boostPct>=.85?'badge.boost.high':boostPct>=.3?'badge.boost.spool':'badge.boost.low';

 return [
  {id:'temp',term:'thermal',labelKey:'badge.temp',statusKey:tempStatus,sev:tempSev,value:Math.round(temp)+'°C',pct:clamp01(temp/(dangerT+15))},
  {id:'knock',term:'knock',labelKey:'badge.knock',statusKey:knockStatus,sev:knockSev,value:knock==null?'—':Math.round(knock*100)+'%',pct:knock??0},
  {id:'fuelCut',term:'fuelcut',labelKey:'badge.fuelCut',statusKey:fuelStatus,sev:fuelSev,value:fuelCut?'':'',pct:fuelCut?1:0},
  {id:'brakeFade',term:'fade',labelKey:'badge.brakeFade',statusKey:fadeStatus,sev:fadeSev,value:Math.round(fade*100)+'%',pct:fade},
  {id:'boost',term:'boost',labelKey:'badge.boost',statusKey:boostStatus,sev:boostSev,value:boost.toFixed(2)+' bar',pct:boostPct},
 ];
}

export function quickTips(lang){
 return [1,2,3,4].map(i=>translate(lang,'tips.'+i));
}

// v3.7.0: the cluster footer stays quiet while everything is normal/active-nothing.
// Only warn/danger (and active boost) badges are surfaced; the rest fold into a popover.
export function statusSummary(badges=[]){
 const list=Array.isArray(badges)?badges.filter(Boolean):[];
 const isProblem=b=>b.sev==='warn'||b.sev==='danger';
 const isActive=b=>b.sev==='active';
 const problems=list.filter(isProblem),active=list.filter(isActive);
 const visible=list.filter(b=>isProblem(b)||isActive(b));
 return {quiet:visible.length===0,visible,problems,active,all:list};
}

// v3.7.0: pressing Start (ignition on) also starts engine audio unless the user has
// explicitly muted sound. One tap then gives both ignition and exhaust sound.
export function shouldStartAudioOnIgnition({ignition=false,sound=false,userMuted=false}={}){
 return !!ignition&&!sound&&!userMuted;
}
