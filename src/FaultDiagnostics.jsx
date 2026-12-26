import React from 'react';
import {Icon} from './EngineControls.jsx';
import {useUi} from './UiContext.jsx';
import {FAULT_KEYS,diagnoseFaults} from './faults.js';

const faultState=lab=>diagnoseFaults({faults:lab.faults,spec:lab.spec,bench:lab.bench,turbo:lab.turbo,power:lab.power,boostLimit:lab.boostLimit,turboType:lab.turboType});

// Compact diagnostics badge in the instrument-cluster footer. Distinct from the
// five physical status badges; tap to open the fault & diagnostics dialog.
export function FaultBadge({lab,onOpen}){
 const {t}=useUi();
 const d=faultState(lab);
 return <button type="button" className={'faultBadge sev-'+d.sev} onClick={onOpen} aria-label={t('fault.badge.aria',{status:t(d.statusKey),value:d.badgeValue})} aria-haspopup="dialog">
  <Icon name={d.limpActive?'thermo':'alert'}/>
  <span className="faultBadgeName">{t('fault.button')}</span><b>{t(d.statusKey)}</b>{d.count>0&&<small>{d.badgeValue}</small>}
 </button>;
}

// One fault row: name, intensity control (toggle in Simple, 0–100 % slider in
// Pro), estimated loss, symptom and cause.
function FaultRow({lab,item,simple}){
 const {t}=useUi();
 const applicable=item.applicable;
 const name=t('fault.'+item.id);
 return <div className={'faultRow'+(item.active?' active':'')+(applicable?'':' inactive')} data-fault={item.id}>
  <div className="faultRowHead"><b>{name}</b>{applicable&&<span className={'faultLoss'+(item.lossPct>0?' on':'')}>{t('fault.loss')} −{item.lossPct}%</span>}</div>
  {simple
   ?<button type="button" className={'faultToggle'+(item.active?' selected':'')} aria-pressed={item.active} disabled={!applicable} aria-label={name+' '+(item.active?t('fault.toggleOff'):t('fault.toggleOn'))} onClick={()=>lab.setFault(item.id,item.active?0:60)}>{item.active?t('fault.toggleOff'):t('fault.toggleOn')}{item.active?` · ${item.intensity}%`:''}</button>
   :<label className="benchRange">{t('fault.intensity')} <b>{item.intensity}%</b><input aria-label={name+' '+t('fault.intensity')} type="range" min="0" max="100" step="5" disabled={!applicable} value={item.intensity} onChange={e=>lab.setFault(item.id,+e.target.value)}/></label>}
  {item.noticeKey&&<p className="faultNotice">{t(item.noticeKey)}</p>}
  <p className="faultSymptom"><span>{t('fault.symptom')}</span> {t(item.symptomKey)}</p>
  <p className="faultCause"><span>{t('fault.cause')}</span> {t(item.causeKey)}</p>
 </div>;
}

// Pro-mode inline controls (Drive workspace section).
export function FaultSection({lab}){
 const {t}=useUi();
 const d=faultState(lab);
 return <div className="faultSection">
  <div className={'faultSummary sev-'+d.sev}>
   <b>{t(d.statusKey)}</b>{d.count>0?<span>{t('fault.summary',{n:d.count,loss:d.lossPct})}</span>:<span>{t('fault.active.none')}</span>}
  </div>
  {FAULT_KEYS.map(id=><FaultRow key={id} lab={lab} item={d.items.find(x=>x.id===id)} simple={false}/>)}
  {d.limpActive&&<p className="faultLimp" role="alert">{t('fault.limpNote')} {t('fault.tempNow',{temp:d.coolant})}</p>}
  <div className="consoleButtons"><button type="button" onClick={lab.resetFaults}>{t('fault.resetAll')}</button></div>
  <p className="consoleNote">{t('fault.sectionNote')}</p>
 </div>;
}

// Modal dialog available from both Simple and Pro (diagnostics badge).
export function FaultDialog({lab,dialog}){
 const {t,simple}=useUi();
 const d=faultState(lab);
 return <dialog ref={dialog} className="workDialog faultDialog" aria-label={t('fault.title')}>
  <div className="dialogHead"><div><h2>{t('fault.title')}</h2><p>{t('fault.sub')}</p></div><button onClick={()=>dialog.current?.close()} aria-label={t('fault.close')}>×</button></div>
  <div className={'faultSummary sev-'+d.sev} data-testid="fault-summary">
   <b>{t(d.statusKey)}</b>{d.count>0?<span>{t('fault.summary',{n:d.count,loss:d.lossPct})}</span>:<span>{t('fault.active.none')}</span>}
  </div>
  <div className="faultActive" role="region" aria-label={t('fault.active.title')}>
   <h3>{t('fault.active.title')}</h3>
   {d.count===0?<p>{t('fault.active.none')}</p>:<ul>{d.active.map(x=><li key={x.id}><b>{t('fault.'+x.id)} {x.intensity}%</b> — {t(x.symptomKey)} ({t('fault.loss')} −{x.lossPct}%)</li>)}</ul>}
   {d.limpActive&&<p className="faultLimp" role="alert">{t('fault.limpNote')} {t('fault.tempNow',{temp:d.coolant})}</p>}
  </div>
  <div className="faultList">
   {FAULT_KEYS.map(id=><FaultRow key={id} lab={lab} item={d.items.find(x=>x.id===id)} simple={simple}/>)}
  </div>
  <p className="consoleNote">{simple?t('fault.simpleNote'):t('fault.proNote')} {t('fault.sectionNote')}</p>
  <button type="button" className="wide" onClick={lab.resetFaults}>{t('fault.resetAll')}</button>
 </dialog>;
}
