// 모듈: app/dialogs/InstallDialog — 책임: 설치/다운로드 안내 대화상자(PWA 설치 프롬프트·Full HTML·릴리즈 링크). 의존: ui/i18n(useUi), platform/install, app/dialogs/dialogUtils.
import React,{useEffect,useState} from 'react';
import {useUi} from '../../UiContext.jsx';
import {closeOnBackdropClick} from '../../dialogUtils.js';
import {isNativeApp} from '../../platform/install.js';
// v3.7.0: the install/download dialog is rendered once at the top level (outside the
// More menu) and opened from the More menu's Install row.
export function InstallDialog({dialog}){
 const {t}=useUi();
 const [prompt,setPrompt]=useState(null),[installed,setInstalled]=useState(()=>isNativeApp()||matchMedia('(display-mode: standalone)').matches),[message,setMessage]=useState('');
 useEffect(()=>{function before(e){e.preventDefault();setPrompt(e);}function done(){setInstalled(true);setPrompt(null);setMessage('Installed successfully.');}window.addEventListener('beforeinstallprompt',before);window.addEventListener('appinstalled',done);return()=>{window.removeEventListener('beforeinstallprompt',before);window.removeEventListener('appinstalled',done);};},[]);
 async function install(){if(!prompt)return;try{await prompt.prompt();const choice=await prompt.userChoice;setMessage(choice.outcome==='accepted'?'Installation accepted.':'Installation dismissed.');}catch{setMessage('Use your browser installation menu instead.');}finally{setPrompt(null);}}
 return <dialog className="installDialog" ref={dialog} aria-label={t('install.title')} onClick={closeOnBackdropClick}><div className="panelTitle"><span>{t('install.title')}</span><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('install.close')}>✕</button></div><p>{t('install.choose')}</p><a className="downloadLink fullDownload" href="/downloads/Engine-Lab-Full.html" download="Engine-Lab-Full.html">{t('install.download')}</a><p className="description">{t('install.downloadNote')}</p>{prompt&&<button className="primary wide" onClick={install}>{t('install.installNow')}</button>}<p>{t('install.android')}</p><p>{t('install.windows')}</p><a className="downloadLink" href="https://github.com/Brilord/engine-cutaway-lab/releases" target="_blank" rel="noopener noreferrer">{t('install.releases')}</a><p className="description">{t('install.releasesNote')}</p>{message&&<p role="status">{message}</p>}{installed&&<p role="status">{t('install.downloads')}</p>}</dialog>;
}

