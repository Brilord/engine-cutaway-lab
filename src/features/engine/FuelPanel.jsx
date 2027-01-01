// Module: features/engine/FuelPanel — fuel, oxygen, intake-air and lube-loss totals.
import React from 'react';
export function FuelPanel({rates,meter,onReset,compact=false}){
 const r=rates,m=meter;const rate=n=>n.toFixed(2);
 return <div className={'fuelPanel '+(compact?'fuelCompact':'')}><div className="fuelGrid">
 <div><small>FUEL BURNED</small><b>{rate(r.fuelLph)} L/h</b><span>{(m.fuelL*1000).toFixed(1)} mL total</span></div>
 <div><small>OXYGEN CONSUMED</small><b>{rate(r.oxygenKgph)} kg/h</b><span>{(m.oxygenKg*1000).toFixed(1)} g total</span></div>
 <div><small>INTAKE AIR</small><b>{rate(r.airKgph)} kg/h</b><span>{(m.airKg*1000).toFixed(1)} g total</span></div>
 <div><small>LUBE OIL LOSS*</small><b>{rate(r.oilMlph)} mL/h</b><span>{m.oilMl.toFixed(3)} mL total</span></div>
 </div><div className="fuelMeta"><span>λ {r.lambda?r.lambda.toFixed(2):'—'} · {Math.floor(m.seconds)} s</span><button onClick={onReset}>Reset totals</button></div><p className="consoleNote">*Estimated oil loss at an assumed fuel-volume ratio. Fuel and O₂ calculated, not measured.</p></div>;
}
