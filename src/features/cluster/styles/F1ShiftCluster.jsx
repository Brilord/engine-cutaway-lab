// Module: features/cluster/styles/F1ShiftCluster — style 3: F1 Shift-Light (full + compact).
import React from 'react';
import {shiftLightState} from '../clusterMath.js';
import {fmt0,fmt1} from '../telemetry.js';
import {Bar,LedDots} from '../parts/meters.jsx';
export function F1ShiftCluster({m,t}){
 const light=shiftLightState(m.rpm,m.maxRPM,15);
 const delta=m.zeroTo100==null?'—':m.zeroTo100.toFixed(1)+' s';
 return <div className="instrumentCluster" data-cluster-style="f1-shift" data-cluster-view="full">
  <div className="f1Cluster">
   <div className="f1Top"><LedDots leds={light.leds} flash={light.flash}/><span className={'f1Zone zone-'+light.zone}>{t('cluster.rpm')} {Math.round(light.pct*100)}%</span></div>
   <div className="f1Main">
    <div className="f1Side f1Left"><small>{t('cluster.speed')}</small><div><b data-testid="vehicle-speed">{m.speedText}</b><em>km/h</em></div><span>{fmt0(m.hp)} hp · {fmt0(m.torque)} Nm</span></div>
    <div className="f1Gear"><b data-testid="cluster-gear">{m.gear.cluster}</b><span data-testid="vehicle-gear">{m.gear.secondary}</span></div>
    <div className="f1Side f1Right"><small>{t('cluster.rpm')}</small><div><b data-testid="analog-rpm">{m.rpmText}</b><em>rpm</em></div><span>{t('cluster.delta')} {delta}</span></div>
   </div>
   <div className="f1Bottom">
    <Bar label={t('cluster.boostShort')} value={fmt1(m.boost.boost)} unit="bar" pct={m.boost.pct} color="#7fe3a4"/>
    <Bar label={t('cluster.oilShort')} value={fmt1(m.oil.oil)} unit="bar" pct={m.oil.pct} color="#ffc857"/>
    <Bar label={t(m.tempLabelKey)} value={fmt0(m.temp.temp)} unit="°C" pct={m.temp.pct} hot={m.temp.hot} color="#7cd6f5"/>
   </div>
  </div>
 </div>;
}
export function F1ShiftCompact({m,t}){
 const light=shiftLightState(m.rpm,m.maxRPM,15);
 return <div className="instrumentCluster" data-cluster-style="f1-shift" data-cluster-view="compact">
  <div className="f1Compact">
   <LedDots leds={light.leds} flash={light.flash} compact/>
   <div className="f1CmpMain">
    <div><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small></div>
    <div className="f1CmpGear"><b data-testid="cluster-gear">{m.gear.cluster}</b><span data-testid="vehicle-gear">{m.gear.vehicle}</span></div>
    <div><b data-testid="analog-rpm">{m.rpmText}</b><small>RPM</small></div>
   </div>
  </div>
 </div>;
}
