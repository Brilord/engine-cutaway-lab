import React,{useState} from 'react';
import {Icon} from './EngineControls.jsx';
import {useUi} from './UiContext.jsx';
import {statusBadges,termInfo} from './uiPrefs.js';

const BADGE_ICON={temp:'thermo',knock:'alert',fuelCut:'fuel',brakeFade:'brake',boost:'gauge'};

// Five colour-coded status badges (normal / caution / danger) for overheat, knock,
// fuel cut, brake fade and boost. Tap a badge for its plain-language meaning.
export function StatusBadges({lab}){
 const {t,lang}=useUi();
 const [open,setOpen]=useState(null);
 const badges=statusBadges({spec:lab.spec,bench:lab.bench,power:lab.power,turbo:lab.turbo,vehicle:lab.vehicle,boostLimit:lab.boostLimit});
 const hint=open?termInfo(lang,badges.find(b=>b.id===open)?.term||'torque'):null;
 return <div className="statusWrap">
  <div className="statusBadges" role="group" aria-label="Engine status">
   {badges.map(b=>{
    const label=t(b.labelKey),status=t(b.statusKey),value=b.value||'';
    return <button type="button" key={b.id} className={'statusBadge sev-'+b.sev+(open===b.id?' open':'')} aria-pressed={open===b.id}
     aria-label={t('badge.aria',{label,status,value})} title={termInfo(lang,b.term).short}
     onClick={()=>setOpen(o=>o===b.id?null:b.id)}>
     <Icon name={BADGE_ICON[b.id]}/>
     <span className="badgeName">{label}</span><b>{status}</b>{value&&<small>{value}</small>}
     <em className="badgeBar" aria-hidden="true"><i style={{width:Math.round(Math.max(0,Math.min(1,b.pct))*100)+'%'}}/></em>
    </button>;
   })}
  </div>
  {hint&&<div className="badgePop" role="note"><b>{hint.term}</b><span>{hint.short}</span><button type="button" aria-label={t('common.dismiss')} onClick={()=>setOpen(null)}>×</button></div>}
 </div>;
}

// One-line quick start tips for first-time users. Dismissible and re-openable.
export function QuickGuide(){
 const {t,dismissTips}=useUi();
 return <section className="quickGuide" aria-label={t('tips.title')} role="region">
  <header><b>{t('tips.title')}</b><button type="button" aria-label={t('tips.hide')} onClick={dismissTips}>×</button></header>
  <ul>{[1,2,3,4].map(i=><li key={i}>{t('tips.'+i)}</li>)}</ul>
 </section>;
}
