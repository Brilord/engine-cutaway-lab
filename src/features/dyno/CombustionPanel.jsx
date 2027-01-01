import React from 'react';
import {cycleTrace} from '../../core/engine/combustion.js';
import {useUi,Term} from '../../ui/UiContext.jsx';
const fmt=(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—';
function CyclePlot({points,kind}){const {t}=useUi();
 const pv=kind==='pv',xKey=pv?'volume':'angle',xmax=Math.max(1,...points.map(p=>p[xKey])),xmin=pv?Math.min(...points.map(p=>p.volume)):0,ymax=Math.max(10,Math.ceil(Math.max(...points.map(p=>p.pressure))/10)*10);
 const coords=points.map(p=>[34+(p[xKey]-xmin)/Math.max(.001,xmax-xmin)*250,105-p.pressure/ymax*85].map(n=>n.toFixed(2)).join(',')).join(' ');
 return <div className="cyclePlot"><small>{pv?t('comb.pv'):t('comb.angle')}</small><svg viewBox="0 0 300 133" role="img" aria-label={pv?'Modeled cylinder pressure-volume loop':'Modeled cylinder pressure over the crank cycle'}><path d="M34 20V105H284 M34 20H284 M34 62.5H284" fill="none" stroke="#344454"/><polyline points={coords} fill="none" stroke="#ffad6c" strokeWidth="1.8"/><g fill="#aebbc8" fontSize="9"><text x="1" y="24">{ymax}</text><text x="1" y="66">{ymax/2}</text><text x="20" y="108">0</text><text x="34" y="11">bar abs.</text><text x="34" y="119">{pv?fmt(xmin,0):'0°'}</text><text x="284" y="119" textAnchor="end">{pv?fmt(xmax,0)+' cm³':xmax+'°'}</text></g></svg></div>;
}
export function CombustionPanel({spec,bench}){const {t}=useUi();
 const p=bench.cycle;
 return <div className="combustionPanel"><div className="benchStats">
 <div><small><Term k="manifold">MANIFOLD ABS.</Term></small><b>{fmt(p?.map,2)} bar</b></div><div><small>{spec.rotary?'PRESSURE':t('comb.peakPressure')}</small><b>{spec.rotary?'N/A':fmt(bench.pressure)+' bar'}</b></div><div><small><Term k="bmep">BMEP</Term></small><b>{spec.rotary?'N/A':fmt(bench.bmep)+' bar'}</b></div><div><small><Term k="bsfc">BSFC</Term></small><b>{bench.bsfc>0?fmt(bench.bsfc,0)+' g/kWh':'—'}</b></div><div><small><Term k="knock">KNOCK RISK*</Term></small><b>{spec.fuel==='Diesel'||spec.rotary?'N/A':fmt((bench.knock||0)*100,0)+'%'}</b></div><div><small>{t('comb.burnDuration')}</small><b>{spec.rotary||!p?.heatRise?'—':fmt(p.duration,0)+'°'}</b></div>
 </div>{spec.rotary?<p className="consoleNote">{t('comb.rotaryNote')}</p>:p?.spinning?<><CyclePlot points={cycleTrace(spec,p)} kind="angle"/><CyclePlot points={cycleTrace(spec,p)} kind="pv"/></>:<p className="consoleNote">{t('comb.startNote')}</p>}
 <p className="consoleNote">{t('comb.note')}</p></div>;
}
