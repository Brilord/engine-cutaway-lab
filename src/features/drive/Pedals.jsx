// Module: features/drive/Pedals — momentary brake pedal, manual clutch pedal and combined driving pedals.
import React from 'react';
import {Accelerator} from '../engine/Accelerator.jsx';
import {useMomentaryPedal} from '../../ui/hooks/useMomentaryPedal.js';
import {useUi} from '../../ui/UiContext.jsx';
import {GearSelector,ShiftPaddles} from './GearSelector.jsx';
import {ClutchPedal} from './ClutchPedal.jsx';
import {HShifter} from './HShifter.jsx';
import {manualShiftKind,manualGearCount} from '../../core/drivetrain/manualMode.js';
export function BrakePedal({value,onChange,onRelease,disabled}){const handlers=useMomentaryPedal({value,onChange,onRelease,disabled});const {t}=useUi();
 return <button type="button" className={'brakePedal '+(value>0?'pressed':'')} disabled={disabled} aria-label={t('pedal.brakeAria')} {...handlers}><i style={{width:value*100+'%'}}/><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 9h10M7 12h10M7 15h10"/></svg><span>{t('pedal.brake')}</span><b>{Math.round(value*100)}%</b></button>;
}
export function DrivingPedals({lab,compact=false}){
 const {vehicle,selector,changeSelector,shiftManual,throttle,brake,changeThrottle,releaseThrottle,pressAccelerator,dragAccelerator,releaseAccelerator,changeBrake,releaseBrake,ignition,paused,engine,spec}=lab;
 const benchOnly=engine.radial||engine.id==='marine100',manual=selector==='M'&&!benchOnly;
 const kind=manualShiftKind(engine,spec),hPat=kind==='hpattern',seq=kind==='sequential';
 return <div className={'drivingPedals '+(compact?'compactDrive':'')+(manual?' manual':'')+(manual&&hPat?' manualH':'')}>
  <GearSelector selector={selector} vehicle={vehicle} onChange={changeSelector} benchOnly={benchOnly}/>
  {manual&&seq&&<ShiftPaddles onShift={shiftManual} disabled={paused}/>}
  {manual&&hPat&&<HShifter gears={manualGearCount(engine,spec)} current={selector==='R'?-1:selector==='N'?0:(vehicle?.gear||1)} onSelect={lab.selectGate} disabled={paused}/>}
  {manual&&hPat&&<ClutchPedal value={lab.clutch||0} onChange={lab.setClutch} disabled={paused} compact={compact}/>}
  <BrakePedal value={brake} onChange={changeBrake} onRelease={releaseBrake} disabled={paused}/>
  <Accelerator compact={compact} ev={!!lab.engine.ev} value={throttle} onChange={changeThrottle} onPress={pressAccelerator} onDrag={dragAccelerator} onRelease={releaseAccelerator} onCancel={releaseThrottle} disabled={!ignition||paused}/>
 </div>;
}
