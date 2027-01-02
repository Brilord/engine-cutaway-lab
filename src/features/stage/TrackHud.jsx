// v4.3.0 driving track / grade / grip / slip HUD overlay on the 3D stage.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
export function TrackHud({lab,below=false}){
 const {t}=useUi();
 const v=lab.vehicle||{},spec=lab.spec||{};
 void spec;
 const trackId=v.trackId||lab.tune?.track||'flat';
 const mode=v.sliding?'slide':v.absActive?'abs':v.tractionLimited||v.slip>=.08||v.slipSeverity>=.08?'slip':'grip';
 const modeKey='track.state.'+mode;
 const surface=lab.tune?.roadSurface||'dry';
 return <div className={'trackHud mode-'+mode+(below?' below':'')} data-testid="track-hud" data-track={trackId} data-track-state={mode} data-grade={Number(v.trackGrade||0).toFixed(1)} data-lateral-g={Number(v.lateralG||0).toFixed(2)} data-slip={Number(v.slipSeverity||0).toFixed(2)}
  role="status" aria-live="off" aria-label={t('track.hudAria',{track:t('track.'+trackId),grade:Number(v.trackGrade||0).toFixed(1),mu:Number(v.surfaceMu||0).toFixed(2),latG:Number(v.lateralG||0).toFixed(2),state:t(modeKey)})}>
  <div className="trackHudTop"><b>{t('track.'+trackId)}</b><span className={'trackStateBadge '+mode} data-testid="track-state">{t(modeKey)}</span></div>
  <div className="trackHudGrid">
   <div><small>{t('track.grade')}</small><b data-testid="track-grade">{(Number(v.trackGrade||0)>0?'+':'')+Number(v.trackGrade||0).toFixed(1)}%</b></div>
   <div><small>{t('track.lateralG')}</small><b data-testid="track-latg">{Number(v.lateralG||0).toFixed(2)} g</b></div>
   <div><small>{t('track.surface')}</small><b data-testid="track-grip">{t('track.surface.'+surface)} · μ {Number(v.surfaceMu||0).toFixed(2)}</b></div>
   <div><small>{t('track.slip')}</small><b data-testid="track-slip">{Math.round((v.slipSeverity||0)*100)}%</b></div>
  </div>
  <div className="trackHudBar" aria-hidden="true"><i style={{width:Math.min(100,Math.round((v.slipSeverity||0)*100))+'%'}}/></div>
 </div>;
}
