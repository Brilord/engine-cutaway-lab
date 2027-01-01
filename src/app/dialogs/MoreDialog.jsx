import React from 'react';
import {Icon} from '../../features/engine/EngineControls.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {isNativeApp} from '../../InstallControl.jsx';
import {closeOnBackdropClick} from '../../ui/dialogUtils.js';

// v3.7.0: one menu for everything that is not a core control — Pro/Simple mode,
// quick guide, language, workspace settings and install/download.
export function MoreDialog({dialog,onSettings,onInstall}){
 const {t,lang,mode,setMode,toggleLang,showTips}=useUi();
 const close=()=>dialog.current?.close();
 return <dialog ref={dialog} className="workDialog moreDialog" aria-label={t('more.title')} onClick={closeOnBackdropClick}>
  <div className="dialogHead"><div><h2>{t('more.title')}</h2><p>{t('more.sub')}</p></div><button type="button" onClick={close} aria-label={t('more.close')}>×</button></div>
  <div className="moreList">
   <button type="button" className="moreRow modeToggle" onClick={()=>{close();setMode(mode==='simple'?'pro':'simple');}} aria-label={mode==='simple'?t('mode.proAria'):t('mode.simpleAria')}>
    <Icon name="layers"/><span className="moreText"><b>{mode==='simple'?t('mode.toPro'):t('mode.toSimple')}</b><small>{mode==='simple'?t('more.mode.proSub'):t('more.mode.simpleSub')}</small></span><em aria-hidden="true">›</em>
   </button>
   <button type="button" className="moreRow helpButton" onClick={()=>{close();showTips();}}>
    <Icon name="help"/><span className="moreText"><b>{t('header.help')}</b><small>{t('more.helpSub')}</small></span><em aria-hidden="true">›</em>
   </button>
   <button type="button" className="moreRow langToggle" onClick={toggleLang}>
    <Icon name="globe"/><span className="moreText"><b>{t('settings.language')}</b><small>{lang==='ko'?'한국어':'English'}</small></span><em aria-hidden="true">›</em>
   </button>
   <button type="button" className="moreRow settingsButton" onClick={()=>{close();onSettings();}} aria-label={t('header.settings')}>
    <Icon name="settings"/><span className="moreText"><b>{t('header.settings')}</b><small>{t('more.settingsSub')}</small></span><em aria-hidden="true">›</em>
   </button>
   {!isNativeApp()&&<button type="button" className="moreRow installButton" onClick={()=>{close();onInstall();}} aria-label={t('header.install')}>
    <Icon name="download"/><span className="moreText"><b>{t('header.installShort')}</b><small>{t('install.choose')}</small></span><em aria-hidden="true">›</em>
   </button>}
  </div>
  <p className="moreVersion">{t('app.subtitle')} · {t('more.versionNote')}</p>
 </dialog>;
}
