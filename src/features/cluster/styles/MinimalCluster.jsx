// Module: features/cluster/styles/MinimalCluster — style 7: Minimal Clean (full + compact).
import React from 'react';
import {ringProgress} from '../clusterMath.js';
import {fmt0,fmt1} from '../telemetry.js';
export function MinimalCluster({m,t}){
 const ring=ringProgress(m.rpmPct,86);
 return <div className="instrumentCluster" data-cluster-style="minimal" data-cluster-view="full">
  <div className="minGrid">
   <div className="minRing">
    <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="86" className="minTrack"/><circle cx="100" cy="100" r="86" className="minProgress" style={{strokeDasharray:`${ring.dash} ${ring.gap}`}} transform="rotate(-90 100 100)"/><circle cx="100" cy="100" r="72" className="minHairline"/></svg>
    <div className="minRingCenter"><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small><span data-testid="cluster-gear">{m.gear.cluster}</span></div>
   </div>
   <div className="minNumbers">
    <div className="minBig"><small>{t('cluster.rpm')}</small><b data-testid="analog-rpm">{m.rpmText}</b></div>
    <div className="minBig"><small>{t('cluster.power')}</small><b>{fmt0(m.hp)}<em>hp</em></b></div>
    <div className="minSmall"><span>{fmt0(m.torque)} Nm</span><span>{t('cluster.boostShort')} {fmt1(m.boost.boost)} bar</span><span className={m.temp.hot?'hot':''}>{t(m.tempLabelKey)} {fmt0(m.temp.temp)}°C</span><span data-testid="vehicle-gear">{m.gear.secondary}</span></div>
   </div>
  </div>
 </div>;
}
export function MinimalCompact({m,t}){
 const ring=ringProgress(m.rpmPct,17);
 return <div className="instrumentCluster" data-cluster-style="minimal" data-cluster-view="compact">
  <div className="minCmp">
   <div className="minCmpRing"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" className="minTrack"/><circle cx="20" cy="20" r="17" className="minProgress" style={{strokeDasharray:`${ring.dash} ${ring.gap}`}} transform="rotate(-90 20 20)"/></svg><b data-testid="vehicle-speed">{m.speedText}</b></div>
   <div className="minCmpNums"><small>km/h</small><b data-testid="analog-rpm">{m.rpmText}<em>rpm</em></b><span>{fmt0(m.hp)} hp</span></div>
   <div className="minCmpGear" data-testid="cluster-gear">{m.gear.cluster}</div>
   <span className="minCmpVeh" data-testid="vehicle-gear">{m.gear.vehicle}</span>
  </div>
 </div>;
}
