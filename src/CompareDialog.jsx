import React,{useEffect,useMemo,useRef,useState} from 'react';
import {CATALOG} from './powertrainCatalog.js';
import {catalogEntry,currentEntry,buildComparison,defaultCompareKey,chartScale} from './compare.js';
import {DragRacePanel} from './DragRace.jsx';
import {useUi} from './UiContext.jsx';
import {HP_KW} from './vehicleProfiles.js';

const fmt=(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—';
const sign=(v,d=1)=>Number.isFinite(v)?(v>=0?'+':'')+v.toFixed(d):'—';

function CompareChart({a,b}){const {t}=useUi();
 const curves=[a.curve,b.curve],s=chartScale(curves);
 const W=330,H=190,L=36,R=306,T=16,B=150;
 const x=rpm=>L+(rpm/s.maxRPM)*(R-L),yKW=v=>B-(v/s.maxKW)*(B-T),yNm=v=>B-(v/s.maxNm)*(B-T);
 const line=(pts,key,scale)=>pts.map(p=>`${x(p.rpm).toFixed(1)},${(scale==='kw'?yKW(p.kw):yNm(p.torque)).toFixed(1)}`).join(' ');
 return <div className="compareChart">
  <div className="dynoLegend"><span>● {t('compare.aCurve')} (kW)</span><span>● {t('compare.bCurve')} (kW)</span><span className="torqueKey">– – {t('compare.aTorque')} / {t('compare.bTorque')} (Nm)</span></div>
  <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('compare.title')}>
   {[0,.25,.5,.75,1].map(k=><g key={k}><path d={`M${L} ${yKW(s.maxKW*k)}H${R}`} stroke="#2c3d45" strokeDasharray="2 3" fill="none"/><text x={L-4} y={yKW(s.maxKW*k)+3} textAnchor="end" fontSize="8" fill="#f0b386">{Math.round(s.maxKW*k)}</text><text x={R+4} y={yNm(s.maxNm*k)+3} fontSize="8" fill="#9ad9e8">{Math.round(s.maxNm*k)}</text></g>)}
   <path d={`M${L} ${T}V${B}H${R}`} stroke="#5e7077" fill="none"/>
   <polyline points={line(a.curve,'kw')} stroke="#f0b386" strokeWidth="2.2" fill="none"/>
   <polyline points={line(b.curve,'kw')} stroke="#7fd7c0" strokeWidth="2.2" fill="none"/>
   <polyline points={a.curve.map(p=>`${x(p.rpm).toFixed(1)},${yNm(p.torque).toFixed(1)}`).join(' ')} stroke="#f0b386" strokeWidth="1.4" strokeDasharray="4 3" fill="none" opacity=".85"/>
   <polyline points={b.curve.map(p=>`${x(p.rpm).toFixed(1)},${yNm(p.torque).toFixed(1)}`).join(' ')} stroke="#7fd7c0" strokeWidth="1.4" strokeDasharray="4 3" fill="none" opacity=".85"/>
   <text x={L} y="11" fontSize="8" fill="#f0b386">kW</text><text x={R} y="11" textAnchor="end" fontSize="8" fill="#9ad9e8">Nm</text>
   {[0,.25,.5,.75,1].map(k=><text key={k} x={x(s.maxRPM*k)} y={B+13} textAnchor="middle" fontSize="8" fill="#a9bcc3">{Math.round(s.maxRPM*k)}</text>)}
   <text x={(L+R)/2} y={H-12} textAnchor="middle" fontSize="8" fill="#a9bcc3">{t('compare.rpm')}</text>
  </svg>
 </div>;
}

function Select({label,value,onChange}){const {t}=useUi();
 const vehicles=CATALOG.filter(x=>x.kind==='vehicles'),engines=CATALOG.filter(x=>x.kind==='engines');
 return <label className="label compareSelect">{label}<select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
  <optgroup label={t('picker.stockVehicles')}>{vehicles.map(x=><option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
  <optgroup label={t('picker.engines')}>{engines.map(x=><option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
 </select></label>;
}

export function CompareDialog({lab,dialog,session}){
 const {t}=useUi();
 const [tab,setTab]=useState('compare');
 const [aKey,setAKey]=useState(''),[bKey,setBKey]=useState(''),[result,setResult]=useState(null),[busy,setBusy]=useState(false);
 const current=useMemo(()=>currentEntry(lab),[lab]);
 useEffect(()=>{setTab('compare');const key=current?.key||'engine:single';setAKey(key);setBKey(defaultCompareKey(key));},[session]);
 useEffect(()=>{
  if(!aKey||!bKey)return;setBusy(true);
  const id=setTimeout(()=>{
   try{
    const ea=aKey==='__current__'?current:catalogEntry(CATALOG.find(x=>x.key===aKey));
    const eb=bKey==='__current__'?current:catalogEntry(CATALOG.find(x=>x.key===bKey));
    setResult(ea&&eb?buildComparison(ea,eb,75):null);
   }catch(e){console.error(e);setResult(null);}
   setBusy(false);
  },0);
  return()=>clearTimeout(id);
 },[aKey,bKey,session]);
 const swap=()=>{setAKey(bKey);setBKey(aKey);};
 const a=result?.a,b=result?.b;
 const close=()=>dialog.current?.close();
 const rows=a&&b?[
  {id:'peakPower',label:t('compare.peakPower'),a:`${fmt(a.peakKW/HP_KW,0)} hp · ${fmt(a.peakKW,0)} kW`,b:`${fmt(b.peakKW/HP_KW,0)} hp · ${fmt(b.peakKW,0)} kW`,d:sign((b.peakKW-a.peakKW)/HP_KW,0)+' hp'},
  {id:'peakTorque',label:t('compare.peakTorque'),a:`${fmt(a.peakNm,0)} Nm`,b:`${fmt(b.peakNm,0)} Nm`,d:sign(b.peakNm-a.peakNm,0)+' Nm'},
  {id:'accel',label:t('compare.accel'),a:a.accel?`${a.accel.label}: ${fmt(a.accel.seconds,2)} s`:`${t('compare.noRoad')}`,b:b.accel?`${b.accel.label}: ${fmt(b.accel.seconds,2)} s`:`${t('compare.noRoad')}`,d:a.accel&&b.accel&&a.accel.label===b.accel.label?sign(b.accel.seconds-a.accel.seconds,2)+' s':'—'},
  {id:'topSpeed',label:t('compare.topSpeed'),a:a.topKmh?`${fmt(a.topKmh,0)} km/h`:'—',b:b.topKmh?`${fmt(b.topKmh,0)} km/h`:'—',d:a.topKmh&&b.topKmh?sign(b.topKmh-a.topKmh,0)+' km/h':'—'},
  {id:'fuel',label:t('compare.fuel'),a:a.fuel?`${fmt(a.fuel.mpg,1)} mpg · ${fmt(a.fuel.litersPer100,1)} L/100km`:'—',b:b.fuel?`${fmt(b.fuel.mpg,1)} mpg · ${fmt(b.fuel.litersPer100,1)} L/100km`:'—',d:a.fuel&&b.fuel?sign(b.fuel.mpg-a.fuel.mpg,1)+' mpg':'—'},
 ]:[];
 return <dialog ref={dialog} className="workDialog compareDialog" aria-label={t('compare.title')}>
  <div className="dialogHead"><div><h2>{tab==='drag'?t('drag.title'):t('compare.title')}</h2><p>{tab==='drag'?t('drag.sub'):t('compare.sub')}</p></div><button onClick={close} aria-label={t('compare.close')}>×</button></div>
  <div className="dialogTabs" role="tablist" aria-label={t('compare.tabsAria')}>
   <button type="button" role="tab" aria-selected={tab==='compare'} className={tab==='compare'?'selected':''} onClick={()=>setTab('compare')}>{t('compare.tab.compare')}</button>
   <button type="button" role="tab" aria-selected={tab==='drag'} className={tab==='drag'?'selected':''} onClick={()=>setTab('drag')}>{t('compare.tab.drag')}</button>
  </div>
  {tab==='compare'?<>
   <div className="comparePickers"><Select label={t('compare.a')} value={aKey} onChange={setAKey}/><button type="button" className="compareSwap" onClick={swap} aria-label={t('compare.swap')} title={t('compare.swap')}>⇄</button><Select label={t('compare.b')} value={bKey} onChange={setBKey}/></div>
   {busy&&<p className="consoleNote" role="status">{t('compare.calculating')}</p>}
   {a&&b&&<>
    <CompareChart a={a} b={b}/>
    <div className="compareNames"><span><i className="dotA"/>{a.name}</span><span><i className="dotB"/>{b.name}</span></div>
    <table className="compareTable"><thead><tr><th scope="col"></th><th scope="col">A</th><th scope="col">B</th><th scope="col">Δ</th></tr></thead>
     <tbody>{rows.map(r=><tr key={r.id} data-row={r.id}><th scope="row">{r.label}</th><td>{r.a}</td><td>{r.b}</td><td>{r.d}</td></tr>)}</tbody></table>
   </>}
   <p className="consoleNote">{t('compare.note')}</p>
  </>:<DragRacePanel lab={lab} session={session}/>}
 </dialog>;
}
