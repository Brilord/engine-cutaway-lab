import React,{createContext,useCallback,useContext,useEffect,useMemo,useState} from 'react';
import {TERMS,normalizeMode,readUiPrefs,termInfo,translate,writeUiPref} from './uiPrefs.js';
import {nextClusterStyle,normalizeClusterStyle,readClusterStyle,writeClusterStyle} from './clusterStyles.js';

export const UiContext=createContext(null);
const getStorage=()=>{try{return typeof localStorage!=='undefined'?localStorage:null;}catch{return null;}};

export function UiProvider({children}){
 const [prefs,setPrefs]=useState(()=>readUiPrefs(getStorage(),typeof navigator!=='undefined'?navigator.language:'en'));
 const [clusterStyle,setClusterStyleState]=useState(()=>readClusterStyle(getStorage()));
 const {lang,mode,tipsDismissed}=prefs;
 useEffect(()=>{try{document.documentElement.lang=lang;}catch{}},[lang]);
 const t=useCallback((key,params)=>translate(lang,key,params),[lang]);
 const setMode=useCallback(next=>{const value=normalizeMode(next);setPrefs(p=>({...p,mode:value}));writeUiPref(getStorage(),'mode',value);},[]);
 const setLang=useCallback(next=>{const value=next==='ko'?'ko':'en';setPrefs(p=>({...p,lang:value}));writeUiPref(getStorage(),'lang',value);},[]);
 const toggleLang=useCallback(()=>setLang(lang==='ko'?'en':'ko'),[lang,setLang]);
 const dismissTips=useCallback(()=>{setPrefs(p=>({...p,tipsDismissed:true}));writeUiPref(getStorage(),'tips','dismissed');},[]);
 const showTips=useCallback(()=>{setPrefs(p=>({...p,tipsDismissed:false}));writeUiPref(getStorage(),'tips','shown');},[]);
 // v3.8.0: chosen instrument cluster style, persisted in localStorage (engine-lab-cluster-style).
 const setClusterStyle=useCallback(next=>{const value=writeClusterStyle(getStorage(),normalizeClusterStyle(next));setClusterStyleState(value);},[]);
 const cycleClusterStyle=useCallback(step=>{setClusterStyleState(prev=>{const value=writeClusterStyle(getStorage(),nextClusterStyle(prev,step));return value;});},[]);
 const value=useMemo(()=>({lang,mode,simple:mode==='simple',setMode,toggleLang,t,tipsDismissed,dismissTips,showTips,term:key=>termInfo(lang,key),clusterStyle,setClusterStyle,cycleClusterStyle}),[lang,mode,setMode,toggleLang,t,tipsDismissed,dismissTips,showTips,clusterStyle,setClusterStyle,cycleClusterStyle]);
 return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

const FALLBACK={lang:'en',mode:'simple',simple:true,setMode(){},toggleLang(){},t:(key,params)=>translate('en',key,params),tipsDismissed:true,dismissTips(){},showTips(){},term:key=>termInfo('en',key),clusterStyle:'classic',setClusterStyle(){},cycleClusterStyle(){}};
export function useUi(){return useContext(UiContext)||FALLBACK;}

// Jargon wrapped in a dotted-underline label with a plain-language explanation.
export function Term({k,children}){
 const {term}=useUi(),info=term(k);
 return <span className="term" tabIndex={0} role="note" data-tip={info.short} title={info.short} aria-label={info.term+': '+info.short}>{children??info.term}</span>;
}

export function Glossary(){
 const {lang,t}=useUi();
 return <details className="glossary"><summary>{t('eng.glossary')}</summary><dl>{Object.keys(TERMS).map(key=>{const info=termInfo(lang,key);return <div key={key}><dt>{info.term}</dt><dd>{info.short}</dd></div>;})}</dl><p className="consoleNote">{t('eng.glossaryNote')}</p></details>;
}
