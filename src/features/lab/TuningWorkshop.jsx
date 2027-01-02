import React,{useMemo} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {dynoSweep,defaultTune,initialBench} from '../../core/sim/bench.js';
import {TUNING_PRESET_IDS,TUNING_LIMITS,CAM_PROFILE_IDS,camProfile,estimateTuningHealth,boostTarget} from '../../core/engine/tuning.js';
import {MufflerEqPanel} from './MufflerEqPanel.jsx';

const fmt=(v,d=1)=>Number(v||0).toFixed(d);
const signed=(v,d=1,unit='')=>{const n=Number(v||0);return (Math.abs(n)<Math.pow(10,-d)/2?'±':n>0?'+':'')+n.toFixed(d)+unit;};
const peakOf=(points,key)=>points.reduce((best,p)=>!best||p[key]>best[key]?p:best,points[0]);
const lowTorque=points=>{const maxRpm=points.at(-1)?.rpm||1,target=maxRpm*.28;return points.reduce((a,b)=>Math.abs(b.rpm-target)<Math.abs(a.rpm-target)?b:a);};
const sevKey=(sev)=>sev==='high'?'high':sev==='caution'?'caution':sev==='na'?'na':'ok';

// v3.16.0 Tuning Workshop: boost trim, cam profile, ignition timing and the unified exhaust setup.
// Everything writes through lab.tuning/lab.exhaust setters; deltas come from a warm full-throttle
// dyno sweep against the stock calibration for the same engine and induction.
export function TuningWorkshop({lab}){
 const {t}=useUi();
 const engine=lab.engine,spec=lab.spec,tune=lab.tune,boostApplicable=lab.turboType!=='none'&&lab.boostLimit>0;
 const stockTune=useMemo(()=>({...defaultTune(),payloadKg:tune.payloadKg||0,brake:tune.brake||0,ambientC:tune.ambientC??25,intercooler:tune.intercooler??true,aeroMode:tune.aeroMode||'top'}),[tune.payloadKg,tune.brake,tune.ambientC,tune.intercooler,tune.aeroMode]);
 const stockPoints=useMemo(()=>dynoSweep(engine,lab.turboType,lab.boostLimit,stockTune,initialBench(90)),[engine,lab.turboType,lab.boostLimit,stockTune]);
 const tunedPoints=useMemo(()=>dynoSweep(engine,lab.turboType,lab.boostLimit,tune,initialBench(90)),[engine,lab.turboType,lab.boostLimit,tune]);
 const stockPeakHp=peakOf(stockPoints,'hp'),tunedPeakHp=peakOf(tunedPoints,'hp'),stockPeakTq=peakOf(stockPoints,'torque'),tunedPeakTq=peakOf(tunedPoints,'torque');
 const stockLow=lowTorque(stockPoints),tunedLow=lowTorque(tunedPoints);
 const health=estimateTuningHealth({spec,tune,boostLimit:lab.boostLimit});
 const liveKnock=lab.power.combustion&&!health.knockNA?Math.max(0,lab.bench.knock||0):null;
 const knock=health.knockNA?0:Math.max(health.knock,liveKnock??0);
 const knockSev=health.knockNA?'na':knock>=.65?'high':knock>=.4?'caution':'ok';
 const cam=camProfile(lab.tuning.cam);
 const boostTargetNow=boostTarget(lab.boostLimit,lab.tuning.boostPct);

 return <div className="tuningWorkshop" data-testid="tuning-workshop">
  <div className="tuningHead">
   <div><h3>{t('tuning.title')}</h3><p>{t('tuning.sub')}</p></div>
   <span className="tuningBadge">{t('tuning.preset.'+lab.tuningPreset)}</span>
  </div>
  <div className="tuningPresets" role="group" aria-label={t('tuning.preset.label')}>
   {TUNING_PRESET_IDS.map(id=><button key={id} type="button" className={'tuningPreset'+(lab.tuningPreset===id?' selected':'')} aria-pressed={lab.tuningPreset===id} data-testid={'tuning-preset-'+id} onClick={()=>lab.applyTuningPreset(id)}>{t('tuning.preset.'+id)}</button>)}
  </div>

  <div className="tuningDeltas" data-testid="tuning-deltas">
   <div className="panelTitle"><span>{t('tuning.delta.title')}</span><span>{t('tuning.preset.'+lab.tuningPreset)}</span></div>
   <div className="tuningDeltaGrid">
    <div><small>{t('tuning.delta.hp')}</small><b>{fmt(tunedPeakHp.hp)} hp</b><span className={tunedPeakHp.hp-stockPeakHp.hp>=0?'up':'down'} data-testid="tuning-delta-hp">{signed(tunedPeakHp.hp-stockPeakHp.hp,1,' hp')}</span></div>
    <div><small>{t('tuning.delta.torque')}</small><b>{fmt(tunedPeakTq.torque)} Nm</b><span className={tunedPeakTq.torque-stockPeakTq.torque>=0?'up':'down'} data-testid="tuning-delta-torque">{signed(tunedPeakTq.torque-stockPeakTq.torque,1,' Nm')}</span></div>
    <div><small>{t('tuning.delta.low',{rpm:Math.round(tunedLow.rpm)})}</small><b>{fmt(tunedLow.torque)} Nm</b><span className={tunedLow.torque-stockLow.torque>=0?'up':'down'}>{signed(tunedLow.torque-stockLow.torque,1,' Nm')}</span></div>
   </div>
   <div className="tuningHealth">
    <span className={'tuningPill sev-'+sevKey(knockSev)} data-testid="tuning-knock">{t('tuning.health.knock')}: {health.knockNA?t('tuning.health.na'):Math.round(knock*100)+'% · '+t('tuning.health.'+sevKey(knockSev))}</span>
    <span className={'tuningPill sev-'+sevKey(health.heatSev)} data-testid="tuning-heat">{t('tuning.health.heat')}: {signed(health.heatOffset,0,' °C')} · {t('tuning.health.'+sevKey(health.heatSev))}</span>
    {health.roughIdle&&<span className="tuningPill sev-caution" data-testid="tuning-rough-idle">{t('tuning.health.roughIdle')} · {t('tuning.health.idleBump',{n:health.idleBumpPct})}</span>}
    {!boostApplicable&&<span className="tuningPill sev-na">{t('tuning.health.boostNa')}</span>}
   </div>
   <p className="consoleNote">{t('tuning.delta.note')}</p>
  </div>

  <div className="tuningGrid">
   <section className="tuningCard" data-tuning="boost">
    <div className="tuningCardHead"><h4>{t('tuning.boost')}</h4><b>{boostApplicable?signed(lab.tuning.boostPct,0,'%'):t('tuning.boost.naShort')}</b></div>
    <input aria-label={t('tuning.boost')} data-testid="tuning-boost" type="range" min={TUNING_LIMITS.boostPct.min} max={TUNING_LIMITS.boostPct.max} step={TUNING_LIMITS.boostPct.step} disabled={!boostApplicable} value={lab.tuning.boostPct} onChange={e=>lab.setTuningField('boostPct',+e.target.value)}/>
    <div className="balanceEnds"><span>{TUNING_LIMITS.boostPct.min}%</span><span>{TUNING_LIMITS.boostPct.max}%</span></div>
    {boostApplicable?<p className="consoleNote">{t('tuning.boost.current',{limit:fmt(lab.boostLimit,2),target:fmt(boostTargetNow,2)})} {t('tuning.boost.note')}</p>:<p className="consoleNote tuningNa">{t('tuning.boost.na')}</p>}
   </section>

   <section className="tuningCard" data-tuning="cam">
    <div className="tuningCardHead"><h4>{t('tuning.cam')}</h4><b>{t('tuning.cam.'+lab.tuning.cam)}</b></div>
    <div className="tuningSeg" role="group" aria-label={t('tuning.cam')}>
     {CAM_PROFILE_IDS.map(id=><button key={id} type="button" className={lab.tuning.cam===id?'selected':''} aria-pressed={lab.tuning.cam===id} data-testid={'tuning-cam-'+id} onClick={()=>lab.setTuningField('cam',id)}>{t('tuning.cam.'+id)}</button>)}
    </div>
    <p className="consoleNote">{t('tuning.cam.desc.'+lab.tuning.cam)}</p>
    <p className="consoleNote">{t('tuning.cam.metrics',{lift:fmt(cam.lift,2),dur:fmt(cam.duration,2),ov:Math.round(cam.overlap*100),adv:cam.advance})} {t('tuning.cam.note')}</p>
   </section>

   <section className="tuningCard" data-tuning="timing">
    <div className="tuningCardHead"><h4>{t('tuning.timing')}</h4><b>{signed(lab.tuning.timing,0,'°')}</b></div>
    <input aria-label={t('tuning.timing')} data-testid="tuning-timing" type="range" min={TUNING_LIMITS.timing.min} max={TUNING_LIMITS.timing.max} step={TUNING_LIMITS.timing.step} value={lab.tuning.timing} onChange={e=>lab.setTuningField('timing',+e.target.value)}/>
    <div className="balanceEnds"><span>{t('tuning.timing.retard')} {TUNING_LIMITS.timing.min}°</span><span>{t('tuning.timing.advance')} +{TUNING_LIMITS.timing.max}°</span></div>
    <p className="consoleNote">{t('tuning.timing.note')}</p>
   </section>

   <section className="tuningCard exhaustTuning" data-tuning="exhaust" data-testid="tuning-exhaust">
    <div className="tuningCardHead"><h4>{t('sound.title')}</h4><b>{t('sound.preset.'+lab.exhaustPreset)}</b></div>
    <div className="tuningSeg" role="group" aria-label={t('sound.title')}>
     {['stock','sport','track'].map(p=><button key={p} type="button" className={lab.exhaustPreset===p?'selected':''} aria-pressed={lab.exhaustPreset===p} onClick={()=>lab.setExhaustPreset(p)}>{t('sound.preset.'+p)}</button>)}
    </div>
    <label className="benchRange">{t('sound.pop')} <b>{Math.round(lab.popIntensity*100)}%</b><input aria-label={t('sound.pop')} type="range" min="0" max="1" step=".05" value={lab.popIntensity} onChange={e=>lab.setPopIntensity(+e.target.value)}/></label>
    <label className="benchRange">{t('sound.balance')} <b>{Math.round(lab.balance*100)}%</b><input aria-label={t('sound.balance')} type="range" min="0" max="1" step=".05" value={lab.balance} onChange={e=>lab.setBalance(+e.target.value)}/></label>
    <div className="balanceEnds"><span>{t('sound.balanceLeft')}</span><span>{t('sound.balanceRight')}</span></div>
    <label className="label">{t('sound.room')}<select aria-label={t('sound.room')} value={lab.exhaustRoom} onChange={e=>lab.setExhaustRoom(e.target.value)}>{['off','street','tunnel','dyno'].map(r=><option key={r} value={r}>{t('sound.room.'+r)}</option>)}</select></label>
    <label className="benchRange">{t('sound.boost')} <b>{Math.round(lab.exhaustBoost*100)}%</b><input aria-label={t('sound.boost')} type="range" min="1" max="2" step=".05" value={lab.exhaustBoost} onChange={e=>lab.setExhaustBoost(+e.target.value)}/></label>
    <div className="antiLagRow" data-testid="anti-lag-row"><button type="button" className={'antiLagToggle'+(lab.antiLag?' selected':'')} aria-pressed={!!lab.antiLag} disabled={!boostApplicable} data-testid="anti-lag-toggle" onClick={()=>lab.setAntiLag(!lab.antiLag)}>{t('sound.antilag')} {lab.antiLag?t('sound.antilag.on'):t('sound.antilag.off')}</button><p className="consoleNote">{boostApplicable?t('sound.antilag.note'):t('sound.antilag.na')}</p></div>
    <p className="consoleNote">{t('sound.characterNote',{name:t('sound.character.'+(lab.exhaustCharacterId||'generic'))})}</p>
    <p className="consoleNote">{t('tuning.exhaust.note')}</p>
   </section>

   <MufflerEqPanel lab={lab}/>
  </div>

  <div className="tuningFooter">
   <button type="button" className="wide tuningReset" data-testid="tuning-reset" onClick={()=>lab.applyTuningPreset('stock')}>{t('tuning.reset')}</button>
   <p className="consoleNote">{t('tuning.saveNote')}</p>
  </div>
 </div>;
}
