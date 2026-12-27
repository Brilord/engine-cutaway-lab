import React,{useEffect,useState} from 'react';
import {useUi} from './UiContext.jsx';
import {closeOnBackdropClick} from './dialogUtils.js';
export const isNativeApp=()=>document.documentElement.dataset.standalone==='true'||location.protocol==='file:'||window.Capacitor?.isNativePlatform?.();
export function registerOffline(){if(!isNativeApp()&&import.meta.env.PROD&&'serviceWorker' in navigator){let reloading=false;const controlled=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled&&!reloading){reloading=true;location.reload();}});navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(e=>console.warn('Offline setup:',e.message));}}
// v3.7.0: the install/download dialog is rendered once at the top level (outside the
// More menu) and opened from the More menu's Install row.
export function InstallDialog({dialog}){
 const {t}=useUi();
 const [prompt,setPrompt]=useState(null),[installed,setInstalled]=useState(()=>isNativeApp()||matchMedia('(display-mode: standalone)').matches),[message,setMessage]=useState('');
 useEffect(()=>{function before(e){e.preventDefault();setPrompt(e);}function done(){setInstalled(true);setPrompt(null);setMessage('Installed successfully.');}window.addEventListener('beforeinstallprompt',before);window.addEventListener('appinstalled',done);return()=>{window.removeEventListener('beforeinstallprompt',before);window.removeEventListener('appinstalled',done);};},[]);
 async function install(){if(!prompt)return;try{await prompt.prompt();const choice=await prompt.userChoice;setMessage(choice.outcome==='accepted'?'Installation accepted.':'Installation dismissed.');}catch{setMessage('Use your browser installation menu instead.');}finally{setPrompt(null);}}
 return <dialog className="installDialog" ref={dialog} aria-label={t('install.title')} onClick={closeOnBackdropClick}><div className="panelTitle"><span>{t('install.title')}</span><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('install.close')}>✕</button></div><p>{t('install.choose')}</p><a className="downloadLink fullDownload" href="/downloads/Engine-Lab-Full.html" download="Engine-Lab-Full.html">{t('install.download')}</a><p className="description">{t('install.downloadNote')}</p>{prompt&&<button className="primary wide" onClick={install}>{t('install.installNow')}</button>}<p>{t('install.android')}</p><p>{t('install.windows')}</p><a className="downloadLink" href="https://github.com/Brilord/engine-cutaway-lab/releases" target="_blank" rel="noopener noreferrer">{t('install.releases')}</a><p className="description">{t('install.releasesNote')}</p>{message&&<p role="status">{message}</p>}{installed&&<p role="status">{t('install.downloads')}</p>}</dialog>;
}
