// Module: features/cluster/styles/SportGTCluster — style 4: Sport GT (central tach, full + compact).
import React from 'react';
import {rpmScale} from '../AnalogCluster.jsx';
import {arcPath,clamp01,polarPoint,progressArc,ringProgress} from '../clusterMath.js';
import {START,SWEEP,dialAngle,fmt0,fmt1} from '../telemetry.js';
export function SportTach({m,t}){
 const s=rpmScale(m.maxRPM),majorCount=Math.max(1,Math.round(s.max/s.interval)),count=majorCount*5;
 const deg=dialAngle(m.rpm/s.max),redFrom=dialAngle(m.maxRPM*.9/s.max);
 const label=v=>Number((v/1000).toFixed(1));
 return <svg viewBox="0 0 200 200" className="sgtTachSvg" role="img" aria-label={t('cluster.style.sport-gt')}>
  <circle cx="100" cy="100" r="96" className="sgtBezel"/><circle cx="100" cy="100" r="87" className="sgtFace"/>
  <path d={arcPath(100,100,79,START,START+SWEEP)} className="sgtArc"/>
  <path d={arcPath(100,100,79,redFrom,START+SWEEP)} className="sgtRedArc"/>
  {Array.from({length:count+1},(_,i)=>{const major=i%5===0,value=s.max*i/count,d=START+SWEEP*i/count,[x1,y1]=polarPoint(100,100,major?66:72,d),[x2,y2]=polarPoint(100,100,79,d),[lx,ly]=polarPoint(100,100,53,d);return <g key={i}><line x1={x1} y1={y1} x2={x2} y2={y2} className={major?'sgtTick major':'sgtTick'}/>{major&&<text x={lx} y={ly+4.6} textAnchor="middle" className="sgtNum">{label(value)}</text>}</g>;})}
  <text x="100" y="68" textAnchor="middle" className="sgtUnit">RPM × 1000</text>
  <g style={{transform:`rotate(${deg}deg)`,transformOrigin:'100px 100px'}}><path d="M97.6 113 L99 32 L100 21 L101 32 L102.4 113 Z" className="sgtNeedle"/></g>
  <circle cx="100" cy="100" r="7.4" className="sgtHub"/><circle cx="100" cy="100" r="3" className="sgtHubDot"/>
  <rect x="62" y="124" width="76" height="28" rx="4" className="sgtReadoutBox"/>
  <text x="100" y="144.5" textAnchor="middle" className="sgtReadout" data-testid="analog-rpm">{m.rpmText}</text>
  <text x="100" y="170" textAnchor="middle" className="sgtSecondary">{t(m.tempLabelKey)} {fmt0(m.temp.temp)}°C</text>
 </svg>;
}
function SportSpeedDial({m,t}){
 const max=Math.max(160,Math.ceil(Math.max(m.kmh,200)/40)*40),step=40,major=Math.round(max/step),count=major*5;
 const deg=dialAngle(m.kmh/max);
 return <div className="sgtSpeedWrap">
  <svg viewBox="0 0 120 120" className="sgtSpeedSvg" role="img" aria-label={t('cluster.style.sport-gt')}>
   <circle cx="60" cy="60" r="56" className="sgtBezel"/><circle cx="60" cy="60" r="50" className="sgtFace"/>
   <path d={arcPath(60,60,44,-120,120)} className="sgtArc"/>
   {Array.from({length:count+1},(_,i)=>{const maj=i%5===0,d=-120+240*i/count,[x1,y1]=polarPoint(60,60,maj?35:39,d),[x2,y2]=polarPoint(60,60,44,d);return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={maj?'sgtTick major':'sgtTick'}/>;})}
   <g style={{transform:`rotate(${deg}deg)`,transformOrigin:'60px 60px'}}><path d="M58.4 68 L59.3 20 L60 13 L60.7 20 L61.6 68 Z" className="sgtNeedle"/></g>
   <circle cx="60" cy="60" r="4.4" className="sgtHub"/>
  </svg>
  <div className="sgtSpeedCenter"><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small></div>
 </div>;
}
function MiniRing({label,value,unit,pct,color,hot=false}){
 const r=25,ring=ringProgress(pct,r);
 return <div className={'sgtMini'+(hot?' hot':'')}>
  <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r={r} className="sgtMiniTrack"/><circle cx="32" cy="32" r={r} className="sgtMiniArc" style={{stroke:hot?'#ff7668':color,strokeDasharray:`${ring.dash} ${ring.gap}`}} transform="rotate(-90 32 32)"/></svg>
  <div><b>{value}<em>{unit}</em></b><small>{label}</small></div>
 </div>;
}
export function SportGTCluster({m,t}){
 return <div className="instrumentCluster" data-cluster-style="sport-gt" data-cluster-view="full">
  <div className="sgtGrid">
   <div className="sgtSide sgtLeft">
    <SportSpeedDial m={m} t={t}/>
    <div className="sgtGearRow"><b data-testid="cluster-gear">{m.gear.cluster}</b><span data-testid="vehicle-gear">{m.gear.secondary}</span></div>
   </div>
   <div className="sgtTach"><SportTach m={m} t={t}/></div>
   <div className="sgtSide sgtRight">
    <MiniRing label={t('cluster.boostShort')} value={fmt1(m.boost.boost)} unit="bar" pct={m.boost.pct} color="#7fe3a4"/>
    <MiniRing label={t('cluster.oilShort')} value={fmt1(m.oil.oil)} unit="bar" pct={m.oil.pct} color="#ffc857"/>
    <MiniRing label={t('cluster.tempShort')} value={fmt0(m.temp.temp)} unit="°" pct={m.temp.pct} color="#7cd6f5" hot={m.temp.hot}/>
    <div className="sgtPower"><small>{t('cluster.power')}</small><b>{fmt0(m.hp)} hp</b><span>{fmt0(m.torque)} Nm</span></div>
   </div>
  </div>
 </div>;
}
export function SportGTCompact({m,t}){
 // v3.14.0: a 180° sweep whose ends land on the centre line (cy=44) fits the 120×46 viewBox (a 250° sweep was cut off at the bottom).
 const deg=-90+180*clamp01(m.rpmPct);
 return <div className="instrumentCluster" data-cluster-style="sport-gt" data-cluster-view="compact">
  <div className="sgtCmp">
   <div className="sgtCmpLeft"><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small><span data-testid="vehicle-gear">{m.gear.vehicle}</span></div>
   <div className="sgtCmpTach">
    <svg viewBox="0 0 120 46" aria-hidden="true"><path d={arcPath(60,44,38,-90,90)} className="sgtArc"/><path d={progressArc(60,44,38,-90,180,m.rpmPct)} className="sgtCmpProg"/><g style={{transform:`rotate(${deg}deg)`,transformOrigin:'60px 44px'}}><line x1="60" y1="44" x2="60" y2="14" className="sgtCmpNeedle"/></g><circle cx="60" cy="44" r="3" className="sgtHub"/></svg>
    <div className="sgtCmpRpm"><b data-testid="analog-rpm">{m.rpmText}</b><small>RPM</small></div>
   </div>
   <div className="sgtCmpRight"><b data-testid="cluster-gear">{m.gear.cluster}</b><span className={m.temp.hot?'hot':''}>{fmt0(m.temp.temp)}°</span></div>
  </div>
 </div>;
}
