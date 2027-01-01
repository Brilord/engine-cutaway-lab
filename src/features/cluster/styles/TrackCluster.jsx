// Module: features/cluster/styles/TrackCluster — style 8: Track Telemetry (full + compact).
import React from 'react';
import {clamp01,polarPoint,ringProgress} from '../clusterMath.js';
import {fmt0,fmt1} from '../telemetry.js';
import {Bar} from '../parts/meters.jsx';
function TrackRings({m}){
 const r1=78,o=ringProgress(m.rpmPct,r1),r2=60,i=ringProgress(clamp01(m.kmh/240),r2);
 const rpmColor=m.rpmPct>=.9?'#ff6b5e':m.rpmPct>=.78?'#ffc857':'#6fe3a1';
 return <div className="trkRingWrap">
  <svg viewBox="0 0 180 180" aria-hidden="true">
   <circle cx="90" cy="90" r={r1} className="trkTrack"/><circle cx="90" cy="90" r={r1} className="trkRing" style={{stroke:rpmColor,strokeDasharray:`${o.dash} ${o.gap}`}} transform="rotate(-90 90 90)"/>
   <circle cx="90" cy="90" r={r2} className="trkTrack"/><circle cx="90" cy="90" r={r2} className="trkRing inner" style={{strokeDasharray:`${i.dash} ${i.gap}`}} transform="rotate(-90 90 90)"/>
   {Array.from({length:12},(_,k)=>{const deg=k*30,[x1,y1]=polarPoint(90,90,r1+6,deg),[x2,y2]=polarPoint(90,90,r1+10,deg);return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} className="trkTick"/>;})}
  </svg>
  <div className="trkRingCenter"><b data-testid="analog-rpm">{m.rpmText}</b><small>RPM</small><em data-testid="vehicle-speed">{m.speedText} km/h</em></div>
  <div className="trkGear" data-testid="cluster-gear">{m.gear.cluster}</div>
 </div>;
}
function TrackBars({m,t}){
 return <div className="trkBars">
  <Bar label={t('cluster.boostShort')} value={fmt1(m.boost.boost)} unit="bar" pct={m.boost.pct} color="#6fe3a1"/>
  <Bar label={t('cluster.oilShort')} value={fmt1(m.oil.oil)} unit="bar" pct={m.oil.pct} color="#ffc857"/>
  <Bar label={t(m.tempLabelKey)} value={fmt0(m.temp.temp)} unit="°C" pct={m.temp.pct} hot={m.temp.hot} color="#7cd6f5"/>
  <div className="trkPedals">
   <div><span>{t('cluster.throttle')}</span><i><em className="thr" style={{width:Math.round(m.pedals.throttle*100)+'%'}}/></i><b>{Math.round(m.pedals.throttle*100)}%</b></div>
   <div><span>{t('cluster.brake')}</span><i><em className="brk" style={{width:Math.round(m.pedals.brake*100)+'%'}}/></i><b>{Math.round(m.pedals.brake*100)}%</b></div>
  </div>
  <span className="trkSecondary" data-testid="vehicle-gear">{m.gear.secondary}</span>
 </div>;
}
export function TrackCluster({m,t}){
 return <div className="instrumentCluster" data-cluster-style="track" data-cluster-view="full">
  <div className="trkGrid">
   <TrackRings m={m}/>
   <div className="trkTiles">
    <div><small>{t('cluster.power')}</small><b>{fmt0(m.hp)} <em>hp</em></b><span>{fmt0(m.torque)} Nm</span></div>
    <div><small>{t('cluster.zeroTo100')}</small><b>{m.zeroTo100==null?'—':m.zeroTo100.toFixed(1)+' s'}</b><span>{m.selector} · {m.gear.cluster}</span></div>
    <div><small>{t('stage.meter.trip')}</small><b>{m.tripKm.toFixed(2)} <em>km</em></b><span>{t('stage.meter.fuel')} {fmt1(m.fuelL)} L</span></div>
   </div>
   <TrackBars m={m} t={t}/>
  </div>
 </div>;
}
export function TrackCompact({m,t}){
 const o=ringProgress(m.rpmPct,18),i=ringProgress(clamp01(m.kmh/240),13);
 const rpmColor=m.rpmPct>=.9?'#ff6b5e':m.rpmPct>=.78?'#ffc857':'#6fe3a1';
 return <div className="instrumentCluster" data-cluster-style="track" data-cluster-view="compact">
  <div className="trkCmp">
   <div className="trkCmpRing"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" className="trkTrack"/><circle cx="22" cy="22" r="18" className="trkRing" style={{stroke:rpmColor,strokeDasharray:`${o.dash} ${o.gap}`}} transform="rotate(-90 22 22)"/><circle cx="22" cy="22" r="13" className="trkTrack"/><circle cx="22" cy="22" r="13" className="trkRing inner" style={{strokeDasharray:`${i.dash} ${i.gap}`}} transform="rotate(-90 22 22)"/></svg><b data-testid="vehicle-speed">{m.speedText}</b></div>
   <div className="trkCmpNums"><b data-testid="analog-rpm">{m.rpmText}<small>RPM</small></b><span>{fmt0(m.hp)} hp</span></div>
   <div className="trkCmpGear" data-testid="cluster-gear">{m.gear.cluster}</div>
   <div className="trkCmpBars"><i><em className="thr" style={{width:Math.round(m.pedals.throttle*100)+'%'}}/></i><i><em className="brk" style={{width:Math.round(m.pedals.brake*100)+'%'}}/></i></div>
   <span className="trkCmpVeh" data-testid="vehicle-gear">{m.gear.vehicle}</span>
  </div>
 </div>;
}
