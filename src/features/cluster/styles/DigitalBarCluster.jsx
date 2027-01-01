// Module: features/cluster/styles/DigitalBarCluster — style 2: Digital Bar (full + compact).
import React from 'react';
import {arcPath,segmentedRpmBar} from '../clusterMath.js';
import {fmt0,fmt1} from '../telemetry.js';
export function DigitalBarCluster({m,t}){
 const bar=segmentedRpmBar(m.rpm,m.maxRPM,28);
 const cx=220,cy=150,r=126,span=250,start=-125;
 const segs=bar.segments.map((s,i)=>{
  const a0=start+span*i/bar.count+1.2,a1=start+span*(i+1)/bar.count-1.2;
  return <path key={i} d={arcPath(cx,cy,r,a0,a1)} className={'cbSeg '+s.zone+(s.on?' on':'')}/>;
 });
 return <div className="instrumentCluster" data-cluster-style="digital-bar" data-cluster-view="full">
  <div className="cbGrid">
   <div className="cbSpeed"><small>{t('cluster.speed')}</small><b data-testid="vehicle-speed">{m.speedText}</b><em>km/h</em></div>
   <div className="cbArc">
    <svg viewBox="0 0 440 232" role="img" aria-label={t('cluster.style.digital-bar')}><g>{segs}</g><path d={arcPath(cx,cy,r*0.66,start,start+span)} className="cbArcInner"/></svg>
    <div className="cbArcCenter"><small>{t('cluster.rpm')}</small><b data-testid="analog-rpm">{m.rpmText}</b><span>×1000 · {t('cluster.limit')} {Math.round(m.maxRPM/1000)}</span></div>
   </div>
   <div className="cbGear"><small>{t('cluster.gearLabel')}</small><b data-testid="cluster-gear">{m.gear.cluster}</b><span data-testid="vehicle-gear">{m.gear.secondary}</span></div>
   <div className="cbStats">
    <span><small>{t('cluster.power')}</small><b>{fmt0(m.hp)} hp</b></span>
    <span><small>{t('cluster.nm')}</small><b>{fmt0(m.torque)} Nm</b></span>
    <span><small>{t('cluster.boostShort')}</small><b>{fmt1(m.boost.boost)} bar</b></span>
    <span><small>{t('cluster.oilShort')}</small><b>{fmt1(m.oil.oil)} bar</b></span>
    <span className={m.temp.hot?'hot':''}><small>{t(m.tempLabelKey)}</small><b>{fmt0(m.temp.temp)}°C</b></span>
   </div>
  </div>
 </div>;
}
export function DigitalBarCompact({m,t}){
 const bar=segmentedRpmBar(m.rpm,m.maxRPM,22);
 return <div className="instrumentCluster" data-cluster-style="digital-bar" data-cluster-view="compact">
  <div className="cbCmp">
   <div className="cbCmpSpeed"><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small></div>
   <div className="cbCmpBar"><div className="cbCmpSegs" aria-hidden="true">{bar.segments.map((s,i)=><i key={i} className={s.zone+(s.on?' on':'')}/>)}</div><div className="cbCmpRpm"><b data-testid="analog-rpm">{m.rpmText}</b><small>RPM</small></div></div>
   <div className="cbCmpGear"><b data-testid="cluster-gear">{m.gear.cluster}</b><span data-testid="vehicle-gear">{m.gear.vehicle}</span></div>
  </div>
 </div>;
}

