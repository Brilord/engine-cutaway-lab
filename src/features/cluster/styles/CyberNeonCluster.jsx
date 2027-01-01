// Module: features/cluster/styles/CyberNeonCluster — style 6: Cyber Neon Arc (full + compact).
import React from 'react';
import {arcPath,clamp01,polarPoint,progressArc} from '../clusterMath.js';
import {fmt0,fmt1} from '../telemetry.js';
function NeonArc({kind,pct,label,value,unit,testId}){
 const r=72,start=-140,span=280,d=progressArc(100,100,r,start,span,pct),track=arcPath(100,100,r,start,start+span);
 return <div className={'neonArc '+kind}>
  <svg viewBox="0 0 200 200" aria-hidden="true"><path d={track} className="neonTrack"/><path d={d} className="neonGlow"/><path d={d} className="neonStroke"/>{Array.from({length:11},(_,i)=>{const deg=start+span*i/10,[x1,y1]=polarPoint(100,100,r+9,deg),[x2,y2]=polarPoint(100,100,r+14,deg);return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="neonTick"/>;})}</svg>
  <div className="neonArcCenter"><small>{label}</small><b data-testid={testId}>{value}</b><em>{unit}</em></div>
 </div>;
}
export function CyberNeonCluster({m,t}){
 const speedPct=clamp01(m.kmh/240);
 return <div className="instrumentCluster" data-cluster-style="cyber-neon" data-cluster-view="full">
  <div className="neonGrid">
   <NeonArc kind="cyan" pct={m.rpmPct} label={t('cluster.rpm')} value={m.rpmText} unit={`×1000 · ${t('cluster.limit')} ${Math.round(m.maxRPM/1000)}`} testId="analog-rpm"/>
   <div className="neonCenter">
    <small>{t('cluster.gearLabel')}</small>
    <b className="neonGear" data-testid="cluster-gear">{m.gear.cluster}</b>
    <span className="neonVeh" data-testid="vehicle-gear">{m.gear.secondary}</span>
    <div className="neonStats">
     <span><small>{t('cluster.power')}</small>{fmt0(m.hp)} hp · {fmt0(m.torque)} Nm</span>
     <span><small>{t('cluster.boostShort')}</small>{fmt1(m.boost.boost)} bar</span>
     <span><small>{t('cluster.oilShort')}</small>{fmt1(m.oil.oil)} bar</span>
     <span className={m.temp.hot?'hot':''}><small>{t(m.tempLabelKey)}</small>{fmt0(m.temp.temp)}°C</span>
    </div>
   </div>
   <NeonArc kind="magenta" pct={speedPct} label={t('cluster.speed')} value={m.speedText} unit="km/h" testId="vehicle-speed"/>
  </div>
 </div>;
}
function NeonMiniArc({kind,pct}){
 // v3.14.0: ±108° keeps the mini arc (r=18 around cy=26) inside the 48×34 viewBox; ±130° clipped both ends.
 const d=progressArc(24,26,18,-108,216,pct);
 return <svg viewBox="0 0 48 34" className={'neonMini '+kind} aria-hidden="true"><path d={arcPath(24,26,18,-108,108)} className="neonTrack"/><path d={d} className="neonStroke"/></svg>;
}
export function CyberNeonCompact({m,t}){
 const speedPct=clamp01(m.kmh/240);
 return <div className="instrumentCluster" data-cluster-style="cyber-neon" data-cluster-view="compact">
  <div className="neonCmp">
   <div className="neonCmpArc"><NeonMiniArc kind="cyan" pct={m.rpmPct}/><b data-testid="analog-rpm">{m.rpmText}</b><small>RPM</small></div>
   <div className="neonCmpMid"><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small><span data-testid="vehicle-gear">{m.gear.vehicle}</span></div>
   <div className="neonCmpGear" data-testid="cluster-gear">{m.gear.cluster}</div>
   <div className="neonCmpArc"><NeonMiniArc kind="magenta" pct={speedPct}/><b>{fmt0(m.temp.temp)}°</b><small>{t('cluster.tempShort')}</small></div>
  </div>
 </div>;
}
