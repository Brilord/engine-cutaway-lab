import React from 'react';
import {Icon} from '../engine/EngineControls.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {CLUSTER_STYLES,CLUSTER_STYLE_META} from './registry.js';
import {arcPath,polarPoint} from './clusterMath.js';
import {closeOnBackdropClick} from '../../ui/dialogUtils.js';

// Miniature static previews for the cluster picker: each one uses the same visual
// language (colours, dial shapes, type) as the live style it represents.
export function ClusterPreview({id}){
 const common={viewBox:'0 0 140 56',className:'cpSvg','aria-hidden':'true'};
 if(id==='classic')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgClassic"/>
  {[36,104].map((cx,i)=><g key={cx}><circle cx={cx} cy="28" r="19" className="cpDialFace"/><circle cx={cx} cy="28" r="16.5" className="cpDialRing"/>{Array.from({length:7},(_,k)=>{const d=-120+240*k/6,[x1,y1]=polarPoint(cx,28,14,d),[x2,y2]=polarPoint(cx,28,16.5,d);return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} className="cpDialTick"/>;})}<line x1={cx} y1={28} x2={cx+(i?9:-7)} y2={28+(i?8:-9)} className="cpRedNeedle"/></g>)}
  <text x="70" y="31" textAnchor="middle" className="cpTextMint">3</text>
 </svg>;
 if(id==='digital-bar')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgDark"/>
  {Array.from({length:15},(_,k)=>{const d=-128+256*k/14+4,a0=d,a1=-128+256*(k+1)/14-4;return <path key={k} d={arcPath(74,48,36,a0,a1)} className={'cpSeg '+(k<9?'lit ':'')+(k>=12?'red':k>=10?'amber':'cool')}/>;})}
  <text x="24" y="34" className="cpTextCool cpSmallNum">86</text><text x="74" y="38" textAnchor="middle" className="cpTextWhite cpMidNum">5,200</text><text x="114" y="34" className="cpTextWhite cpMidNum">4</text>
 </svg>;
 if(id==='f1-shift')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgF1"/>
  {Array.from({length:11},(_,k)=><circle key={k} cx={27+k*8.6} cy="11" r="3" className={k<8?(k<4?'cpLed green':k<7?'cpLed amber':'cpLed red'):'cpLed off'}/>)}
  <text x="28" y="38" className="cpTextWhite cpSmallNum">86</text><text x="70" y="43" textAnchor="middle" className="cpF1Gear">4</text><text x="112" y="35" textAnchor="middle" className="cpTextWhite cpTiny">5,200</text><rect x="98" y="41" width="28" height="4" rx="2" className="cpBarTrack"/><rect x="98" y="41" width="20" height="4" rx="2" className="cpBarFill green"/>
 </svg>;
 if(id==='sport-gt')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgDark"/>
  <circle cx="70" cy="28" r="24" className="cpDialFace"/><circle cx="70" cy="28" r="21" className="cpDialRing"/><path d={arcPath(70,28,18,120,255)} className="cpRedArc"/>
  <line x1="70" y1="28" x2="84" y2="17" className="cpOrangeNeedle"/><circle cx="70" cy="28" r="2.6" className="cpHub"/>
  {[22,118].map(cx=><g key={cx}><circle cx={cx} cy="28" r="13" className="cpDialFace"/><circle cx={cx} cy="28" r="11" className="cpDialRing"/><line x1={cx} y1={28} x2={cx+6} y2={21} className="cpOrangeNeedle"/></g>)}
  <text x="70" y="49" textAnchor="middle" className="cpTextWhite cpTiny">5,200</text>
 </svg>;
 if(id==='jdm-amber')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgAmber"/>
  {[34,106].map((cx,i)=><g key={cx}><circle cx={cx} cy="28" r="19" className="cpAmberFace"/><circle cx={cx} cy="28" r="16" className="cpAmberRing"/>{Array.from({length:7},(_,k)=>{const d=-125+250*k/6,[x1,y1]=polarPoint(cx,28,13,d),[x2,y2]=polarPoint(cx,28,16,d);return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} className="cpAmberTick"/>;})}<line x1={cx} y1={28} x2={cx+(i?8:-8)} y2={28+(i?6:-8)} className="cpAmberNeedle"/></g>)}
  <text x="70" y="32" textAnchor="middle" className="cpAmberText">3</text>
 </svg>;
 if(id==='cyber-neon')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgNeon"/>
  <path d={arcPath(36,32,21,-140,140)} className="cpNeonTrack"/><path d={arcPath(36,32,21,-140,50)} className="cpNeonCyan"/>
  <path d={arcPath(104,32,21,-140,140)} className="cpNeonTrack"/><path d={arcPath(104,32,21,-140,75)} className="cpNeonMagenta"/>
  <text x="36" y="34" textAnchor="middle" className="cpTextCyan cpTiny">5,200</text><text x="104" y="34" textAnchor="middle" className="cpTextMagenta cpTiny">86</text><text x="70" y="35" textAnchor="middle" className="cpNeonGear">4</text>
 </svg>;
 if(id==='minimal')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgDark"/>
  <circle cx="44" cy="28" r="19" className="cpMinTrack"/><circle cx="44" cy="28" r="19" className="cpMinRing"/>
  <text x="44" y="32" textAnchor="middle" className="cpTextWhite cpMidNum">86</text>
  <text x="74" y="23" className="cpTextWhite cpSmallNum">5,200</text><text x="74" y="36" className="cpTextMint cpTiny">128 hp</text><text x="74" y="46" className="cpTextDim cpTiny">3,450 rpm · D4</text>
 </svg>;
 if(id==='track')return <svg {...common}>
  <rect x="2" y="2" width="136" height="52" rx="6" className="cpBgTrack"/>
  <circle cx="26" cy="28" r="19" className="cpTrack"/><circle cx="26" cy="28" r="19" className="cpTrackRing green" strokeDasharray="80 120" transform="rotate(-90 26 28)"/>
  <circle cx="26" cy="28" r="13" className="cpTrack"/><circle cx="26" cy="28" r="13" className="cpTrackRing cyan" strokeDasharray="35 100" transform="rotate(-90 26 28)"/>
  <g transform="translate(56,11)">{[['green',44],['yellow',30],['cyan',36]].map(([c,w],k)=><g key={c} transform={`translate(0,${k*11})`}><rect width="70" height="6" rx="3" className="cpBarTrack"/><rect width={w} height="6" rx="3" className={`cpBarFill ${c}`}/></g>)}</g>
  <rect x="56" y="44" width="34" height="4" rx="2" className="cpBarFill green"/><rect x="92" y="44" width="18" height="4" rx="2" className="cpBarFill red"/>
 </svg>;
 return <svg {...common}><rect x="2" y="2" width="136" height="52" rx="6" className="cpBgDark"/></svg>;
}

// Compact pill in the cluster footer: tap to open the visual picker, tap ⇄ to cycle.
export function ClusterStyleChip({onOpen}){
 const {t,clusterStyle,cycleClusterStyle}=useUi();
 const meta=CLUSTER_STYLE_META[clusterStyle]||CLUSTER_STYLE_META.classic;
 return <div className="clusterStyleChip" role="group" aria-label={t('cluster.title')}>
  <button type="button" className="clusterStyleMain" onClick={onOpen} aria-haspopup="dialog" aria-label={t('cluster.switchAria',{name:t(meta.nameKey)})} title={t('cluster.title')}>
   <Icon name="gauge"/><span className="clusterStyleLabel">{t('cluster.button')}</span><span className="clusterStyleSep" aria-hidden="true">·</span><span className="clusterStyleName">{t(meta.shortKey)}</span><span className="clusterStyleCaret" aria-hidden="true">⌄</span>
  </button>
  <button type="button" className="clusterStyleNext" onClick={()=>cycleClusterStyle(1)} aria-label={t('cluster.nextAria')} title={t('cluster.next')}><Icon name="switch"/></button>
 </div>;
}

export function ClusterPickerDialog({dialog}){
 const {t,clusterStyle,setClusterStyle}=useUi();
 const pick=id=>{setClusterStyle(id);dialog.current?.close();};
 return <dialog ref={dialog} className="workDialog clusterDialog" aria-label={t('cluster.title')} onClick={closeOnBackdropClick}>
  <div className="dialogHead"><div><h2>{t('cluster.title')}</h2><p>{t('cluster.sub')}</p></div><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('cluster.close')}>×</button></div>
  <div className="clusterGrid" role="listbox" aria-label={t('cluster.listAria')}>
   {CLUSTER_STYLES.map(meta=>{
    const selected=meta.id===clusterStyle;
    return <button type="button" key={meta.id} role="option" aria-selected={selected} className={'clusterOption'+(selected?' selected':'')} data-cluster-option={meta.id} onClick={()=>pick(meta.id)}>
     <span className="clusterPreview"><ClusterPreview id={meta.id}/></span>
     <span className="clusterOptionText"><b>{t(meta.nameKey)}</b><small>{t(meta.descKey)}</small></span>
     {selected&&<i className="clusterCheck" aria-hidden="true">✓</i>}
    </button>;
   })}
  </div>
  <p className="clusterNote">{t('cluster.note')}</p>
 </dialog>;
}
