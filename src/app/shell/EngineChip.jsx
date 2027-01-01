// Module: app/shell/EngineChip — bottom engine chip: opens the picker; the ⇄ half switches to the next stock vehicle.
import React from 'react';
import {engineTitle} from '../../core/sim/consumption.js';
import {Icon} from '../../features/shared/Icon.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {nextStockVehicleId,vehicleChipName,engineChipName} from '../../core/data/powertrainCatalog.js';
// Bottom engine chip: one tap opens the picker, the ⇄ half switches to the next
// stock vehicle in one tap.
export function EngineChip({lab,onOpen}){
 const {t}=useUi();
 const name=lab.selectedVehicle?vehicleChipName(lab.selectedVehicle):engineChipName(lab.engine);
 const full=lab.selectedVehicle?.name||engineTitle(lab.engine);
 const next=()=>{const id=nextStockVehicleId(lab.selectedVehicle?.id||null);if(!lab.selectedVehicle||lab.selectedVehicle.id!==id)lab.selectVehicle(id);};
 return <div className="engineChip" role="group" aria-label={t('engine.chipAria',{name:full})}>
  <button type="button" className="engineChipMain" onClick={onOpen} aria-label={t('engine.chipAria',{name:full})} aria-haspopup="dialog"><Icon name={lab.selectedVehicle?'car':'engine'}/><span className="engineChipName">{name}</span><span className="engineChipCaret" aria-hidden="true">⌄</span></button>
  <button type="button" className="engineChipNext" onClick={next} aria-label={t('engine.nextAria')} title={t('engine.next')}><Icon name="switch"/></button>
 </div>;
}
