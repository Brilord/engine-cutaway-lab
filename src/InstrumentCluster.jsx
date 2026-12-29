import React,{useEffect,useRef,useState} from 'react';
import {Gauge,SpeedGauge,rpmScale} from './AnalogCluster.jsx';
import {useUi} from './UiContext.jsx';
import {vehicleSpec} from './core/drivetrain/vehicle.js';
import {CLUSTER_STYLE_IDS,arcPath,boostGauge,clamp01,displaySpeed,formatRpm,formatSpeed,gearTexts,nextClusterStyle,normalizeClusterStyle,oilGauge,pedalLoad,polarPoint,progressArc,ringProgress,rpmRatio,segmentedRpmBar,shiftLightState,temperatureGauge} from './clusterStyles.js';

const START=-135,SWEEP=270;
const fmt0=n=>Number(n||0).toFixed(0);
const fmt1=n=>(Number.isFinite(Number(n))?Number(n):0).toFixed(1);
const dialAngle=frac=>START+SWEEP*clamp01(frac);

// One shared reading of all live telemetry, so every style shows identical numbers.
function makeTelemetry(lab){
 const {engine={},spec={},power={},turbo={},bench={},vehicle={},output={},meter={},throttle=0,brake=0,selector='D',paused=false}=lab||{};
 const maxRPM=Number(spec.maxRPM)||8000;
 const rpm=Math.max(0,Number(power.rpm)||0);
 const kmh=displaySpeed(vehicle);
 const hybrid=!!engine.hybrid||!!spec.vehicleProfile?.powerSplit;
 const stationary=!!vehicleSpec(spec,!!engine.hybrid).transmission.bench;
 const air=spec.coolingType==='air';
 const temp=air?(bench.thermal?.blockTemp??bench.coolant??25):(bench.coolant??25);
 const warningTemperature=air?180:110;
 const gear=gearTexts({selector,gear:vehicle.gear,hybrid,stationary,shiftTime:vehicle.shiftTime||0});
 return {
  engine,spec,power,turbo,bench,vehicle,output,meter,
  rpm,maxRPM,n:Math.round(rpm),rpmText:formatRpm(rpm),rpmPct:rpmRatio(rpm,maxRPM),
  kmh,speedText:formatSpeed(kmh),
  hp:Number(output.hp)||0,torque:Number(output.torque)||0,
  boost:boostGauge(turbo.boost,lab?.boostLimit),oil:oilGauge(bench.oilPressure),
  temp:temperatureGauge(temp,warningTemperature),tempLabelKey:air?'stage.meter.metal':'stage.meter.coolant',air,
  gear,hybrid,stationary,selector,paused:!!paused,running:!!power.combustion,
  shiftTime:Number(vehicle.shiftTime)||0,
  pedals:pedalLoad(throttle,brake),
  tripKm:(Number(vehicle.distance)||0)/1000,fuelL:Number(meter.fuelL)||0,
  zeroTo100:Number.isFinite(vehicle.zeroTo100)?vehicle.zeroTo100:null,
  boostLimit:Math.max(.1,Number(lab?.boostLimit)||1),
 };
}

// ---------- style 1: Classic Analog (existing dials, untouched markup) ----------
function ClassicCluster({lab}){
 const {t}=useUi();
 const [meterPage,setMeterPage]=useState(0),swipe=useRef(null);
 const {engine,spec,power,bench,vehicle,selector,turbo,output,tune,rates,paused}=lab;
 const temp=spec.coolingType==='air'?bench.thermal.blockTemp:bench.coolant;
 const stationary=vehicleSpec(spec,engine.hybrid).transmission.bench;
 const {simple}=useUi();
 return <div className="instrumentCluster" data-cluster-style="classic">
  <div className="clusterDial"><Gauge rpm={lab.rpm} maxRPM={spec.maxRPM} coolant={temp} temperatureLabel={spec.coolingType==='air'?'METAL':'COOLANT'} warningTemperature={spec.coolingType==='air'?180:110}/></div>
  <div className="clusterCenter" onPointerDown={e=>swipe.current=e.clientX} onPointerUp={e=>{if(swipe.current!=null&&Math.abs(e.clientX-swipe.current)>24)setMeterPage(p=>1-p);swipe.current=null;}} onPointerCancel={()=>swipe.current=null}>
   <div className="clusterPower"><strong>{fmt0(output.hp)}</strong><span>hp</span><small>{fmt0(output.torque)} Nm</small></div>
   <div className="clusterGear" data-testid="cluster-gear">{stationary?'N':selector==='D'?(spec.vehicleProfile?.powerSplit||engine.hybrid?'D':'D'+vehicle.gear):selector}<span>{vehicle.shiftTime>0?t('stage.shifting'):stationary?t('stage.bench'):t('stage.gear')}</span></div>
   {simple&&<div className="simpleReadout"><div><b>{fmt0(displaySpeed(vehicle))}</b><small>km/h</small></div><div><b>{fmt0(lab.rpm)}</b><small>RPM</small></div><div><b>{fmt0(output.hp)}</b><small>hp</small></div></div>}
   <div className="miniMeters">{meterPage===0?<><div><span>{t('stage.meter.boost')}</span><b>{fmt1(turbo.boost)} <small>bar</small></b><i><em style={{width:Math.min(100,turbo.boost/Math.max(.1,lab.boostLimit||1)*100)+'%'}}/></i></div><div><span>{t('stage.meter.oil')}</span><b>{fmt1(bench.oilPressure)} <small>bar</small></b><i><em style={{width:Math.min(100,bench.oilPressure/7*100)+'%'}}/></i></div><div><span>{t(spec.coolingType==='air'?'stage.meter.metal':'stage.meter.coolant')}</span><b>{fmt0(temp)}<small>°C</small></b><i><em style={{width:Math.min(100,temp/(spec.coolingType==='air'?245:150)*100)+'%',background:temp>=(spec.coolingType==='air'?180:110)?'#f07768':undefined}}/></i></div></>:<><div><span>{t('stage.meter.trip')}</span><b>{(vehicle.distance/1000).toFixed(2)} <small>km</small></b></div><div><span>0–100</span><b>{vehicle.zeroTo100==null?'—':vehicle.zeroTo100.toFixed(1)} <small>s</small></b></div><div><span>{t('stage.meter.fuel')}</span><b>{fmt1(lab.meter.fuelL)} <small>L</small></b></div></>}</div>
   <button className="meterPage" aria-label={t('stage.meter.page')} onClick={()=>setMeterPage(p=>1-p)}><span className={meterPage===0?'active':''}/><span className={meterPage===1?'active':''}/></button>
  </div>
  <button className="stageDrive stageSpeedDial clusterDial" onClick={()=>lab.selectTab('drive')} aria-label={t('stage.meter.speedAria')}><SpeedGauge vehicle={vehicle} selector={selector} hybrid={engine.hybrid||!!spec.vehicleProfile?.powerSplit} spec={spec} aeroMode={tune.aeroMode}/></button>
 </div>;
}

// ---------- shared mini meters ----------
function Bar({label,value,unit,pct,color='#85cdb4',hot=false,className=''}){
 return <div className={'clBar '+className+(hot?' hot':'')}>
  <span><small>{label}</small><b>{value}<em>{unit}</em></b></span>
  <i><em style={{width:Math.round(clamp01(pct)*100)+'%',background:hot?'#ff7668':color}}/></i>
 </div>;
}
function LedDots({leds,flash,compact=false}){
 return <div className={'f1Leds'+(flash?' flash':'')+(compact?' compactLeds':'')} aria-hidden="true">{leds.map((l,i)=><i key={i} className={(l.on?'on ':'')+l.zone}/>)}</div>;
}

// ---------- style 2: Digital Bar ----------
function DigitalBarCluster({m,t}){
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
function DigitalBarCompact({m,t}){
 const bar=segmentedRpmBar(m.rpm,m.maxRPM,22);
 return <div className="instrumentCluster" data-cluster-style="digital-bar" data-cluster-view="compact">
  <div className="cbCmp">
   <div className="cbCmpSpeed"><b data-testid="vehicle-speed">{m.speedText}</b><small>km/h</small></div>
   <div className="cbCmpBar"><div className="cbCmpSegs" aria-hidden="true">{bar.segments.map((s,i)=><i key={i} className={s.zone+(s.on?' on':'')}/>)}</div><div className="cbCmpRpm"><b data-testid="analog-rpm">{m.rpmText}</b><small>RPM</small></div></div>
   <div className="cbCmpGear"><b data-testid="cluster-gear">{m.gear.cluster}</b><span data-testid="vehicle-gear">{m.gear.vehicle}</span></div>
  </div>
 </div>;
}

// ---------- style 3: F1 Shift-Light ----------
function F1ShiftCluster({m,t}){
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
function F1ShiftCompact({m,t}){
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

// ---------- style 4: Sport GT (central tach) ----------
function SportTach({m,t}){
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
function SportGTCluster({m,t}){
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
function SportGTCompact({m,t}){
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

// ---------- style 5: JDM Retro Amber ----------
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
function JdmAmberCluster({m,t}){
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
function JdmAmberCompact({m,t}){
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

// ---------- style 6: Cyber Neon Arc ----------
function NeonArc({kind,pct,label,value,unit,testId}){
 const r=72,start=-140,span=280,d=progressArc(100,100,r,start,span,pct),track=arcPath(100,100,r,start,start+span);
 return <div className={'neonArc '+kind}>
  <svg viewBox="0 0 200 200" aria-hidden="true"><path d={track} className="neonTrack"/><path d={d} className="neonGlow"/><path d={d} className="neonStroke"/>{Array.from({length:11},(_,i)=>{const deg=start+span*i/10,[x1,y1]=polarPoint(100,100,r+9,deg),[x2,y2]=polarPoint(100,100,r+14,deg);return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="neonTick"/>;})}</svg>
  <div className="neonArcCenter"><small>{label}</small><b data-testid={testId}>{value}</b><em>{unit}</em></div>
 </div>;
}
function CyberNeonCluster({m,t}){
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
function CyberNeonCompact({m,t}){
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

// ---------- style 7: Minimal Clean ----------
function MinimalCluster({m,t}){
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
function MinimalCompact({m,t}){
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

// ---------- style 8: Track Telemetry ----------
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
function TrackCluster({m,t}){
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
function TrackCompact({m,t}){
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

const FULL={ 'digital-bar':DigitalBarCluster,'f1-shift':F1ShiftCluster,'sport-gt':SportGTCluster,'jdm-amber':JdmAmberCluster,'cyber-neon':CyberNeonCluster,'minimal':MinimalCluster,track:TrackCluster };
const COMPACT={ 'digital-bar':DigitalBarCompact,'f1-shift':F1ShiftCompact,'sport-gt':SportGTCompact,'jdm-amber':JdmAmberCompact,'cyber-neon':CyberNeonCompact,minimal:MinimalCompact,track:TrackCompact };

function usePhoneLayout(){
 const query='(max-width:900px), (pointer:coarse) and (max-height:600px)';
 const read=()=>typeof window!=='undefined'&&!!window.matchMedia&&window.matchMedia(query).matches;
 const [phone,setPhone]=useState(read);
 useEffect(()=>{
  if(typeof window==='undefined'||!window.matchMedia)return;
  const mq=window.matchMedia(query),update=()=>setPhone(mq.matches);
  update();mq.addEventListener?.('change',update);
  return()=>mq.removeEventListener?.('change',update);
 },[]);
 return phone;
}

// v3.8.0: one of eight live instrument cluster styles. Classic keeps the original
// twin-dial markup (and CSS); the other seven have a full layout and a compact
// phone-Simple layout so switching styles is visible on every screen size.
export function InstrumentCluster({lab,style}){
 const {t,simple}=useUi(),phone=usePhoneLayout();
 const normalized=normalizeClusterStyle(style);
 if(normalized==='classic')return <ClassicCluster lab={lab}/>;
 const m=makeTelemetry(lab);
 const compact=simple&&phone;
 const View=compact?COMPACT[normalized]:FULL[normalized];
 return <View m={m} t={t}/>;
}

// Re-exported for the cluster picker's next-button fallback.
export {CLUSTER_STYLE_IDS,nextClusterStyle};
