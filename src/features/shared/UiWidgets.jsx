import React,{useState} from 'react';
import {Icon} from '../engine/EngineControls.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {statusBadges,statusSummary} from '../../ui/status.js';
import {termInfo} from '../../ui/i18n/terms.js';

const BADGE_ICON={temp:'thermo',knock:'alert',fuelCut:'fuel',brakeFade:'brake',boost:'gauge'};

// v3.7.0 quiet status: while every system is normal (and nothing is actively boosting)
// the cluster footer shows a single calm "All normal" chip. Warn/danger badges and an
// active boost badge appear clearly when they matter; all five readings fold into one
// popover (tap the chip, a badge, or the "All status" button).
export function StatusBadges({lab}){
 const {t,lang}=useUi();
 const [open,setOpen]=useState(null);
 const badges=statusBadges({spec:lab.spec,bench:lab.bench,power:lab.power,turbo:lab.turbo,vehicle:lab.vehicle,boostLimit:lab.boostLimit});
 const summary=statusSummary(badges);
 const hint=open&&open!=='all'?termInfo(lang,badges.find(b=>b.id===open)?.term||'torque'):null;
 const badgeButton=b=>{const label=t(b.labelKey),status=t(b.statusKey),value=b.value||'';return <button type="button" key={b.id} className={'statusBadge sev-'+b.sev+(open===b.id?' open':'')} aria-pressed={open===b.id}
  aria-label={t('badge.aria',{label,status,value})} title={termInfo(lang,b.term).short}
  onClick={()=>setOpen(o=>o===b.id?null:b.id)}>
  <Icon name={BADGE_ICON[b.id]}/>
  <span className="badgeName">{label}</span><b>{status}</b>{value&&<small>{value}</small>}
  <em className="badgeBar" aria-hidden="true"><i style={{width:Math.round(Math.max(0,Math.min(1,b.pct))*100)+'%'}}/></em>
 </button>;};
 return <div className="statusWrap">
  <div className={'statusBadges'+(summary.quiet?' quiet':'')} role="group" aria-label="Engine status">
   {summary.quiet
    ?<button type="button" className={'statusQuiet'+(open==='all'?' open':'')} aria-pressed={open==='all'} aria-label={t('status.quietAria')} onClick={()=>setOpen(o=>o==='all'?null:'all')}><i className="quietDot" aria-hidden="true"/><span>{t('status.quiet')}</span></button>
    :<>{summary.visible.map(badgeButton)}<button type="button" className={'statusAll'+(open==='all'?' open':'')} aria-pressed={open==='all'} aria-label={t('status.allAria')} title={t('status.details')} onClick={()=>setOpen(o=>o==='all'?null:'all')}><Icon name="list"/></button></>}
  </div>
  {open==='all'&&<div className="badgePop statusPop" role="note">
   <b>{t('status.popTitle')}</b>
   <ul>{badges.map(b=><li key={b.id}><span>{t(b.labelKey)}</span><em>{t(b.statusKey)}{b.value?' · '+b.value:''}</em></li>)}</ul>
   <button type="button" aria-label={t('common.dismiss')} onClick={()=>setOpen(null)}>×</button>
  </div>}
  {hint&&<div className="badgePop" role="note"><b>{hint.term}</b><span>{hint.short}</span><button type="button" aria-label={t('common.dismiss')} onClick={()=>setOpen(null)}>×</button></div>}
 </div>;
}

// One-line quick start tips for first-time users. Dismissible and re-openable.
export function QuickGuide({ev=false}){
 const {t,dismissTips}=useUi();
 return <section className="quickGuide" aria-label={t('tips.title')} role="region">
  <header><b>{t('tips.title')}</b><button type="button" aria-label={t('tips.hide')} onClick={dismissTips}>×</button></header>
  <ul>{[1,2,3,4].map(i=><li key={i}>{i===2&&ev?t('tips.2.ev'):t('tips.'+i)}</li>)}</ul>
 </section>;
}
