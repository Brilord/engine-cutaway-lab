// Module: features/cluster/styles/JdmAmberCluster — style 5: JDM Retro Amber (full + compact).
import React from 'react';
import {rpmScale} from '../AnalogCluster.jsx';
import {arcPath,polarPoint,segmentedRpmBar} from '../clusterMath.js';
import {START,SWEEP,dialAngle,fmt0,fmt1} from '../telemetry.js';
function ticksFor(max,majorStep,per=5){const majorCount=Math.max(1,Math.round(max/majorStep)),count=majorCount*per;return {count,majorStep,ticks:Array.from({length:count+1},(_,i)=>({i,major:i%per===0,value:max*i/count,deg:START+SWEEP*i/count}))};}
function AmberDial({value,max,majorStep,unit,label,readout,readoutTestId,secondary,secondaryTestId,warning=false,formatNumber}){
 const tk=ticksFor(max,majorStep),deg=dialAngle(value/max),redFrom=dialAngle(.9);
 return <div className="jdmDialWrap" role="img" aria-label={label}>
  <svg viewBox="0 0 200 200" className="jdmDial" aria-hidden="true">
   <circle cx="100" cy="100" r="97" className="jdmBezel"/><circle cx="100" cy="100" r="88" className="jdmFace"/>
   <path d={arcPath(100,100,80,START,START+SWEEP)} className="jdmArc"/>
   <path d={arcPath(100,100,80,redFrom,START+SWEEP)} className="jdmRedArc"/>
   {tk.ticks.map(p=>{const [x1,y1]=polarPoint(100,100,p.major?67:74,p.deg),[x2,y2]=polarPoint(100,100,80,p.deg),[lx,ly]=polarPoint(100,100,55,p.deg);return <g key={p.i}><line x1={x1} y1={y1} x2={x2} y2={y2} className={p.major?'jdmTick major':'jdmTick'}/>{p.major&&<text x={lx} y={ly+4.4} textAnchor="middle" className="jdmNum">{formatNumber?formatNumber(p.value):Math.round(p.value/1000)}</text>}</g>;})}
   <text x="100" y="72" textAnchor="middle" className="jdmUnit">{unit}</text>
   <g style={{transform:`rotate(${deg}deg)`,transformOrigin:'100px 100px'}}><path d="M97.4 114 L98.8 33 L100 22 L101.2 33 L102.6 114 Z" className="jdmNeedle"/></g>
   <circle cx="100" cy="100" r="7" className="jdmHub"/><circle cx="100" cy="100" r="3" className="jdmHubDot"/>
   <rect x="59" y="122" width="82" height="30" rx="4" className="jdmReadoutBox"/>
   <text x="100" y="144" textAnchor="middle" className="jdmReadout" data-testid={readoutTestId}>{readout}</text>
   <text x="100" y="170" textAnchor="middle" className={'jdmSecondary'+(warning?' hot':'')} data-testid={secondaryTestId}>{secondary}</text>
  </svg>
 </div>;
}
function JdmMini({label,value,pct,hot=false}){
 const lit=Math.round(clamp01(pct)*10);
 return <div className={'jdmMini'+(hot?' hot':'')}><span><small>{label}</small><b>{value}</b></span><div className="jdmMiniTicks" aria-hidden="true">{Array.from({length:10},(_,i)=><i key={i} className={i<lit?'on':''}/>)}</div></div>;
}
export function JdmAmberCluster({m,t}){
 const s=rpmScale(m.maxRPM),speedMax=Math.max(160,Math.ceil(Math.max(m.kmh,200)/40)*40);
 return <div className="instrumentCluster" data-cluster-style="jdm-amber" data-cluster-view="full">
  <div className="jdmGrid">
   <AmberDial value={m.rpm} max={s.max} majorStep={s.interval===200?1000:s.interval} unit="RPM × 1000" label={`${t('cluster.style.jdm-amber')} — ${t('cluster.rpm')}`} readout={m.rpmText} readoutTestId="analog-rpm" secondary={`${t(m.tempLabelKey)} ${fmt0(m.temp.temp)}°C`} warning={m.temp.hot} formatNumber={v=>Number((v/1000).toFixed(1))}/>
   <div className="jdmCenter">
    <div className="jdmPower"><b>{fmt0(m.hp)}</b><small>hp · {fmt0(m.torque)} Nm</small></div>
    <div className="jdmGear"><b data-testid="cluster-gear">{m.gear.cluster}</b><span>{t('cluster.gearLabel')}</span></div>
    <span className="jdmVehGear" data-testid="vehicle-gear">{m.gear.secondary}</span>
    <div className="jdmMinis">
     <JdmMini label={t('cluster.boostShort')} value={`${fmt1(m.boost.boost)} bar`} pct={m.boost.pct}/>
     <JdmMini label={t('cluster.oilShort')} value={`${fmt1(m.oil.oil)} bar`} pct={m.oil.pct}/>
     <JdmMini label={t('cluster.tempShort')} value={`${fmt0(m.temp.temp)}°C`} pct={m.temp.pct} hot={m.temp.hot}/>
    </div>
   </div>
   <AmberDial value={m.kmh} max={speedMax} majorStep={40} unit="km/h" label={`${t('cluster.style.jdm-amber')} — ${t('cluster.speed')}`} readout={m.speedText} readoutTestId="vehicle-speed" secondary={m.gear.secondary} secondaryTestId="vehicle-gear" formatNumber={v=>Math.round(v)}/>
  </div>
 </div>;
}
export function JdmAmberCompact({m,t}){
 const bar=segmentedRpmBar(m.rpm,m.maxRPM,14);
 return <div className="instrumentCluster" data-cluster-style="jdm-amber" data-cluster-view="compact">
  <div className="jdmCmp">
   <div className="jdmCmpTach"><div className="jdmCmpTicks" aria-hidden="true">{bar.segments.map((s,i)=><i key={i} className={s.on?'on':''}/>)}</div><div><b data-testid="analog-rpm">{m.rpmText}</b><small>RPM</small></div></div>
   <div className="jdmCmpSpeed"><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small></div>
   <div className="jdmCmpGear"><b data-testid="cluster-gear">{m.gear.cluster}</b><span data-testid="vehicle-gear">{m.gear.vehicle}</span></div>
   <div className={'jdmCmpTemp'+(m.temp.hot?' hot':'')}><i/><span>{fmt0(m.temp.temp)}°</span></div>
  </div>
 </div>;
}
