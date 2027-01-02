// v4.3.0 Custom Engine Builder compare view: custom build vs a stock preset (curves + estimates).
import React,{useMemo} from 'react';
import {ENGINES} from '../../core/engine/engine.js';
import {engineFromBuild,customCompare} from '../../core/engine/customBuild.js';
import {chartScale} from '../../core/analysis/compare.js';
import {useUi} from '../../ui/UiContext.jsx';
const fmt=(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—';
const STOCK_IDS=['i4','i6','v8c','flat6','v12','diesel_i6_30','hybrid','hybrid_v8'];
function CurveChart({a,b}){
 const {t}=useUi();const curves=[a.points,b.points],s=chartScale(curves);const W=330,H=190,L=36,R=306,T=16,B=150;
 const x=rpm=>L+(rpm/s.maxRPM)*(R-L),yKW=v=>B-(v/s.maxKW)*(B-T),yNm=v=>B-(v/s.maxNm)*(B-T);
 const line=(pts,key)=>pts.map(p=>`${x(p.rpm).toFixed(1)},${(key==='kw'?yKW(p.kw):yNm(p.torque)).toFixed(1)}`).join(' ');
 return <div className="compareChart"><div className="dynoLegend"><span>● {t('builder.customCurve')} (kW)</span><span>● {t('builder.stockCurve')} (kW)</span><span className="torqueKey">– – {t('compare.aTorque')} / {t('compare.bTorque')} (Nm)</span></div>
 <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('builder.compareTitle')}>
  {[0,.25,.5,.75,1].map(k=><g key={k}><path d={`M${L} ${yKW(s.maxKW*k)}H${R}`} stroke="#2c3d45" strokeDasharray="2 3" fill="none"/><text x={L-4} y={yKW(s.maxKW*k)+3} textAnchor="end" fontSize="8" fill="#f0b386">{Math.round(s.maxKW*k)}</text><text x={R+4} y={yNm(s.maxNm*k)+3} fontSize="8" fill="#9ad9e8">{Math.round(s.maxNm*k)}</text></g>)}
  <path d={`M${L} ${T}V${B}H${R}`} stroke="#5e7077" fill="none"/>
  <polyline points={line(a.points,'kw')} stroke="#f0b386" strokeWidth="2.2" fill="none"/>
  <polyline points={line(b.points,'kw')} stroke="#7fd7c0" strokeWidth="2.2" fill="none"/>
  <polyline points={line(a.points,'torque')} stroke="#f0b386" strokeWidth="1.4" strokeDasharray="4 3" fill="none" opacity=".85"/>
  <polyline points={line(b.points,'torque')} stroke="#7fd7c0" strokeWidth="1.4" strokeDasharray="4 3" fill="none" opacity=".85"/>
  <text x={L} y="11" fontSize="8" fill="#f0b386">kW</text><text x={R} y="11" textAnchor="end" fontSize="8" fill="#9ad9e8">Nm</text>
  {[0,.25,.5,.75,1].map(k=><text key={k} x={x(s.maxRPM*k)} y={B+13} textAnchor="middle" fontSize="8" fill="#a9bcc3">{Math.round(s.maxRPM*k)}</text>)}
  <text x={(L+R)/2} y={H-12} textAnchor="middle" fontSize="8" fill="#a9bcc3">{t('compare.rpm')}</text>
 </svg></div>;
}
export function CustomBuilderCompare({build,stockId,setStockId}){
 const {t}=useUi();
 const engine=useMemo(()=>engineFromBuild(build),[build]);
 const stock=useMemo(()=>ENGINES.find(e=>e.id===stockId)||ENGINES.find(e=>e.id==='i6'),[stockId]);
 const cmp=useMemo(()=>customCompare(engine,stock),[engine,stock]);
 const a=cmp.custom,b=cmp.stock;
 const options=ENGINES.filter(e=>STOCK_IDS.includes(e.id)||!e.hybrid&&!e.ev&&!e.rotary&&!e.twoStroke&&!e.radial&&!['marine100','truck13','single','i2','i3','i5','boxer4','boxer6','v10','w16','v8f','diesel4','diesel6','ethanol4','lpg4','hydrogen4','f1_v10','f1_v6t','bike_i4','bike_vtwin','bike_i3'].includes(e.id));
 const nameOf=e=>e.name;
 const row=(id,label,va,vb)=>va==null||vb==null?null:<tr key={id} data-row={id}><th scope="row">{label}</th><td>{va}</td><td>{vb}</td></tr>;
 return <div className="builderCompare" data-testid="builder-compare">
  <div className="builderCompareHead"><h4>{t('builder.compareTitle')}</h4><label className="label">{t('builder.compareStock')}<select aria-label={t('builder.compareStock')} value={stockId} onChange={e=>setStockId(e.target.value)}>{options.map(e=><option key={e.id} value={e.id}>{nameOf(e)}{e.id==='diesel_i6_30'?' · 3.0 L':e.id==='hybrid'?' · 1.5L':''}</option>)}</select></label></div>
  <CurveChart a={a} b={b}/>
  <div className="compareNames"><span><i className="dotA"/>{build.name}</span><span><i className="dotB"/>{nameOf(stock)}{stock?.id==='diesel_i6_30'?' 3.0 L':''}</span></div>
  <table className="compareTable builderCompareTable"><thead><tr><th scope="col"></th><th scope="col">{t('builder.custom')}</th><th scope="col">{t('builder.stock')}</th></tr></thead><tbody>
   {row('hp',t('compare.peakPower'),fmt(a.peakHP,0)+' hp · '+fmt(a.peakKW,0)+' kW',fmt(b.peakHP,0)+' hp · '+fmt(b.peakKW,0)+' kW')}
   {row('torque',t('compare.peakTorque'),fmt(a.peakTorque,0)+' Nm',fmt(b.peakTorque,0)+' Nm')}
   {row('weight',t('builder.mass'),Math.round(a.mass)+' kg · '+fmt(a.kgPerKW,1)+' kg/kW',Math.round(b.mass)+' kg · '+fmt(b.kgPerKW,1)+' kg/kW')}
   {row('hpTon',t('builder.hpPerTon'),fmt(a.hpPerTon,0)+' hp/t',fmt(b.hpPerTon,0)+' hp/t')}
   {row('accel',t('builder.estAccel'),a.zeroTo100==null?'—':fmt(a.zeroTo100,2)+' s',b.zeroTo100==null?'—':fmt(b.zeroTo100,2)+' s')}
   {row('top',t('builder.estTop'),fmt(a.topKmh,0)+' km/h',fmt(b.topKmh,0)+' km/h')}
  </tbody></table>
  <p className="consoleNote">{t('builder.compareNote')}</p>
 </div>;
}
