// Module: features/replay/ReplayPanel — v4.2.0 run replay viewer (play/pause, timeline scrub,
// playback speed) and the shareable PNG stats card preview + download.
import React,{useEffect,useRef,useState} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {drawStatsCard,CARD_SIZE} from './statsCard.js';
export function ReplayPanel({lab}){
 const {t}=useUi();
 const meta=lab.replayMeta||{frames:0,duration:0,full:false};
 const time=lab.replayTime||0,playing=!!lab.replayPlaying,rate=lab.replayRate||1;
 const model=lab.statsCard;
 const canvasRef=useRef(null),downloadRef=useRef(null);
 const [cardReady,setCardReady]=useState(false);
 useEffect(()=>{
  const cv=canvasRef.current;if(!cv||!model)return;
  cv.width=CARD_SIZE.w;cv.height=CARD_SIZE.h;
  try{const ctx=cv.getContext('2d');if(ctx)drawStatsCard(ctx,model,CARD_SIZE.w,CARD_SIZE.h);cv.removeAttribute('data-card-error');cv.setAttribute('data-card-ready','true');setCardReady(true);}catch(e){cv.setAttribute('data-card-error',String(e&&e.message||e));cv.setAttribute('data-card-ready','false');setCardReady(false);}
 },[model,playing?0:time]);
 const download=()=>{const cv=canvasRef.current;if(!cv||!cardReady)return;
  try{cv.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='engine-lab-stats-card.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);},'image/png');}catch{/* canvas blocked */}
 };
 const hasData=meta.frames>1&&meta.duration>0;
 const dur=Math.max(.01,meta.duration);
 return <div className="replayPanel" data-testid="replay-panel" data-replay-frames={meta.frames} data-replay-duration={meta.duration.toFixed(2)}>
  <div className="replayHead"><b>{t('replay.title')}</b><span>{meta.frames} {t('replay.frames')}{meta.full?' · '+t('replay.full'):''}</span></div>
  <div className="replayTransport">
   <button type="button" className="replayPlay" data-testid="replay-play" disabled={!hasData} aria-pressed={playing} onClick={lab.replayToggle}>{playing?t('replay.pause'):t('replay.play')}</button>
   <button type="button" data-testid="replay-stop" disabled={!hasData&&!playing} onClick={lab.replayStop}>{t('replay.stop')}</button>
   <label className="replayRate">{t('replay.speed')}
    <select aria-label={t('replay.speed')} data-testid="replay-rate" value={rate} onChange={e=>lab.setReplayRate(+e.target.value)}>
     {[.25,.5,1,2].map(r=><option key={r} value={r}>{r}×</option>)}
    </select>
   </label>
   <span className="replayClock" data-testid="replay-clock">{time.toFixed(2)} / {meta.duration.toFixed(2)} s</span>
  </div>
  <input className="replayScrub" data-testid="replay-scrub" aria-label={t('replay.scrubAria')} type="range" min="0" max={dur} step="0.05" value={Math.min(dur,time)} disabled={!hasData} onChange={e=>lab.replaySeek(+e.target.value)}/>
  <div className="replayStats" data-testid="replay-stats">
   {model&&<><span>{t('replay.peak')} <b>{model.peakHP.toFixed(0)} hp</b></span><span>{t('replay.top')} <b>{model.topSpeedKmh.toFixed(1)} km/h</b></span><span>0–100 <b>{model.zeroTo100!=null?model.zeroTo100.toFixed(2)+' s':'—'}</b></span><span>{t('replay.fuel')} <b>{model.fuelUsedL.toFixed(3)} L</b></span></>}
  </div>
  <div className="statsCardWrap">
   <canvas ref={canvasRef} className="statsCardCanvas" data-testid="replay-card-canvas" aria-label={t('replay.cardAria')} width={CARD_SIZE.w} height={CARD_SIZE.h} data-card-ready={cardReady?'true':'false'}/>
   <button type="button" className="wide statsCardDownload" data-testid="replay-download" disabled={!hasData} onClick={download}>{t('replay.download')}</button>
  </div>
  <p className="consoleNote">{t('replay.note')}</p>
  <a ref={downloadRef} hidden />
 </div>;
}
