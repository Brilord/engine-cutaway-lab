// Module: features/stage/GraphicsBadge — v4.5.0 live graphics status badge (mode, effective preset, fps, DPR).
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
export function GraphicsBadge({lab}){
  const {t}=useUi();
  const g=lab.graphicsStatus||{mode:lab.graphicsMode||'high',effective:lab.quality||'high',fps:0,pixelRatio:1,auto:false};
  const mode=g.mode||'high';
  const label=t(g.modeKey||('settings.gmode.'+mode));
  return <span className={'graphicsBadge gmode-'+mode+(g.auto?' auto':'')} data-testid="graphics-badge" data-gmode={mode} data-effective={g.effective} data-fps={g.fps} role="status" aria-live="off" title={t('graphics.badge.title')} aria-label={t('graphics.badge.aria',{mode:label,fps:g.fps,quality:t('settings.quality.'+g.effective)})}>
    <i aria-hidden="true"/><b>{label}</b><small>{g.fps>0?g.fps+' fps':''}{g.fps>0?' · ':''}{Number(g.pixelRatio||1).toFixed(2)}×</small>
  </span>;
}
export default GraphicsBadge;
