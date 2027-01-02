// Module: app/Workbench — workbench shell composition (header, mode rail, stage, inspector, cockpit bar, dialogs).
// v3.20.0: sections split into app/shell/*, app/workspaces/* and app/dialogs/PreferencesDialog.jsx.
import React,{useEffect,useRef,useState} from 'react';
import {Icon,Accelerator} from '../features/engine/EngineControls.jsx';
import {ClutchPedal} from '../features/drive/ClutchPedal.jsx';
import {BrakePedal,ShiftPaddles,GearSelector} from '../features/drive/DriveControls.jsx';
import {BenchPanel} from '../features/dyno/BenchPanel.jsx';
import {EngineStage} from '../features/stage/EngineStage.jsx';
import {Showroom} from '../features/garage/Showroom.jsx';
import {useUi} from '../ui/UiContext.jsx';
import {LabDialog,LAB_TABS} from './dialogs/LabDialog.jsx';
import {PartSheet} from './dialogs/PartSheet.jsx';
import {MoreDialog} from './dialogs/MoreDialog.jsx';
import {InstallDialog} from './dialogs/InstallDialog.jsx';
import {diagnoseFaults} from '../core/engine/faults.js';
import {WORKSPACES,getSetting,saveSetting,clamp,benchProps} from './constants.js';
import {ModeButtons} from './shell/ModeButtons.jsx';
import {EngineChip} from './shell/EngineChip.jsx';
import {SoundToggle} from './shell/SoundToggle.jsx';
import {MobileGear} from './shell/MobileGear.jsx';
import {DriveWorkspace} from './workspaces/DriveWorkspace.jsx';
import {Engineering} from './workspaces/EngineeringWorkspace.jsx';
import {TestingWorkspace} from './workspaces/TestingWorkspace.jsx';
import {SystemsWorkspace} from './workspaces/SystemsWorkspace.jsx';
import {Preferences} from './dialogs/PreferencesDialog.jsx';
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
   <div className="desktopStatus"><span className={lab.power.combustion||lab.power.phase==='ev'?'statusDot running':'statusDot'}/><span>{lab.paused?t('cockpit.paused'):lab.engine.ev?t(lab.power.phase==='ev'?'phase.ev':'ev.state.off'):lab.power.combustion?t('cockpit.running'):t('cockpit.off')}</span><small>{t('cockpit.educational')}</small></div>
   <div className="cockpitCore">
    <EngineChip lab={lab} onOpen={openPicker}/>
    <button type="button" className={'taskIgnition '+(lab.ignition?'ignitionOn':'')} onClick={lab.toggleIgnition} aria-pressed={lab.ignition}><Icon name="power"/><span className="ignitionLong">{lab.engine.ev?t(lab.ignition?'ev.powerOff':'ev.powerOn'):lab.ignition?t('cockpit.stopEngine'):t('cockpit.startEngine')}</span><span className="ignitionShort">{lab.engine.ev?t(lab.ignition?'ev.powerOffShort':'ev.powerOnShort'):lab.ignition?t('cockpit.stop'):t('cockpit.start')}</span></button>
    <SoundToggle lab={lab}/>
    <button type="button" className={'quickToggle labButton'+(faultActive?' hasFault':'')} onClick={()=>openLab()} aria-label={t('lab.aria')} title={t('lab.button')} aria-haspopup="dialog"><Icon name="flask"/><span className="quickLabel">{t('lab.button')}</span>{faultActive&&<i className="labFaultDot" aria-hidden="true"/>}</button>
   </div>
   <div className="cockpitDrive">
    <div className="desktopGear"><GearSelector selector={lab.selector} vehicle={lab.vehicle} onChange={lab.changeSelector} benchOnly={benchOnly}/>{lab.selector==='M'&&!benchOnly&&!lab.hPattern&&<ShiftPaddles onShift={lab.shiftManual} disabled={lab.paused}/>}</div>
    <MobileGear lab={lab} open={gearOpen} setOpen={setGearOpen}/>
    {lab.selector==='M'&&lab.hPattern&&!benchOnly&&<ClutchPedal value={lab.clutch||0} onChange={lab.setClutch} disabled={lab.paused} compact/>}
    <BrakePedal value={lab.brake} onChange={lab.changeBrake} onRelease={lab.releaseBrake} disabled={lab.paused}/>
    <Accelerator compact ev={!!lab.engine.ev} value={lab.throttle} onChange={lab.changeThrottle} onPress={lab.pressAccelerator} onDrag={lab.dragAccelerator} onRelease={lab.releaseAccelerator} onCancel={lab.releaseThrottle} disabled={!lab.ignition||lab.paused}/>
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
