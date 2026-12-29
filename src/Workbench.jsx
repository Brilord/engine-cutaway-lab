import React,{useEffect,useRef,useState} from 'react';
import {ENGINES,STROKES,CYCLE,pulsesPerSecond} from './core/engine/engine.js';
import {engineTitle,consumption,getSpec} from './core/sim/consumption.js';
import {Icon,SpecPanel,TurboControls,CustomBuilder,HybridPanel,Accelerator} from './EngineControls.jsx';
import {DrivePanel,BrakePedal,ShiftPaddles,GearSelector} from './DriveControls.jsx';
import {Monitor} from './Monitor.jsx';
import {BenchPanel} from './BenchPanel.jsx';
import {VehicleProfilePanel} from './VehicleProfilePanel.jsx';
import {PhysicsTestsPanel} from './PhysicsTestsPanel.jsx';
import {CombustionPanel} from './CombustionPanel.jsx';
import {cylinderPressure} from './core/engine/combustion.js';
import {EngineStage} from './EngineStage.jsx';
import {Showroom} from './Showroom.jsx';
import {ComponentInspector} from './ComponentInspector.jsx';
import {useUi,Term,Glossary} from './UiContext.jsx';
import {FaultSection} from './FaultDiagnostics.jsx';
import {LabDialog,LAB_TABS} from './LabDialog.jsx';
import {PartSheet} from './PartSheet.jsx';
import {MoreDialog} from './MoreDialog.jsx';
import {InstallDialog} from './InstallControl.jsx';
import {nextStockVehicleId,vehicleChipName,engineChipName} from './core/data/powertrainCatalog.js';
import {diagnoseFaults} from './core/engine/faults.js';
import {closeOnBackdropClick} from './dialogUtils.js';

export const WORKSPACES=[['drive','ws.drive','car'],['engine','ws.engine','wrench'],['dyno','ws.dyno','gauge'],['tests','ws.tests','check'],['systems','ws.systems','thermo']];
const getSetting=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const saveSetting=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const benchProps=lab=>({engine:lab.engine,spec:lab.spec,bench:lab.bench,tune:lab.tune,setTune:lab.setTune,type:lab.turboType,limit:lab.boostLimit,history:lab.history,onRepair:lab.repairBench,onLoad:lab.loadSetup});
function Section({title,children,open=false}){return <details className="workSection" open={open||undefined}><summary>{title}</summary><div className="sectionBody">{children}</div></details>;}
function LiveTelemetry({lab}){return <Monitor power={lab.power} rates={lab.paused?consumption(lab.engine,{combustion:false},0):lab.rates} meter={lab.meter} throttle={lab.throttle} history={lab.history} bench={lab.bench} output={lab.output} turbo={lab.turbo} turboType={lab.turboType} spec={lab.spec} hybrid={lab.engine.hybrid} paused={lab.paused} onReset={lab.resetMeter}/>;}
function RevControl({lab}){const {t}=useUi();return <label className="benchRange">{t('drive.revCeiling')} <b>{Math.min(lab.targetRPM,lab.spec.maxRPM).toLocaleString()} RPM</b><input aria-label="Rev ceiling" type="range" min={lab.spec.idleRPM} max={lab.spec.maxRPM} step={lab.spec.maxRPM<2000?25:50} value={Math.min(lab.targetRPM,lab.spec.maxRPM)} onChange={e=>lab.setTargetRPM(+e.target.value)}/></label>;}
function CutawayControls({lab}){const {t}=useUi();return <><div className="consoleGrid"><label>{t('eng.playback')}<select aria-label="Visual playback" value={lab.speed} onChange={e=>lab.setSpeed(+e.target.value)}>{[[1,'eng.speed.real'],[.25,'eng.speed.4'],[.1,'eng.speed.10'],[.025,'eng.speed.40'],[.01,'eng.speed.100']].map(([v,k])=><option key={v} value={v}>{t(k)}</option>)}</select></label><label>{t('eng.inspectCyl')}<select aria-label="Inspect cylinder" value={lab.focus} onChange={e=>lab.inspectPart({part:lab.engine.rotary?'rotor':'piston',cylinder:+e.target.value},true)}>{lab.states.map(c=><option key={c.number} value={c.number}>{lab.engine.rotary?'Rotor':'Cylinder'} {c.number}</option>)}</select></label></div><label className="benchRange">{t('eng.housing')} <b>{Math.round(lab.opacity*100)}%</b><input type="range" min="0" max=".8" step=".01" value={lab.opacity} onChange={e=>lab.setOpacity(+e.target.value)}/></label><div className="consoleButtons"><button onClick={()=>lab.scene.current?.resetCamera()}>{t('eng.resetCamera')}</button><button aria-pressed={lab.autoRotate} className={lab.autoRotate?'selected':''} onClick={()=>lab.setAutoRotate(!lab.autoRotate)}>{t('eng.orbit')}</button><button aria-pressed={lab.exploded} className={lab.exploded?'selected':''} onClick={()=>lab.setExploded(!lab.exploded)}>{lab.exploded?t('eng.assemble'):t('eng.explode')}</button><button onClick={lab.step}>{t('eng.step')}</button></div></>;}
function CycleTimeline({lab}){const {t}=useUi();return <><div className="legend">{STROKES.map(s=><span key={s.name}><i style={{background:s.color}}/>{t('stroke.'+s.name.toLowerCase())}</span>)}</div><p className="consoleNote">{t('eng.firingOrder',{order:lab.engine.order.join(' – ')})}</p><div className="mobileCycle workCycle">{lab.states.map(s=><button key={s.number} onClick={()=>lab.inspectPart({part:lab.engine.rotary?'rotor':'piston',cylinder:s.number},true)} className={lab.focus===s.number?'selected':''}><span>{lab.engine.rotary?'ROTOR':'CYL'} {s.number}</span><b style={{color:lab.power.combustion?STROKES[s.stroke].color:'#a1acb8'}}>{lab.power.combustion?t('stroke.'+STROKES[s.stroke].name.toLowerCase()):t('phase.off')}{!lab.spec.rotary?' · '+cylinderPressure(lab.spec,s.phase,lab.bench.cycle).toFixed(1)+' bar':''}</b><div className="track">{STROKES.map((st,i)=><div key={st.name} style={{background:st.color,...(lab.engine.twoStroke?{flex:[125,35,75,125][i]}:{})}}/>)}<i style={{left:s.phase/CYCLE*100+'%'}}/></div></button>)}</div><CombustionPanel spec={lab.spec} bench={lab.bench}/></>;}
function Engineering({lab}){const {t}=useUi();return <><ComponentInspector lab={lab}/><Section title={t('eng.cutaway')} open><CutawayControls lab={lab}/></Section><Section title={t('eng.combustion')} open><CycleTimeline lab={lab}/></Section><Section title={t('eng.spec')}><SpecPanel engine={lab.engine}/><p className="description">{lab.engine.description}</p></Section>{!lab.selectedVehicle&&<Section title={t('eng.builder')}><CustomBuilder key={lab.engine.id+JSON.stringify(lab.custom)} engine={lab.engine} onApply={lab.setCustom} onReset={()=>lab.setCustom(null)}/></Section>}<Section title={t('eng.induction')}><RevControl lab={lab}/>{lab.selectedVehicle?<p className="consoleNote">{t('eng.stockInduction',{type:lab.turboType,limit:lab.boostLimit.toFixed(2)})}</p>:<TurboControls type={lab.turboType} setType={lab.setTurboType} limit={lab.boostLimit} setLimit={lab.setBoostLimit} turbo={lab.turbo} output={lab.output}/>}</Section><Glossary/></>;}
function DriveWorkspace({lab}){const {t}=useUi();return <><div className="driveHeadline"><span>{lab.spec.vehicleProfile?t('drive.headline.road'):lab.engine.radial||lab.engine.id==='marine100'?t('drive.headline.bench'):t('drive.headline.rep')}</span><b>{lab.vehicle.acceleration.toFixed(1)} m/s²</b></div><LiveTelemetry lab={lab}/>{lab.engine.hybrid&&<HybridPanel profile={lab.spec.hybridProfile} power={lab.power} mode={lab.mode} setMode={lab.setMode} load={lab.load} setLoad={lab.setLoad} resetBattery={lab.resetBattery}/>}<Section title={t('fault.section')} open><FaultSection lab={lab}/></Section><Section title={t('drive.section')} open>{lab.selectedVehicle&&<><label className="benchRange">{t('drive.mass')} <b>{Math.round(lab.tune.payloadKg||0)} kg</b><input aria-label="Driver and cargo mass" type="range" min="0" max="500" step="5" disabled={lab.vehicle.speed>.1} value={lab.tune.payloadKg||0} onChange={e=>lab.setTune(t=>({...t,payloadKg:+e.target.value}))}/></label>{lab.selectedVehicle.aeroModes&&<label className="label">{t('drive.aero')}<select aria-label="Aero and speed mode" disabled={lab.vehicle.speed>.1} value={lab.tune.aeroMode||'top'} onChange={e=>lab.setTune(t=>({...t,aeroMode:e.target.value}))}>{Object.entries(lab.selectedVehicle.aeroModes).map(([id,m])=><option key={id} value={id}>{m.label}</option>)}</select></label>}</>}<DrivePanel lab={lab}/><RevControl lab={lab}/></Section><p className="consoleNote">{t('drive.keyboard')}</p></>;}
function TestingWorkspace({lab}){const {t}=useUi();return <><PhysicsTestsPanel key={lab.selectedVehicle?.id||lab.engine.id} engine={lab.engine}/>{lab.selectedVehicle&&<Section title={t('tests.benchmarks')} open><VehicleProfilePanel lab={lab} hideSelection/></Section>}</>;}
function SystemsWorkspace({lab}){const {t}=useUi();return <><button className={'thermalToggle '+(lab.heatMap?'selected':'')} onClick={()=>lab.setHeatMap(!lab.heatMap)} aria-pressed={lab.heatMap}><Icon name="thermo"/><span>{t('stage.heat.overlay')}</span><b>{lab.heatMap?'ON':'OFF'}</b></button><p className="consoleNote">{t('systems.note')}</p><BenchPanel {...benchProps(lab)} initialPage="systems" pages={['systems']}/></>;}

// Bottom engine chip: one tap opens the picker, the ⇄ half switches to the next
// stock vehicle in one tap.
function EngineChip({lab,onOpen}){
 const {t}=useUi();
 const name=lab.selectedVehicle?vehicleChipName(lab.selectedVehicle):engineChipName(lab.engine);
 const full=lab.selectedVehicle?.name||engineTitle(lab.engine);
 const next=()=>{const id=nextStockVehicleId(lab.selectedVehicle?.id||null);if(!lab.selectedVehicle||lab.selectedVehicle.id!==id)lab.selectVehicle(id);};
 return <div className="engineChip" role="group" aria-label={t('engine.chipAria',{name:full})}>
  <button type="button" className="engineChipMain" onClick={onOpen} aria-label={t('engine.chipAria',{name:full})} aria-haspopup="dialog"><Icon name={lab.selectedVehicle?'car':'engine'}/><span className="engineChipName">{name}</span><span className="engineChipCaret" aria-hidden="true">⌄</span></button>
  <button type="button" className="engineChipNext" onClick={next} aria-label={t('engine.nextAria')} title={t('engine.next')}><Icon name="switch"/></button>
 </div>;
}
function SoundToggle({lab,className=''}){const {t}=useUi();return <button type="button" className={'quickToggle soundToggle '+(lab.sound?'selected ':'')+className} aria-pressed={lab.sound} aria-label={lab.sound?t('header.sound.ariaOn'):t('header.sound.ariaOff')} title={t('header.sound')} onClick={lab.toggleAudio}><Icon name={lab.sound?'sound':'mute'}/><span className="quickLabel">{lab.sound?t('header.sound.on'):t('header.sound.off')}</span></button>;}
function MobileGear({lab,open,setOpen}){
 const {t}=useUi();const benchOnly=lab.engine.radial||lab.engine.id==='marine100',manual=lab.selector==='M'&&!benchOnly;
 const label=manual?'M'+lab.vehicle.gear:lab.selector;
 return <div className="mobileGear">
  <button type="button" className="gearChip" aria-label={t('gear.chipAria',{gear:label})} aria-expanded={open} aria-haspopup="true" onClick={()=>setOpen(!open)}><b>{label}</b><span aria-hidden="true">⌄</span></button>
  {manual&&<ShiftPaddles onShift={lab.shiftManual} disabled={lab.paused}/>}
  {open&&<div className="gearPopover" role="group" aria-label={t('gear.popoverAria')}><GearSelector selector={lab.selector} vehicle={lab.vehicle} onChange={g=>{lab.changeSelector(g);setOpen(false);}} benchOnly={benchOnly}/></div>}
 </div>;
}
function ModeButtons({active,onSelect,compact=false}){const {t}=useUi();return WORKSPACES.map(([key,titleKey,icon])=><button type="button" key={key} className={active===key?'selected':''} onClick={()=>onSelect(key)} aria-label={t(titleKey)} aria-pressed={active===key}><Icon name={icon}/><span>{compact&&key==='engine'?t('ws.engine.compact'):t(titleKey)}</span></button>);}
function Preferences({lab,dialog,inspectorWidth,setInspectorWidth}){
 const {t,showTips}=useUi();
 return <dialog ref={dialog} className="workDialog settingsDialog" aria-label={t('header.settings')} onClick={closeOnBackdropClick}><div className="dialogHead"><div><h2>{t('settings.title')}</h2><p>{t('settings.sub')}</p></div><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('settings.close')}>×</button></div><label className="label">{t('settings.quality')}<select value={lab.quality} onChange={e=>lab.setQuality(e.target.value)}><option value="high">{t('settings.quality.high')}</option><option value="adaptive">{t('settings.quality.adaptive')}</option><option value="eco">{t('settings.quality.eco')}</option></select></label><p className="description">{t('settings.quality.note')}</p><label className="label">{t('settings.fx')}<select aria-label={t('settings.fx')} value={lab.fxMode||'enhanced'} onChange={e=>lab.setFxMode(e.target.value)}><option value="enhanced">{t('settings.fx.enhanced')}</option><option value="basic">{t('settings.fx.basic')}</option></select></label><p className="description">{t('settings.fx.note')}</p><div className="audioRow"><button type="button" aria-pressed={lab.sound} className={lab.sound?'selected':''} onClick={lab.toggleAudio}>{lab.sound?t('settings.sound'):t('settings.soundOff')}</button><label>{t('settings.volume',{n:Math.round(lab.volume*100)})}<input aria-label={t('settings.volumeAria')} type="range" min="0" max="1" step=".05" value={lab.volume} onChange={e=>lab.setVolume(+e.target.value)}/></label></div>{lab.audioError&&<p className="consoleNote">{lab.audioError}</p>}<p className="consoleNote">{t('settings.audioNote')}</p><div className="audioRow"><button type="button" aria-pressed={lab.hapticsOn} className={lab.hapticsOn?'selected':''} aria-label={t('settings.haptics')} onClick={()=>lab.setHaptics(!lab.hapticsOn)}>{lab.hapticsOn?t('settings.hapticsOn'):t('settings.hapticsOff')}</button></div><p className="consoleNote">{t('settings.hapticsNote')}</p><div className="exhaustTuning"><div className="panelTitle"><span>{t('sound.title')}</span><span>{t('sound.preset.'+lab.exhaustPreset)}</span></div><div className="consoleButtons">{['stock','sport','track'].map(p=><button key={p} type="button" className={lab.exhaustPreset===p?'selected':''} aria-pressed={lab.exhaustPreset===p} onClick={()=>lab.setExhaustPreset(p)}>{t('sound.preset.'+p)}</button>)}</div><label className="benchRange">{t('sound.pop')} <b>{Math.round(lab.popIntensity*100)}%</b><input aria-label={t('sound.pop')} type="range" min="0" max="1" step=".05" value={lab.popIntensity} onChange={e=>lab.setPopIntensity(+e.target.value)}/></label><label className="benchRange">{t('sound.balance')} <b>{Math.round(lab.balance*100)}%</b><input aria-label={t('sound.balance')} type="range" min="0" max="1" step=".05" value={lab.balance} onChange={e=>lab.setBalance(+e.target.value)}/></label><div className="balanceEnds"><span>{t('sound.balanceLeft')}</span><span>{t('sound.balanceRight')}</span></div><label className="label">{t('sound.room')}<select aria-label={t('sound.room')} value={lab.exhaustRoom} onChange={e=>lab.setExhaustRoom(e.target.value)}>{['off','street','tunnel','dyno'].map(r=><option key={r} value={r}>{t('sound.room.'+r)}</option>)}</select></label><label className="benchRange">{t('sound.boost')} <b>{Math.round(lab.exhaustBoost*100)}%</b><input aria-label={t('sound.boost')} type="range" min="1" max="2" step=".05" value={lab.exhaustBoost} onChange={e=>lab.setExhaustBoost(+e.target.value)}/></label><p className="consoleNote">{t('sound.characterNote',{name:t('sound.character.'+(lab.exhaustCharacterId||'generic'))})}</p><p className="consoleNote">{t('sound.tuningNote')}</p></div><button type="button" className="wide" onClick={()=>{dialog.current?.close();showTips();}}>{t('tips.show')}</button><label className="benchRange desktopWidthRow">{t('settings.width',{n:inspectorWidth})}<input type="range" min="300" max="510" step="10" value={inspectorWidth} onChange={e=>setInspectorWidth(+e.target.value)}/></label><button type="button" className="wide resetDefaults" onClick={()=>{setInspectorWidth(370);lab.resetQuality?.();}}>{t('settings.reset')}</button><p className="consoleNote">{t('settings.note')}</p></dialog>;
}

export function Workbench({lab}){
 const {t,mode,simple,showTips}=useUi();
 const [collapsed,setCollapsed]=useState(()=>window.matchMedia('(max-width: 900px)').matches),[inspectorWidth,setInspectorWidth]=useState(()=>clamp(Number(getSetting('engine-lab-panel-width',370))||370,300,510));
 const [pickerSession,setPickerSession]=useState(0);
 const [labSession,setLabSession]=useState(0),[labTab,setLabTab]=useState('cutaway'),[gearOpen,setGearOpen]=useState(false);
 const garage=useRef(null),settings=useRef(null),panel=useRef(null),drag=useRef(null),labDialog=useRef(null),more=useRef(null),partDialog=useRef(null),install=useRef(null);
 const page=WORKSPACES.some(x=>x[0]===lab.tab)?lab.tab:'drive';
 const openMode=key=>{lab.setTab(key);setCollapsed(false);if(panel.current)panel.current.scrollTop=0;};
 useEffect(()=>{saveSetting('engine-lab-panel-width',inspectorWidth);},[inspectorWidth]);
 useEffect(()=>{if(panel.current)panel.current.scrollTop=0;},[page]);
 useEffect(()=>{const key=e=>{if(document.querySelector('dialog[open]')||e.target?.closest?.('input,select,textarea,[contenteditable]')||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key.toLowerCase()==='e'&&!e.repeat){e.preventDefault();lab.releaseThrottle();lab.releaseBrake();setPickerSession(n=>n+1);garage.current?.showModal();return;}if(!simple&&/^[1-5]$/.test(e.key)){e.preventDefault();lab.setTab(WORKSPACES[Number(e.key)-1][0]);setCollapsed(false);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[lab.setTab,simple]);
 // Simple mode: tapping a part in 3D opens the component sheet.
 useEffect(()=>{if(!simple||!lab.inspection)return;const d=partDialog.current;if(!d||d.open)return;if(document.querySelector('dialog[open]'))return;d.showModal();},[simple,lab.inspection]);
 const showDialog=ref=>{setGearOpen(false);lab.releaseThrottle();lab.releaseBrake();ref.current?.showModal();};
 const openPicker=()=>{setGearOpen(false);setPickerSession(n=>n+1);showDialog(garage);};
 const openLab=tab=>{setGearOpen(false);lab.releaseThrottle();lab.releaseBrake();if(tab&&LAB_TABS.includes(tab))setLabTab(tab);setLabSession(n=>n+1);labDialog.current?.showModal();};
 const openSettings=()=>showDialog(settings);
 const openInstall=()=>showDialog(install);
 const chooseVehicle=id=>{if(lab.selectedVehicle?.id!==id)lab.selectVehicle(id);garage.current?.close();};
 const chooseEngine=id=>{if(lab.selectedVehicle||lab.id!==id)lab.setId(id);garage.current?.close();};
 const startResize=e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,width:inspectorWidth};};
 const moveResize=e=>{if(drag.current)setInspectorWidth(clamp(Math.round((drag.current.width+drag.current.x-e.clientX)/5)*5,300,510));};
 const endResize=()=>{drag.current=null;};
 const panelOpen=!simple&&!collapsed;
 const faultActive=diagnoseFaults({faults:lab.faults,spec:lab.spec,bench:lab.bench,turbo:lab.turbo,power:lab.power,boostLimit:lab.boostLimit,turboType:lab.turboType}).count>0;
 const benchOnly=lab.engine.radial||lab.engine.id==='marine100';
 return <main className="engineApp workbench" data-tab={page} data-mode={mode} data-quality={lab.quality} data-collapsed={simple?true:collapsed} style={{'--inspector-width':inspectorWidth+'px'}}>
  <header className="workHeader"><div className="brand"><div className="brandMark"><Icon name="engine"/></div><div><h1><span className="brandFull">Engine Cutaway </span><span className="brandCompact">Engine </span><em>Lab</em></h1></div></div><div className="workHeaderActions"><button type="button" className="moreButton" aria-label={t('more.title')} title={t('more.title')} aria-haspopup="dialog" onClick={()=>showDialog(more)}><Icon name="dots"/></button></div></header>
  <div className={'workArea'+(simple?' simpleArea':'')}>
   {!simple&&<nav className="modeRail" aria-label="Operating modes"><ModeButtons active={page} onSelect={openMode}/><button className="railToggle" aria-label={collapsed?t('ws.expandPanel'):t('ws.collapsePanel')} onClick={()=>setCollapsed(v=>!v)}><Icon name={collapsed?'panelOpen':'panelClose'}/><span>{collapsed?t('ws.expand'):t('ws.hide')}</span></button></nav>}
   <div className="workStage"><EngineStage lab={{...lab,selectTab:openMode}} onInspector={()=>openMode('engine')} onExpand={()=>setCollapsed(v=>!v)} collapsed={collapsed} onFault={()=>openLab('fault')}/></div>
   {panelOpen&&<><div className="panelResize" role="separator" aria-label="Resize inspector" aria-orientation="vertical" aria-valuemin={300} aria-valuemax={510} aria-valuenow={inspectorWidth} tabIndex={0} onPointerDown={startResize} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={endResize} onLostPointerCapture={endResize} onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setInspectorWidth(v=>clamp(v+(e.key==='ArrowLeft'?10:-10),300,510));}}}/><section className="workspacePanel" aria-label={t('ws.panelAria',{name:t('ws.'+page)})}><div className="workspaceHeading"><div><h2>{t('ws.'+page)}</h2><small>{t('ws.sub.'+page)}</small></div><button onClick={()=>setCollapsed(true)} aria-label={t('ws.collapsePanel')}><Icon name="panelClose"/></button></div><div className="workspaceContent" ref={panel}>
   {page==='drive'&&<DriveWorkspace lab={lab}/>}
   {page==='engine'&&<Engineering lab={lab}/>}
   {page==='dyno'&&<BenchPanel key={lab.selectedVehicle?.id||lab.engine.id} {...benchProps(lab)} initialPage="dyno" pages={['dyno','tune','data']}/>}
   {page==='tests'&&<TestingWorkspace lab={lab}/>}
   {page==='systems'&&<SystemsWorkspace lab={lab}/>}
   </div></section></>}
  </div>
  <nav className="cockpitBar" aria-label="Engine controls">
   <div className="desktopStatus"><span className={lab.power.combustion?'statusDot running':'statusDot'}/><span>{lab.paused?t('cockpit.paused'):lab.power.combustion?t('cockpit.running'):t('cockpit.off')}</span><small>{t('cockpit.educational')}</small></div>
   <div className="cockpitCore">
    <EngineChip lab={lab} onOpen={openPicker}/>
    <button type="button" className={'taskIgnition '+(lab.ignition?'ignitionOn':'')} onClick={lab.toggleIgnition} aria-pressed={lab.ignition}><Icon name="power"/><span className="ignitionLong">{lab.ignition?t('cockpit.stopEngine'):t('cockpit.startEngine')}</span><span className="ignitionShort">{lab.ignition?t('cockpit.stop'):t('cockpit.start')}</span></button>
    <SoundToggle lab={lab}/>
    <button type="button" className={'quickToggle labButton'+(faultActive?' hasFault':'')} onClick={()=>openLab()} aria-label={t('lab.aria')} title={t('lab.button')} aria-haspopup="dialog"><Icon name="flask"/><span className="quickLabel">{t('lab.button')}</span>{faultActive&&<i className="labFaultDot" aria-hidden="true"/>}</button>
   </div>
   <div className="cockpitDrive">
    <div className="desktopGear"><GearSelector selector={lab.selector} vehicle={lab.vehicle} onChange={lab.changeSelector} benchOnly={benchOnly}/>{lab.selector==='M'&&!benchOnly&&<ShiftPaddles onShift={lab.shiftManual} disabled={lab.paused}/>}</div>
    <MobileGear lab={lab} open={gearOpen} setOpen={setGearOpen}/>
    <BrakePedal value={lab.brake} onChange={lab.changeBrake} onRelease={lab.releaseBrake} disabled={lab.paused}/>
    <Accelerator compact value={lab.throttle} onChange={lab.changeThrottle} onPress={lab.pressAccelerator} onDrag={lab.dragAccelerator} onRelease={lab.releaseAccelerator} onCancel={lab.releaseThrottle} disabled={!lab.ignition||lab.paused}/>
   </div>
   <div className="cockpitRun"><button type="button" className="pauseButton" aria-pressed={lab.paused} onClick={lab.togglePause}><Icon name={lab.paused?'play':'pause'}/><span className="quickLabel">{lab.paused?t('cockpit.resume'):t('cockpit.pause')}</span></button></div>
   {!simple&&<div className="mobileModeButtons proModes"><ModeButtons active={page} onSelect={openMode} compact/><button type="button" className="pauseButton" aria-pressed={lab.paused} onClick={lab.togglePause}><Icon name={lab.paused?'play':'pause'}/><span>{lab.paused?t('cockpit.resume'):t('cockpit.pause')}</span></button></div>}
  </nav>
  <Showroom lab={lab} dialog={garage} session={pickerSession} onVehicle={chooseVehicle} onEngine={chooseEngine}/>
  <LabDialog lab={lab} dialog={labDialog} tab={labTab} onTab={setLabTab} session={labSession}/>
  <PartSheet lab={lab} dialog={partDialog}/>
  <MoreDialog dialog={more} onSettings={openSettings} onInstall={openInstall}/>
  <InstallDialog dialog={install}/>
  <Preferences lab={lab} dialog={settings} inspectorWidth={inspectorWidth} setInspectorWidth={setInspectorWidth}/>
 </main>;
}
