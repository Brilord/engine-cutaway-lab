// Module: app/shell/MobileGear — mobile gear chip with popover gear selector and shift paddles.
import React from 'react';
import {GearSelector,ShiftPaddles} from '../../features/drive/DriveControls.jsx';
import {useUi} from '../../ui/UiContext.jsx';
export function MobileGear({lab,open,setOpen}){
 const {t}=useUi();const benchOnly=lab.engine.radial||lab.engine.id==='marine100',manual=lab.selector==='M'&&!benchOnly;
 const label=manual?'M'+lab.vehicle.gear:lab.selector;
 return <div className="mobileGear">
  <button type="button" className="gearChip" aria-label={t('gear.chipAria',{gear:label})} aria-expanded={open} aria-haspopup="true" onClick={()=>setOpen(!open)}><b>{label}</b><span aria-hidden="true">⌄</span></button>
  {manual&&<ShiftPaddles onShift={lab.shiftManual} disabled={lab.paused}/>}
  {open&&<div className="gearPopover" role="group" aria-label={t('gear.popoverAria')}><GearSelector selector={lab.selector} vehicle={lab.vehicle} onChange={g=>{lab.changeSelector(g);setOpen(false);}} benchOnly={benchOnly}/></div>}
 </div>;
}
