// v4.5.0 automatic 60 fps graphics scaling (pure model + storage helpers).
// The user chooses a graphics mode: Auto / High / Balanced / Battery Saver. Auto starts from the
// maximum preset and watches the measured frame time: sustained drops below ~46 fps step the
// quality level down (High → Balanced → Battery Saver), sustained headroom above ~66 fps steps it
// back up. The existing high/adaptive/eco presets remain the three quality tiers underneath.
export const GRAPHICS_MODES=Object.freeze(['auto','high','balanced','saver']);
// Default stays High (the v3.10 "maximum graphics first load" contract); Auto is an explicit choice in Workspace settings.
export const GRAPHICS_MODE_DEFAULT='high';
export const GRAPHICS_MODE_STORAGE_KEY='engine-lab-graphics-mode';
// Mode → render quality preset id (v3.10 GRAPHICS_QUALITIES: high / adaptive / eco).
export const GRAPHICS_MODE_QUALITY=Object.freeze({auto:'high',high:'high',balanced:'adaptive',saver:'eco'});
export const GRAPHICS_MODE_LABEL={'auto':'settings.gmode.auto','high':'settings.gmode.high','balanced':'settings.gmode.balanced','saver':'settings.gmode.saver'};
export const GRAPHICS_MODE_DESC={'auto':'settings.gmode.autoDesc','high':'settings.gmode.highDesc','balanced':'settings.gmode.balancedDesc','saver':'settings.gmode.saverDesc'};
export const AUTO_GRAPHICS=Object.freeze({
  sampleMs:1500,            // one decision every 1.5 s of rendered frames
  warmupMs:15000,           // no downscaling during the first 15 s after the mode becomes Auto (first-load warm-up)
  downFrameMs:20,           // slower than 50 fps → count toward stepping down (60 fps target)
  fastDownFrameMs:55,       // slower than ~18 fps → severe: step down after 2 samples
  fastDownNeed:2,
  needDown:4,               // consecutive slow samples before a step down (≈6 s)
  upFrameMs:15.15,          // faster than ~66 fps → count toward stepping back up
  needUp:5,
  levels:Object.freeze(['high','adaptive','eco']),
});

export function normalizeGraphicsMode(value){return GRAPHICS_MODES.includes(value)?value:GRAPHICS_MODE_DEFAULT;}
export function qualityForMode(mode){return GRAPHICS_MODE_QUALITY[normalizeGraphicsMode(mode)];}
// Inverse mapping used when the legacy Rendering quality select is changed directly.
export function modeForQuality(quality){return quality==='adaptive'?'balanced':quality==='eco'?'saver':'high';}
export function isAutoGraphics(mode){return normalizeGraphicsMode(mode)==='auto';}

export function readGraphicsMode(storage){
  try{const raw=storage?.getItem?.(GRAPHICS_MODE_STORAGE_KEY);if(GRAPHICS_MODES.includes(raw))return raw;}catch{}
  return GRAPHICS_MODE_DEFAULT;
}
export function writeGraphicsMode(storage,mode){
  const m=normalizeGraphicsMode(mode);
  try{storage?.setItem?.(GRAPHICS_MODE_STORAGE_KEY,m);}catch{}
  return m;
}

export function initialAutoState(){return {level:'high',streakDown:0,streakUp:0,streakFast:0,changes:0};}
// Pure FPS controller step. `state` = {level,streakDown,streakUp,streakFast,changes}; `frameAvgMs` = smoothed frame time.
export function autoGraphicsStep(state,frameAvgMs){
  const s=state||initialAutoState(),levels=AUTO_GRAPHICS.levels;
  let idx=levels.indexOf(s.level);if(idx<0)idx=0;
  const ms=Number(frameAvgMs);
  if(!Number.isFinite(ms)||ms<=0)return {...s,level:levels[idx],streakDown:0,streakUp:0,streakFast:0};
  const down=()=>({level:levels[idx+1],streakDown:0,streakUp:0,streakFast:0,changes:(s.changes||0)+1});
  if(ms>=AUTO_GRAPHICS.fastDownFrameMs){
    const streakFast=(s.streakFast||0)+1;
    if(streakFast>=AUTO_GRAPHICS.fastDownNeed&&idx<levels.length-1)return down();
    return {...s,level:levels[idx],streakFast,streakDown:0,streakUp:0};
  }
  if(ms>AUTO_GRAPHICS.downFrameMs){
    const streakDown=(s.streakDown||0)+1;
    if(streakDown>=AUTO_GRAPHICS.needDown&&idx<levels.length-1)return down();
    return {...s,level:levels[idx],streakDown,streakUp:0,streakFast:0};
  }
  if(ms<AUTO_GRAPHICS.upFrameMs){
    const streakUp=(s.streakUp||0)+1;
    if(streakUp>=AUTO_GRAPHICS.needUp&&idx>0)return {level:levels[idx-1],streakDown:0,streakUp:0,streakFast:0,changes:(s.changes||0)+1};
    return {...s,level:levels[idx],streakDown:0,streakUp,streakFast:0};
  }
  return {...s,level:levels[idx],streakDown:0,streakUp:0,streakFast:0};
}
// Status badge model: mode label, effective preset, measured fps and DPR scale.
export function graphicsStatusModel({mode='auto',effective='high',frameAvgMs=16.7,pixelRatio=1,auto=true}={}){
  const m=normalizeGraphicsMode(mode),fps=frameAvgMs>0?Math.min(240,Math.round(1000/frameAvgMs)):0;
  return {mode:m,modeKey:GRAPHICS_MODE_LABEL[m],effective,effectiveKey:'settings.quality.'+effective,
    fps,pixelRatio:+Number(pixelRatio||1).toFixed(2),auto:!!auto,levelIndex:Math.max(0,AUTO_GRAPHICS.levels.indexOf(effective))};
}
