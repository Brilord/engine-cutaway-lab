import React from 'react';
import {speedKmh,vehicleSpec} from './core/drivetrain/vehicle.js';
import {Accelerator} from './EngineControls.jsx';
import {TransmissionPanel} from './TransmissionPanel.jsx';
import {useMomentaryPedal} from './useMomentaryPedal.js';
import {RealismDrivePanel} from './RealismDrivePanel.jsx';
import {useUi} from './UiContext.jsx';
export const SELECTORS=['P','R','N','D','M'];
export function gearLabel(selector,vehicle,hybrid=false){
 if(selector==='D')return hybrid?'D':'D'+vehicle.gear;
 if(selector==='M')return hybrid?'M':'M'+vehicle.gear;
 return selector;
}
export function DriveReadout({vehicle,selector,hybrid=false}){const {t}=useUi();return <div className="driveReadout"><div><strong data-testid="vehicle-speed">{Math.abs(speedKmh(vehicle)).toFixed(1)}</strong><small>km/h</small></div><div><strong data-testid="vehicle-gear">{gearLabel(selector,vehicle,hybrid)}</strong><small>{vehicle.shiftTime>0?t('drive.shifting'):selector==='M'?t('drive.manual'):selector==='R'?t('drive.reverse'):hybrid?t('drive.edrive'):t('drive.gear')}</small></div></div>;}
export function GearSelector({selector,vehicle,onChange,benchOnly=false}){
 const {t}=useUi();
 const moving=Math.abs(vehicle.speed)>.3,forward=vehicle.speed>.3,reversing=vehicle.speed<-.3;
 return <div className="gearSelector" role="group" aria-label={t('gear.selectorAria')}>{SELECTORS.map(g=>{
  const disabled=benchOnly?g!=='N':(g==='P'&&moving)||(g==='R'&&forward)||((g==='D'||g==='M')&&reversing);
  return <button type="button" key={g} className={g===selector?'selected':''} aria-pressed={g===selector} disabled={disabled} onClick={()=>onChange(g)}>{g}</button>;
 })}</div>;
}
export function ShiftPaddles({onShift,disabled=false}){const {t}=useUi();return <div className="shiftPaddles" role="group" aria-label={t('gear.manualAria')}><button type="button" aria-label={t('gear.down')} disabled={disabled} onClick={()=>onShift(-1)}>−</button><button type="button" aria-label={t('gear.up')} disabled={disabled} onClick={()=>onShift(1)}>+</button></div>;}
export function BrakePedal({value,onChange,onRelease,disabled}){const handlers=useMomentaryPedal({value,onChange,onRelease,disabled});const {t}=useUi();
 return <button type="button" className={'brakePedal '+(value>0?'pressed':'')} disabled={disabled} aria-label={t('pedal.brakeAria')} {...handlers}><i style={{width:value*100+'%'}}/><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 9h10M7 12h10M7 15h10"/></svg><span>{t('pedal.brake')}</span><b>{Math.round(value*100)}%</b></button>;
}
export function DrivingPedals({lab,compact=false}){const {vehicle,selector,changeSelector,shiftManual,throttle,brake,changeThrottle,releaseThrottle,pressAccelerator,dragAccelerator,releaseAccelerator,changeBrake,releaseBrake,ignition,paused}=lab,benchOnly=lab.engine.radial||lab.engine.id==='marine100',manual=selector==='M'&&!benchOnly;
 return <div className={'drivingPedals '+(compact?'compactDrive':'')+(manual?' manual':'')}><GearSelector selector={selector} vehicle={vehicle} onChange={changeSelector} benchOnly={benchOnly}/>{manual&&<ShiftPaddles onShift={shiftManual} disabled={paused}/>}<BrakePedal value={brake} onChange={changeBrake} onRelease={releaseBrake} disabled={paused}/><Accelerator compact={compact} value={throttle} onChange={changeThrottle} onPress={pressAccelerator} onDrag={dragAccelerator} onRelease={releaseAccelerator} onCancel={releaseThrottle} disabled={!ignition||paused}/></div>;
}
export function DrivePanel({lab}){const {t}=useUi();const {vehicle,selector,engine,spec,resetVehicle,shiftManual,throttle,targetRPM}=lab,v=vehicleSpec(spec,engine.hybrid,lab.tune.payloadKg,lab.tune.aeroMode);if(v.transmission.bench)return <div className="drivePanel"><p className="consoleNote">Stationary shaft bench — no road vehicle or simulated gearbox. Use throttle and the Lab dynamometer brake to load this engine.</p><div className="consoleMetrics"><div><small>SHAFT OUTPUT</small><b>{lab.output.kw.toFixed(1)} kW</b></div><div><small>SHAFT TORQUE</small><b>{lab.output.torque.toFixed(0)} Nm</b></div></div></div>;return <div className="drivePanel"><DriveReadout vehicle={vehicle} selector={selector} hybrid={engine.hybrid||!!v.powerSplit}/><div className="consoleMetrics"><div><small>DISTANCE</small><b>{(vehicle.distance/1000).toFixed(2)} km</b></div><div><small>ACCELERATION</small><b>{vehicle.acceleration.toFixed(1)} m/s²</b></div><div><small>BRAKES</small><b>{vehicle.brakeTemp.toFixed(0)} °C</b></div><div><small>WHEEL RPM</small><b>{vehicle.wheelRPM.toFixed(0)}</b></div><div><small>TOTAL MASS</small><b>{Math.round(v.mass)} kg</b></div><div><small>WHEEL POWER</small><b>{vehicle.wheelKW.toFixed(1)} kW</b></div><div><small>DRIVE FORCE</small><b>{vehicle.driveForce.toFixed(0)} N</b></div><div><small>BRAKE FORCE</small><b>{vehicle.brakeForce.toFixed(0)} N</b></div><div><small>{v.powerSplit?'E-CVT OUTPUT SHAFT':engine.hybrid?'MOTOR SHAFT':v.transmission.kind==='converter'?'CONVERTER SLIP':'SHAFT SLIP'}</small><b>{Math.round(engine.hybrid||v.powerSplit?vehicle.shaftRPM:vehicle.converterSlip)} RPM</b></div></div>{selector==='M'&&!engine.hybrid&&!v.powerSplit&&<div className="manualShiftRow" role="group" aria-label="Manual gearshift"><span>{t('drive.manual')} · {t('drive.gear')} <b>{vehicle.gear}</b>{vehicle.shiftTime>0?' · '+t('drive.shifting'):''}</span><button type="button" aria-label={t('gear.down')} onClick={()=>shiftManual(-1)}>− shift</button><button type="button" aria-label={t('gear.up')} onClick={()=>shiftManual(1)}>+ shift</button></div>}<RealismDrivePanel lab={lab} v={v}/><TransmissionPanel vehicle={vehicle} v={v} spec={spec} selector={selector} throttle={throttle} targetRPM={targetRPM}/><button className="wide" disabled={Math.abs(vehicle.speed)>.3} onClick={resetVehicle}>{t('drive.resetTrip')}</button><p className="consoleNote">{t('drive.note')}</p></div>;}
