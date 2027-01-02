// Module: app/dialogs/PreferencesDialog — workspace settings dialog (graphics mode & quality, FX, audio,
// haptics toggle + intensity, pedal calibration, width). v4.5.0 adds Auto/High/Balanced/Battery Saver
// graphics mode and the haptic/pedal calibration cards.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {closeOnBackdropClick} from '../../ui/dialogUtils.js';
import {HapticsCalibration,PedalCalibrationSettings} from '../../features/lab/CalibrationSettings.jsx';
import {GRAPHICS_MODES,GRAPHICS_MODE_LABEL,GRAPHICS_MODE_DESC} from '../../render/model/autoGraphics.js';
// Kept export name Preferences so the Workbench composition keeps its original JSX.
export function Preferences({lab,dialog,inspectorWidth,setInspectorWidth}){
 const {t,showTips}=useUi();
 const mode=lab.graphicsMode||'auto';
 return <dialog ref={dialog} className="workDialog settingsDialog" aria-label={t('header.settings')} onClick={closeOnBackdropClick}><div className="dialogHead"><div><h2>{t('settings.title')}</h2><p>{t('settings.sub')}</p></div><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('settings.close')}>×</button></div>
  <label className="label">{t('settings.quality')}<select value={lab.quality} onChange={e=>lab.setQuality(e.target.value)}><option value="high">{t('settings.quality.high')}</option><option value="adaptive">{t('settings.quality.adaptive')}</option><option value="eco">{t('settings.quality.eco')}</option></select></label><p className="description">{t('settings.quality.note')}</p>
  <label className="label">{t('settings.gmode')}<select aria-label={t('settings.gmode')} data-testid="graphics-mode" value={mode} onChange={e=>lab.setGraphicsMode(e.target.value)}>{GRAPHICS_MODES.map(id=><option key={id} value={id}>{t(GRAPHICS_MODE_LABEL[id])}</option>)}</select></label>
  <p className="description" data-testid="graphics-mode-desc">{t(GRAPHICS_MODE_DESC[mode]||'settings.gmode.autoDesc')} {t('settings.gmode.note')}</p>
  <label className="label">{t('settings.fx')}<select aria-label={t('settings.fx')} value={lab.fxMode||'enhanced'} onChange={e=>lab.setFxMode(e.target.value)}><option value="enhanced">{t('settings.fx.enhanced')}</option><option value="basic">{t('settings.fx.basic')}</option></select></label><p className="description">{t('settings.fx.note')}</p>
  <div className="audioRow"><button type="button" aria-pressed={lab.sound} className={lab.sound?'selected':''} onClick={lab.toggleAudio}>{lab.sound?t('settings.sound'):t('settings.soundOff')}</button><label>{t('settings.volume',{n:Math.round(lab.volume*100)})}<input aria-label={t('settings.volumeAria')} type="range" min="0" max="1" step=".05" value={lab.volume} onChange={e=>lab.setVolume(+e.target.value)}/></label></div>{lab.audioError&&<p className="consoleNote">{lab.audioError}</p>}<p className="consoleNote">{t('settings.audioNote')}</p>
  <div className="audioRow"><button type="button" aria-pressed={lab.hapticsOn} className={lab.hapticsOn?'selected':''} aria-label={t('settings.haptics')} onClick={()=>lab.setHaptics(!lab.hapticsOn)}>{lab.hapticsOn?t('settings.hapticsOn'):t('settings.hapticsOff')}</button></div><p className="consoleNote">{t('settings.hapticsNote')}</p>
  <HapticsCalibration lab={lab}/>
  <PedalCalibrationSettings lab={lab}/>
  <p className="consoleNote">{t('tuning.movedNote')}</p><button type="button" className="wide" onClick={()=>{dialog.current?.close();showTips();}}>{t('tips.show')}</button><label className="benchRange desktopWidthRow">{t('settings.width',{n:inspectorWidth})}<input type="range" min="300" max="510" step="10" value={inspectorWidth} onChange={e=>setInspectorWidth(+e.target.value)}/></label><button type="button" className="wide resetDefaults" onClick={()=>{setInspectorWidth(370);lab.resetQuality?.();lab.setPedalCalibration?.({deadzone:0,sensitivity:.5,curve:'linear'});lab.setHapticsIntensity?.(1);}}>{t('settings.reset')}</button><p className="consoleNote">{t('settings.note')}</p></dialog>;
}
export {Preferences as PreferencesDialog};
