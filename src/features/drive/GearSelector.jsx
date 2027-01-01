// Module: features/drive/GearSelector — gear selector, shift paddles, drive readout and gear labels.
import React from 'react';
import {speedKmh} from '../../core/drivetrain/vehicle.js';
import {useUi} from '../../ui/UiContext.jsx';
export const SELECTORS=['P','R','N','D','M'];
export function gearLabel(selector,vehicle,hybrid=false){
 if(selector==='D')return 'D'+vehicle.gear;
 if(selector==='M')return 'M'+vehicle.gear;
 return selector;
}
export function DriveReadout({vehicle,selector,hybrid=false}){const {t}=useUi();return <div className="driveReadout"><div><strong data-testid="vehicle-speed">{Math.abs(speedKmh(vehicle)).toFixed(1)}</strong><small>km/h</small></div><div><strong data-testid="vehicle-gear">{gearLabel(selector,vehicle,hybrid)}</strong><small>{vehicle.shiftTime>0?t('drive.shifting'):selector==='M'?t('drive.manual'):selector==='R'?t('drive.reverse'):t('drive.gear')}</small></div></div>;}
export function GearSelector({selector,vehicle,onChange,benchOnly=false}){
 const {t}=useUi();
 const moving=Math.abs(vehicle.speed)>.3,forward=vehicle.speed>.3,reversing=vehicle.speed<-.3;
 return <div className="gearSelector" role="group" aria-label={t('gear.selectorAria')}>{SELECTORS.map(g=>{
  const disabled=benchOnly?g!=='N':(g==='P'&&moving)||(g==='R'&&forward)||((g==='D'||g==='M')&&reversing);
  return <button type="button" key={g} className={g===selector?'selected':''} aria-pressed={g===selector} disabled={disabled} onClick={()=>onChange(g)}>{g}</button>;
 })}</div>;
}
export function ShiftPaddles({onShift,disabled=false}){const {t}=useUi();return <div className="shiftPaddles" role="group" aria-label={t('gear.manualAria')}><button type="button" aria-label={t('gear.down')} disabled={disabled} onClick={()=>onShift(-1)}>−</button><button type="button" aria-label={t('gear.up')} disabled={disabled} onClick={()=>onShift(1)}>+</button></div>;}
