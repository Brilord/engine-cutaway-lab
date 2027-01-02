// Module: app/workspaces/DriveWorkspace — live telemetry, hybrid/EV panel, faults and drive controls.
import React from 'react';
import {consumption} from '../../core/sim/consumption.js';
import {HybridPanel} from '../../features/engine/EngineControls.jsx';
import {ErsPanel} from '../../features/drive/ErsPanel.jsx';
import {ReplayPanel} from '../../features/replay/ReplayPanel.jsx';
import {TimeAttackPanel} from '../../features/replay/TimeAttackPanel.jsx';
import {ManualHShifter} from '../../features/drive/ManualHShifter.jsx';
import {DrivePanel} from '../../features/drive/DriveControls.jsx';
import {Monitor} from '../../features/dyno/Monitor.jsx';
import {FuelCard} from '../../features/fuel/FuelCard.jsx';
import {FaultSection} from '../../features/lab/FaultDiagnostics.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {Section} from '../../features/shared/Section.jsx';
import {RevControl} from './RevControl.jsx';
import {TrackPanel} from '../../features/drive/TrackPanel.jsx';
export function LiveTelemetry({lab}){return <Monitor power={lab.power} rates={lab.paused?consumption(lab.engine,{combustion:false},0):lab.rates} meter={lab.meter} throttle={lab.throttle} history={lab.history} bench={lab.bench} output={lab.output} turbo={lab.turbo} turboType={lab.turboType} spec={lab.spec} hybrid={lab.engine.hybrid||lab.engine.ev} paused={lab.paused} onReset={lab.resetMeter}/>;}
export function DriveWorkspace({lab}){const {t}=useUi();return <><div className="driveHeadline"><span>{lab.spec.vehicleProfile?t('drive.headline.road'):lab.engine.radial||lab.engine.id==='marine100'?t('drive.headline.bench'):t('drive.headline.rep')}</span><b>{lab.vehicle.acceleration.toFixed(1)} m/s²</b></div><LiveTelemetry lab={lab}/><FuelCard lab={lab}/>{(lab.engine.hybrid||lab.engine.ev)&&(lab.spec.hybridProfile?.parallel?<ErsPanel lab={lab}/>:<HybridPanel profile={lab.spec.hybridProfile||lab.spec.evProfile} ev={!!lab.engine.ev} power={lab.power} mode={lab.mode} setMode={lab.setMode} load={lab.load} setLoad={lab.setLoad} resetBattery={lab.resetBattery}/>)}<Section title={t('fault.section')} open><FaultSection lab={lab}/></Section><Section title={t('manual.section')} open={lab.selector==='M'&&lab.hPattern}>{lab.selector==='M'&&lab.hPattern?<ManualHShifter lab={lab}/>:<p className="consoleNote">{t('manual.enterHint')}</p>}</Section><Section title={t('replay.section')} open><ReplayPanel lab={lab}/></Section><Section title={t('timeattack.section')} open><TimeAttackPanel lab={lab}/></Section><Section title={t('track.section')} open><TrackPanel lab={lab}/></Section><Section title={t('drive.section')} open>{lab.selectedVehicle&&<><label className="benchRange">{t('drive.mass')} <b>{Math.round(lab.tune.payloadKg||0)} kg</b><input aria-label="Driver and cargo mass" type="range" min="0" max="500" step="5" disabled={lab.vehicle.speed>.1} value={lab.tune.payloadKg||0} onChange={e=>lab.setTune(t=>({...t,payloadKg:+e.target.value}))}/></label>{lab.selectedVehicle.aeroModes&&<label className="label">{t('drive.aero')}<select aria-label="Aero and speed mode" disabled={lab.vehicle.speed>.1} value={lab.tune.aeroMode||'top'} onChange={e=>lab.setTune(t=>({...t,aeroMode:e.target.value}))}>{Object.entries(lab.selectedVehicle.aeroModes).map(([id,m])=><option key={id} value={id}>{m.label}</option>)}</select></label>}</>}<DrivePanel lab={lab}/><RevControl lab={lab}/></Section><p className="consoleNote">{t('drive.keyboard')}</p></>;}
