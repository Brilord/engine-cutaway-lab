import React,{useRef,useState} from 'react';
import {engineTitle} from '../../core/sim/consumption.js';
import {Icon} from '../engine/EngineControls.jsx';
import {componentName} from '../garage/ComponentInspector.jsx';
import {vehicleSpec} from '../../core/drivetrain/vehicle.js';
import {useUi} from '../../ui/UiContext.jsx';
import {StatusBadges,QuickGuide} from '../shared/UiWidgets.jsx';
import {FaultBadge} from '../lab/FaultDiagnostics.jsx';
import {InstrumentCluster} from '../cluster/InstrumentCluster.jsx';
import {ClusterStyleChip,ClusterPickerDialog} from '../cluster/ClusterControls.jsx';
import {HybridHud} from '../drive/HybridHud.jsx';
import {FuelHud} from '../fuel/FuelHud.jsx';
import {ErsHud} from '../drive/ErsHud.jsx';
import {ThermalHud} from './ThermalHud.jsx';
import {TrackHud} from './TrackHud.jsx';
import {TimeAttackHud} from './TimeAttackHud.jsx';
import {BatteryHud} from './BatteryHud.jsx';
import {GraphicsBadge} from './GraphicsBadge.jsx';
import {transmissionViewModel} from '../../core/drivetrain/transmissionView.js';
import {awdViewModel} from '../../core/drivetrain/awdView.js';
const fmt=(n,d=0)=>Number(n||0).toFixed(d);
export function EngineStage({lab,onInspector,onExpand,collapsed,onFault}){
 const {mount,engine,spec,power,paused,error,rpm,scene,autoRotate,setAutoRotate,focus,rates,output,turbo,tune,speed,crankDegrees,vehicle,selector,bench,heatMap,ignition,throttle,brake}=lab;
 const {t,simple,lang,tipsDismissed,clusterStyle}=useUi();
 const clusterDialog=useRef(null);
 // v4.1.0 animated transmission view: toggle focuses the camera on the gearbox cutaway and shows the component legend.
 const [transView,setTransView]=useState(false);
 const toggleTransView=()=>{const next=!transView;setTransView(next);if(next)scene.current?.focusTransmission();else scene.current?.resetCamera();};
 const tv=transmissionViewModel({spec,engine,vehicle,power,selector,ignition,throttle,brake});
 const awd=awdViewModel({spec,vehicle,power,engine,throttle,brake,selector});
 const toggleAwd=()=>{const next=!lab.awdView;lab.setAwdView(next);if(next){setTransView(false);scene.current?.focusAwd();}else scene.current?.resetCamera();};
 const transParts=[['#ffb347',t('trans.part.path')],['#cfe3ff',t('trans.part.gears')+' '+(tv.n)+' '+t('trans.part.pairs')],['#8fa2b8',t('trans.part.input')+' · '+t('trans.part.layshaft')],['#d9a441',t('trans.part.synchro')+(tv.shifting?' · '+t('trans.state.shifting'):' · '+t('trans.state.gear',{g:tv.gear}))],['#b9975c',t('trans.part.finalDrive')+' · '+t('trans.part.diff')],['#c4713f',tv.ev||tv.hybrid?t('trans.part.motor'):t('trans.part.clutch')+' · '+(tv.clutch>=.99?t('trans.state.clutchLocked'):t('trans.state.clutchOpen'))]];
 const phaseText={stalled:'phase.stalled',off:'phase.off',cranking:'phase.cranking',running:'phase.running',stopping:'phase.stopping',standby:'phase.standby',ev:'phase.ev'}[power.phase]||'phase.off';
 const stateText=paused?t('stage.paused'):bench.thermal?.shutdown?t('stage.thermalCut'):power.phase==='off'&&spec.evProfile?t('ev.state.off'):t(phaseText);
 const openClusterPicker=()=>{lab.releaseThrottle();lab.releaseBrake();clusterDialog.current?.showModal();};
 return <section className="stage workStagePanel" aria-label="Engine visualization" data-fx={lab.fxMode||'enhanced'}>
 <div className="stageHeader"><div className="stageVehicle"><h2 className="stageVehicleTitle">{lab.selectedVehicle?.name||engineTitle(engine)}</h2><p>{spec.evProfile?`Electric · ${spec.evProfile.batteryKWh} kWh · ${lab.selectedVehicle?.layout||engine.layout}`:`${spec.fuel} · ${spec.liters.toFixed(spec.liters<1?2:1)} L · ${engine.order.length} ${engine.rotary?'rotors':'cyl'} · ${vehicleSpec(spec,engine.hybrid).transmission.bench?t('stage.bench'):lab.selectedVehicle?.layout||engine.layout}`}</p></div><div className={'stageState '+(power.combustion&&!paused?'running':'')}><i/>{stateText}</div></div>
 <div className="cutawayView"><div className="viewport" ref={mount}/>{!tipsDismissed&&<QuickGuide ev={!!spec.evProfile}/>}{error&&<div className="error">{error}</div>}<HybridHud lab={lab}/><ErsHud lab={lab}/><FuelHud lab={lab}/><ThermalHud lab={lab}/><TrackHud lab={lab} below={!!(lab.engine.hybrid||lab.engine.ev)}/><TimeAttackHud lab={lab}/><BatteryHud lab={lab}/>{lab.glow?.diesel&&<div className={'dieselGlow '+(lab.glow.ready?'ready':'preheat')} data-testid="diesel-glow" role="status"><b>{t('diesel.glow.title')}</b><span>{t(lab.glow.ready?'diesel.glow.ready':'diesel.glow.preheating')} · {Math.round(lab.glow.tempC)}°C</span></div>}
  {lab.awdView&&awd&&<div className="awdLegend" data-testid="awd-legend" role="note"><b>{t('awd.legend.title')} · {awd.layout}</b><div className="awdSplit"><div><small>{t('awd.front')}</small><b data-testid="awd-front">{awd.frontPct}%</b><i><em style={{width:awd.frontPct+'%'}}/></i></div><div><small>{t('awd.rear')}</small><b data-testid="awd-rear">{awd.rearPct}%</b><i><em style={{width:awd.rearPct+'%'}}/></i></div></div><p>{t('awd.left')} {awd.leftPct}% · {t('awd.right')} {awd.rightPct}% · {t('awd.torque')} {awd.frontTorqueN} / {awd.rearTorqueN} N · {awd.tcsIntervene?t('awd.tcs'):t('awd.vectoring')}</p></div>}
  {transView&&<div className="transLegend" data-testid="trans-legend" role="note"><b>{t('trans.legend.title')} · {tv.ev?t('trans.state.ev'):tv.shifting?t('trans.state.shifting'):t('trans.state.gear',{g:tv.gear})}</b><ul>{transParts.map(([c,label],i)=><li key={i}><i style={{background:c}}/>{label}</li>)}</ul><p>{t('trans.state.input')} {Math.round(tv.inputRPM)} RPM · {t('trans.state.output')} {Math.round(tv.outputRPM)} RPM · {t('trans.ratioLabel')} {tv.ratio.toFixed(2)}:1</p></div>}
  {!simple&&<div className="stageTools"><button className="resetViewButton" onClick={()=>scene.current?.resetCamera()} aria-label={t('stage.resetView')} title={t('stage.resetView')}><Icon name="home"/></button><button aria-pressed={autoRotate} onClick={()=>setAutoRotate(!autoRotate)} className={autoRotate?'selected':''} aria-label={t('stage.orbit')} title={t('stage.orbit')}><Icon name="cycle"/></button>{!spec.evProfile&&<button onClick={()=>lab.inspectPart({part:engine.rotary?'rotor':'piston',cylinder:focus},true)} aria-label={t('stage.inspect')} title={t('stage.inspect')}><Icon name="wrench"/></button>}<button onClick={onExpand} aria-label={collapsed?t('ws.showPanel'):t('ws.expandView')} title={collapsed?t('ws.showPanel'):t('ws.expandView')}><Icon name={collapsed?'panelOpen':'panelClose'}/></button></div>}
  {lab.thermalView&&<div className="thermalLegend stageThermalLegend"><span><i style={{background:'#43b7ff'}}/>{t('thermal.legend.cold')}</span><span><i style={{background:'#ff7a4f'}}/>{t('thermal.legend.hot')}</span><span><i style={{background:'#f2b24a'}}/>{t('thermal.legend.jacket')}</span><span><i style={{background:'#ffd0b0'}}/>{t('thermal.legend.exhaust')}</span></div>}
  {heatMap?<div className="heatLegend"><span>{t('stage.heat.legend')}</span><i/><div><span>25°C</span><span>200°C+</span></div></div>:!simple&&!spec.evProfile&&tune.labels&&tune.systems&&spec.coolingType==='liquid'&&<div className="sceneLegend"><span style={{color:'#75d5f5'}}>● {t('stage.legend.coolant')}</span><span style={{color:'#f6c772'}}>● {t('stage.legend.oil')}</span><span style={{color:'#93d8fc'}}>● {t('stage.legend.intake')}</span><span style={{color:'#f39b75'}}>● {t('stage.legend.exhaust')}</span></div>}
  {!simple&&lab.inspection&&<div className="partTag"><button onClick={onInspector}><Icon name="wrench"/><span>{componentName(lab.inspection.part,lang)}{lab.inspection.cylinder?' · '+lab.inspection.cylinder:''}</span> <span>›</span></button><button onClick={()=>lab.setInspection(null)} aria-label={t('common.dismiss')}>×</button></div>}
  {simple
   ?<div className="sceneHint simpleHint"><span>{speed!==1?`${t('stage.slowmo',{n:Math.round(1/speed)})} · ${crankDegrees}°`:t('stage.hint.tap')}</span></div>
   :<div className="sceneHint">{speed===1?t('stage.realtime'):t('stage.slowmo',{n:Math.round(1/speed)})} · {crankDegrees}° / {engine.twoStroke?'360°':'720°'}<span>{t('stage.hint.drag')}</span></div>}
 </div>
 <InstrumentCluster lab={lab} style={clusterStyle}/>
 <div className="clusterFoot"><StatusBadges lab={lab}/><FaultBadge lab={lab} onOpen={onFault}/><button type="button" className={'transViewChip'+(transView?' selected':'')} aria-pressed={transView} onClick={toggleTransView} data-testid="transmission-toggle" aria-label={t('trans.toggleAria')} title={t('trans.view')}><Icon name="switch"/><span>{t('trans.view')}</span></button>{awd&&<button type="button" className={'transViewChip awdViewChip'+(lab.awdView?' selected':'')} aria-pressed={!!lab.awdView} onClick={toggleAwd} data-testid="awd-toggle" aria-label={t('awd.toggleAria')} title={t('awd.toggle')}><Icon name="engine"/><span>{t('awd.toggle')}</span></button>}<button type="button" className={'transViewChip thermalViewChip'+(lab.thermalView?' selected':'')} aria-pressed={!!lab.thermalView} onClick={()=>lab.setThermalView(!lab.thermalView)} data-testid="thermal-toggle" aria-label={t('thermal.toggleAria')} title={t('thermal.toggle')}><Icon name="thermo"/><span>{t('thermal.toggle')}</span></button>{(lab.engine.hybrid||lab.engine.ev)&&<button type="button" className={'transViewChip batteryViewChip'+(lab.batteryView?' selected':'')} aria-pressed={!!lab.batteryView} onClick={()=>{const next=!lab.batteryView;lab.setBatteryView(next);if(next)scene.current?.focusBattery?.();else scene.current?.resetCamera?.();}} data-testid="battery-toggle" aria-label={t('battery.toggleAria')} title={t('battery.toggle')}><Icon name="thermo"/><span>{t('battery.toggle')}</span></button>}<GraphicsBadge lab={lab}/><ClusterStyleChip onOpen={openClusterPicker}/>{!simple&&<button className="fuelMetric" onClick={()=>lab.selectTab('drive')}>{spec.evProfile?`${(paused?0:output.kw).toFixed(1)} kW · ${Math.round(power.soc)}%`:`${(paused?0:rates.fuelLph).toFixed(1)} L/h`} <span>·</span> {fmt(bench.health)}%</button>}</div>
 <ClusterPickerDialog dialog={clusterDialog}/>
 </section>;
}
