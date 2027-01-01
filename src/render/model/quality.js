// v3.10.0 — first-load maximum graphics defaults, safe pixel-ratio caps and the
// explicit-choice storage policy. Pure functions only (no DOM, no THREE): every
// rule is unit-tested in Node in tests/v3100-improvements.test.js.
export const GRAPHICS_QUALITIES=['high','adaptive','eco'];
export const DEFAULT_QUALITY='high';
export const QUALITY_STORAGE_KEY='engine-lab-graphics';
// Written only when the user changes Rendering quality in Workspace settings.
export const QUALITY_CHOICE_KEY='engine-lab-graphics-choice';

// Every quality level, highest first. `high` is the first-load default on every
// device; the pixel-ratio caps keep mobile WebViews inside a safe GPU budget.
export const GRAPHICS_PRESETS={
 high:{id:'high',labelKey:'settings.quality.high',maxPixelRatio:2,minPixelRatio:1,adaptive:false,frameIntervalMs:0,shadows:'soft',shadowMapSize:1024,environment:true,environmentIntensity:1.15,exposure:1.45,fxQuality:'high',mechanicalDetail:true,antialias:true,maxPixels:4400000},
 adaptive:{id:'adaptive',labelKey:'settings.quality.adaptive',maxPixelRatio:1.75,minPixelRatio:.75,adaptive:true,frameIntervalMs:15.5,shadows:'soft',shadowMapSize:512,environment:true,environmentIntensity:.9,exposure:1.4,fxQuality:'adaptive',mechanicalDetail:true,antialias:true,maxPixels:3000000},
 eco:{id:'eco',labelKey:'settings.quality.eco',maxPixelRatio:1,minPixelRatio:1,adaptive:false,frameIntervalMs:32,shadows:'off',shadowMapSize:0,environment:false,environmentIntensity:0,exposure:1.35,fxQuality:'eco',mechanicalDetail:true,antialias:true,maxPixels:1600000},
};

export function normalizeQuality(value){return GRAPHICS_QUALITIES.includes(value)?value:DEFAULT_QUALITY;}
export function qualityPreset(value){return GRAPHICS_PRESETS[normalizeQuality(value)];}
export function hasExplicitQualityChoice(storage){try{return storage?.getItem?.(QUALITY_CHOICE_KEY)==='user';}catch{return false;}}

// Storage policy:
// - A value the user picked in Workspace settings (explicit marker) is always honoured.
// - Fresh storage → DEFAULT_QUALITY ('high').
// - A legacy key saved by <=v3.9 without an explicit marker (the old auto default
//   'adaptive', or a value the user never chose through the new setting) is treated
//   as an obsolete default and upgraded once to 'high'. From v3.10.0 on, only an
//   explicit settings change lowers quality.
export function readQuality(storage){
 try{
  if(hasExplicitQualityChoice(storage)){
   const stored=storage?.getItem?.(QUALITY_STORAGE_KEY);
   if(GRAPHICS_QUALITIES.includes(stored))return stored;
  }
 }catch{}
 return DEFAULT_QUALITY;
}

export function writeQuality(storage,value,{explicit=false}={}){
 const quality=normalizeQuality(value);
 try{
  storage?.setItem?.(QUALITY_STORAGE_KEY,quality);
  if(explicit)storage?.setItem?.(QUALITY_CHOICE_KEY,'user');
 }catch{}
 return quality;
}

// "Reset to defaults" clears the explicit choice and returns to maximum graphics.
export function resetQualityPreference(storage){
 try{
  storage?.setItem?.(QUALITY_STORAGE_KEY,DEFAULT_QUALITY);
  storage?.removeItem?.(QUALITY_CHOICE_KEY);
 }catch{}
 return DEFAULT_QUALITY;
}

const clamp=(n,a,b)=>{const v=Number(n);return Number.isFinite(v)?Math.max(a,Math.min(b,v)):a;};

// Effective device pixel ratio for a quality level. Always capped by:
//  - the device DPR (never upscale past native pixels),
//  - the preset's maxPixelRatio (2.0 on high, 1.75 adaptive, 1.0 eco),
//  - a total pixel budget (maxPixels / css area) so large viewports on a
//    3× phone cannot allocate an oversized framebuffer and lose the WebGL context.
export function computePixelRatio(quality,dpr,cssWidth,cssHeight,adaptiveRatio=1.25){
 const p=qualityPreset(quality);
 const device=Math.max(1,Number(dpr)||1);
 const w=Math.max(1,Number(cssWidth)||1),h=Math.max(1,Number(cssHeight)||1);
 const areaCap=Math.sqrt(p.maxPixels/(w*h));
 let ratio;
 if(p.adaptive)ratio=Math.min(device,p.maxPixelRatio,clamp(adaptiveRatio,p.minPixelRatio,1.4));
 else ratio=Math.min(device,p.maxPixelRatio);
 ratio=Math.min(ratio,areaCap,p.maxPixelRatio);
 return Math.max(.5,Math.floor(ratio*100)/100);
}

// Adaptive DPR controller: steps down under sustained frame load, recovers when fast.
export function nextAdaptiveRatio(current,frameAvgMs){
 const p=GRAPHICS_PRESETS.adaptive;
 const next=clamp((Number(current)||1.25)+(frameAvgMs>27?-.15:frameAvgMs<19?.10:0),p.minPixelRatio,1.4);
 return Math.round(next*100)/100;
}

// Frame pacing: high is uncapped (display refresh rate), adaptive ~64 fps cap, eco 30 fps.
export function frameIntervalFor(quality){return qualityPreset(quality).frameIntervalMs;}
export function shouldRender(quality,now,lastRender){
 const interval=frameIntervalFor(quality);
 return !interval||lastRender===0||now-lastRender>=interval;
}

// Snapshot published on the 3D host dataset so the smoke test can verify the
// first-load maximum defaults without reading private scene internals.
export function graphicsSnapshot(quality,pixelRatio){
 const p=qualityPreset(quality);
 return {graphics:p.id,pixelRatio:Number(pixelRatio).toFixed(2),shadows:p.shadows,environment:String(p.environment),exposure:String(p.exposure),fx:p.fxQuality};
}

// Default properties when the renderer fails to create (headless / blocked WebGL).
export const GRAPHICS_FALLBACK={quality:DEFAULT_QUALITY,pixelRatio:1,shadows:'off',environment:false,exposure:1.35,fx:'enhanced'};
