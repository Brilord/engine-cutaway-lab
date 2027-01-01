// Module: audio/player/util — shared WebAudio helpers: smoothing, clamping and voice caps.
export const MAX_POP_VOICES=4,MAX_BURST_VOICES=8,MAX_BURBLE_VOICES=5;
export const smooth=(param,value,ctx,tc=.05)=>{if(param&&Number.isFinite(value))param.setTargetAtTime(value,ctx.currentTime,tc);};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
