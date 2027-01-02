// Module: features/stage/TimeAttackHud — v4.5.0 time attack glance HUD over the 3D stage.
// Shows the live lap clock, the delta against the best-lap ghost, three sector chips, a progress bar
// with a ghost marker and the result banner when the lap finishes. Hidden while idle.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {SECTOR_COUNT,formatLapTime,formatDelta} from '../../core/sim/timeAttack.js';
export function TimeAttackHud({lab}){
  const {t}=useUi();
  const ta=lab.timeAttack;
  if(!ta||ta.status==='idle')return null;
  const {status,delta,result,best,progress,splits,sectorDeltas,lastEvent}=ta;
  const running=status==='running',finished=status==='finished';
  const gap=delta?.timeDelta??null,ghostProgress=delta?.ghostProgress??null;
  const sector1=lastEvent?.type==='sector'?lastEvent:null;
  void sector1;
  return <div className={'taHud ta-'+status+(result?.isNewBest?' newBest':'')} data-testid="time-attack-hud" data-ta-status={status} data-ta-progress={progress.toFixed(3)} data-ta-delta={gap==null?'':gap.toFixed(2)} role="status" aria-live="off" aria-label={t('timeattack.hudAria',{time:formatLapTime(ta.elapsed),status:t('timeattack.status.'+status)})}>
    <div className="taHudTop"><b>{t('timeattack.short')}</b><span className={'taStatus ta-'+status}>{t('timeattack.status.'+status)}</span></div>
    <div className="taHudClock" data-testid="ta-hud-clock">{formatLapTime(running||finished?ta.elapsed:0)}</div>
    <div className="taHudDelta">
      {gap!=null?<b className={gap<=0?'ahead':'behind'} data-testid="ta-hud-delta">{formatDelta(gap)}</b>:<b className="na" data-testid="ta-hud-delta">{best?t('timeattack.noGap'):t('timeattack.noBest')}</b>}
      {delta?.distanceDelta!=null&&<small>{delta.distanceDelta>=0?'+':'−'}{Math.abs(delta.distanceDelta).toFixed(1)} m</small>}
    </div>
    <div className="taHudBar" aria-hidden="true"><i style={{width:(progress*100).toFixed(1)+'%'}}/>{ghostProgress!=null&&<em style={{left:(ghostProgress*100).toFixed(1)+'%'}}/>}{[1,2].map(n=><b key={n} style={{left:(n/SECTOR_COUNT*100)+'%'}}/>)}</div>
    <div className="taHudSectors">
      {[0,1,2].map(i=><span key={i} className={splits[i]!=null?'done':''+(running&&sectorDeltas.length===i?' active':'')} data-testid={'ta-hud-s'+i}>
        <small>S{i+1}</small>{sectorDeltas[i]!=null?<b className={sectorDeltas[i]<=0?'ahead':'behind'}>{formatDelta(sectorDeltas[i])}</b>:<b className="na">{splits[i]!=null?formatLapTime(splits[i]):'—'}</b>}
      </span>)}
    </div>
    {finished&&result&&<div className="taHudResult" data-testid="ta-hud-result">{result.isNewBest?t('timeattack.newBest'):t('timeattack.lap')} {formatLapTime(result.lapTime)}</div>}
  </div>;
}
export default TimeAttackHud;
