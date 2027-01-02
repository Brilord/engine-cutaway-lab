// v4.3.0 Track, elevation grade & tire grip panel (Drive workspace).
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {TRACK_IDS,TRACK_SURFACES} from '../../core/drivetrain/track.js';
export function TrackPanel({lab}){
 const {t}=useUi();
 const v=lab.vehicle||{},tune=lab.tune||{};
 const trackId=tune.track||'flat',surface=tune.roadSurface||'dry';
 const setTrack=id=>lab.setTrack?lab.setTrack(id):lab.setTune(x=>({...x,track:id}));
 const patch=(k,val)=>lab.setTune(x=>({...x,[k]:val}));
 const bench=!!lab.selectedVehicle&&false;
 void bench;
 return <section className="trackPanel" data-testid="track-panel" aria-label={t('track.panelAria')}>
  <div className="panelTitle"><span>{t('track.panel')}</span><span>{t('track.'+trackId)}</span></div>
  <div className="trackChoices" role="group" aria-label={t('track.selectAria')}>
   {TRACK_IDS.map(id=><button key={id} type="button" className={'trackChoice'+(trackId===id?' selected':'')} aria-pressed={trackId===id} data-testid={'track-choice-'+id} onClick={()=>setTrack(id)}><b>{t('track.'+id)}</b><small>{t('track.desc.'+id)}</small></button>)}
  </div>
  <div className="consoleGrid">
   <label>{t('traction.surface')}<select aria-label="Track surface" value={surface} onChange={e=>patch('roadSurface',e.target.value)}>
    {Object.keys(TRACK_SURFACES).map(id=><option key={id} value={id}>{t('track.surface.'+id)} · μ {TRACK_SURFACES[id].mu.toFixed(2)}</option>)}
   </select></label>
  </div>
  <div className="consoleMetrics trackMetrics">
   <div><small>{t('track.grade')}</small><b data-testid="track-panel-grade">{(Number(v.trackGrade||0)>0?'+':'')+Number(v.trackGrade||0).toFixed(1)}%</b></div>
   <div><small>{t('track.lateralG')}</small><b>{Number(v.lateralG||0).toFixed(2)} g</b></div>
   <div><small>{t('track.cornerSpeed')}</small><b>{Math.round(v.cornerSpeedKmh||999)} km/h</b></div>
   <div><small>{t('track.gripCap')}</small><b>{Math.round(v.gripForce||0)} N</b></div>
   <div><small>{t('track.slip')}</small><b>{Math.round((v.slipSeverity||0)*100)}%</b></div>
   <div><small>{t('track.stateLabel')}</small><b>{t('track.state.'+(v.sliding?'slide':v.absActive?'abs':v.tractionLimited||v.slip>.1?'slip':'grip'))}</b></div>
  </div>
  <p className="consoleNote">{t('track.note')}</p>
 </section>;
}
