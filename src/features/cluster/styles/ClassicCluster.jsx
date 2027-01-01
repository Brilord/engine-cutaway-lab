// Module: features/cluster/styles/ClassicCluster — style 1: Classic Analog (existing dials, untouched markup).
import React,{useRef,useState} from 'react';
import {Gauge,SpeedGauge} from '../AnalogCluster.jsx';
import {useUi} from '../../../ui/UiContext.jsx';
import {vehicleSpec} from '../../../core/drivetrain/vehicle.js';
import {displaySpeed} from '../clusterMath.js';
import {fmt0,fmt1} from '../telemetry.js';
export function ClassicCluster({lab}){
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
   <div className="clusterGear" data-testid="cluster-gear">{stationary?'N':selector==='D'?'D'+vehicle.gear:selector}<span>{vehicle.shiftTime>0?t('stage.shifting'):stationary?t('stage.bench'):t('stage.gear')}</span></div>
   {simple&&<div className="simpleReadout"><div><b>{fmt0(displaySpeed(vehicle))}</b><small>km/h</small></div><div><b>{fmt0(lab.rpm)}</b><small>RPM</small></div><div><b>{fmt0(output.hp)}</b><small>hp</small></div></div>}
   <div className="miniMeters">{meterPage===0?<><div><span>{t('stage.meter.boost')}</span><b>{fmt1(turbo.boost)} <small>bar</small></b><i><em style={{width:Math.min(100,turbo.boost/Math.max(.1,lab.boostLimit||1)*100)+'%'}}/></i></div><div><span>{t('stage.meter.oil')}</span><b>{fmt1(bench.oilPressure)} <small>bar</small></b><i><em style={{width:Math.min(100,bench.oilPressure/7*100)+'%'}}/></i></div><div><span>{t(spec.coolingType==='air'?'stage.meter.metal':'stage.meter.coolant')}</span><b>{fmt0(temp)}<small>°C</small></b><i><em style={{width:Math.min(100,temp/(spec.coolingType==='air'?245:150)*100)+'%',background:temp>=(spec.coolingType==='air'?180:110)?'#f07768':undefined}}/></i></div></>:<><div><span>{t('stage.meter.trip')}</span><b>{(vehicle.distance/1000).toFixed(2)} <small>km</small></b></div><div><span>0–100</span><b>{vehicle.zeroTo100==null?'—':vehicle.zeroTo100.toFixed(1)} <small>s</small></b></div><div><span>{t('stage.meter.fuel')}</span><b>{fmt1(lab.meter.fuelL)} <small>L</small></b></div></>}</div>
   <button className="meterPage" aria-label={t('stage.meter.page')} onClick={()=>setMeterPage(p=>1-p)}><span className={meterPage===0?'active':''}/><span className={meterPage===1?'active':''}/></button>
  </div>
  <button className="stageDrive stageSpeedDial clusterDial" onClick={()=>lab.selectTab('drive')} aria-label={t('stage.meter.speedAria')}><SpeedGauge vehicle={vehicle} selector={selector} hybrid={engine.hybrid||!!spec.vehicleProfile?.powerSplit} spec={spec} aeroMode={tune.aeroMode}/></button>
 </div>;
}

