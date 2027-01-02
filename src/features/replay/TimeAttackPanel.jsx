// Module: features/replay/TimeAttackPanel — v4.5.0 time attack controls: arm/reset, live lap timer,
// three sector splits with ± deltas against the best lap, live ghost gap, mini speed trace and the
// finished-lap result summary.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {SECTOR_COUNT,formatLapTime,formatDelta} from '../../core/sim/timeAttack.js';

const sign=(v,d=1,unit='')=>{const n=Number(v);if(!Number.isFinite(n))return '—';return (n>0?'+':n<0?'−':'±')+Math.abs(n).toFixed(d)+unit;};
// Small overlay-free SVG trace: current lap (cyan) and best-lap ghost (green dashed) speed vs distance.
export function GhostTrace({trace,ghost,lapLengthM,height=44}){
  const w=200,h=height,pts=(arr)=>{if(!Array.isArray(arr)||arr.length<2)return '';const mx=Math.max(10,...arr,1);return arr.map((v,i)=>`${(i/(arr.length-1)*w).toFixed(1)},${(h-4-(v/mx)*(h-8)).toFixed(1)}`).join(' ');};
  const cur=pts(trace),gh=pts(ghost);
  return <svg className="taTrace" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
    <line x1="0" y1={h-4} x2={w} y2={h-4} stroke="#1d3446" strokeWidth="1"/>
    <line x1={w/3} y1="2" x2={w/3} y2={h-2} stroke="#22405a" strokeWidth="1" strokeDasharray="2 3"/>
    <line x1={2*w/3} y1="2" x2={2*w/3} y2={h-2} stroke="#22405a" strokeWidth="1" strokeDasharray="2 3"/>
    {gh&&<polyline points={gh} fill="none" stroke="#55e5b2" strokeWidth="1.6" strokeDasharray="4 3" strokeLinejoin="round"/>}
    {cur&&<polyline points={cur} fill="none" stroke="#52d4ff" strokeWidth="1.8" strokeLinejoin="round"/>}
    <text x="3" y="10" fill="#6f8ea6" fontSize="7">{lapLengthM} m</text>
  </svg>;
}
function SectorRow({index,split,delta,active}){
  const {t}=useUi();
  return <div className={'taSector'+(split!=null?' done':'')+(active?' active':'')} data-testid={'ta-sector-'+index}>
    <small>S{index}</small>
    <b>{split!=null?formatLapTime(split):'—'}</b>
    <span className={delta==null?'na':delta<=0?'ahead':'behind'}>{delta==null?'':formatDelta(delta)}</span>
  </div>;
}
export function TimeAttackPanel({lab}){
  const {t}=useUi();
  const ta=lab.timeAttack;
  if(!ta)return null;
  const {status,delta,result,best,progress,trace,ghostTrace,lapLengthM,splits,sectorDeltas,lastEvent}=ta;
  const running=status==='running',finished=status==='finished',armed=status==='armed';
  const ghostProgress=delta?.ghostProgress??null;
  return <section className="taPanel" data-testid="time-attack-panel" data-ta-status={status} aria-label={t('timeattack.title')}>
    <div className="panelTitle"><span>{t('timeattack.title')}</span><span className={'taStatus ta-'+status} data-testid="time-attack-status">{t('timeattack.status.'+status)}</span></div>
    <div className="taHead">
      <b className="taClock" data-testid="time-attack-elapsed">{formatLapTime(running||finished?ta.elapsed:0)}</b>
      <div className="taBest"><small>{t('timeattack.best')}</small><b data-testid="time-attack-best">{best?formatLapTime(best.lapTime):'—'}</b></div>
    </div>
    <div className="taProgress" role="progressbar" aria-label={t('timeattack.progressAria')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress*100)} data-testid="time-attack-progress">
      <i style={{width:(progress*100).toFixed(1)+'%'}}/>
      {ghostProgress!=null&&<em className="taGhostMark" style={{left:(ghostProgress*100).toFixed(1)+'%'}} title={t('timeattack.ghost')}/>}
      {[1,2].map(n=><b key={n} style={{left:(n/SECTOR_COUNT*100)+'%'}}/>)}
    </div>
    <div className="taSectors">
      {[0,1,2].map(i=><SectorRow key={i} index={i+1} split={splits[i]??null} delta={sectorDeltas[i]??null} active={running&&sectorDeltas.length===i}/>)}
    </div>
    {running&&delta&&<div className="taGaps" data-testid="time-attack-gaps">
      <span>{t('timeattack.gapTime')} <b className={delta.timeDelta==null?'na':delta.timeDelta<=0?'ahead':'behind'}>{delta.timeDelta==null?'—':formatDelta(delta.timeDelta)}</b></span>
      <span>{t('timeattack.gapDist')} <b className={delta.distanceDelta==null?'na':delta.distanceDelta>=0?'ahead':'behind'}>{sign(delta.distanceDelta,1,' m')}</b></span>
      <span>{t('timeattack.gapSpeed')} <b>{sign(delta.speedDeltaKmh,1,' km/h')}</b></span>
    </div>}
    {(running||finished||trace.length)&&<div className="taTraceWrap"><GhostTrace trace={trace} ghost={ghostTrace} lapLengthM={lapLengthM}/><div className="taTraceLegend"><span className="cur">{t('timeattack.you')}</span><span className="ghost">{t('timeattack.ghost')}</span></div></div>}
    {finished&&result&&<div className={'taResult'+(result.isNewBest?' newBest':'')} data-testid="time-attack-result">
      <b>{result.isNewBest?t('timeattack.newBest'):t('timeattack.finished')}</b>
      <span>{t('timeattack.lap')} <strong>{formatLapTime(result.lapTime)}</strong></span>
      <span>{result.deltaToBest==null?'':t('timeattack.vsBest',{d:formatDelta(result.deltaToBest)})}</span>
    </div>}
    <div className="taButtons">
      <button type="button" className="taArm" data-testid="time-attack-arm" onClick={lab.timeAttackArm} disabled={running}>{armed||running?t('timeattack.armedShort'):t('timeattack.arm')}</button>
      <button type="button" data-testid="time-attack-reset" onClick={lab.timeAttackReset} disabled={status==='idle'}>{t('timeattack.reset')}</button>
      <button type="button" data-testid="time-attack-clear-best" onClick={lab.timeAttackClearBest} disabled={!best}>{t('timeattack.clearBest')}</button>
    </div>
    <p className="consoleNote">{armed?t('timeattack.armedHint'):t('timeattack.note')}</p>
    {lastEvent?.type==='sector'&&running&&<span hidden data-ta-event="sector"/>}
  </section>;
}
export default TimeAttackPanel;
