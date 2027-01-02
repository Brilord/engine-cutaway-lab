// v4.3.0 pure haptic trigger logic: decides which gear-shift and traction events fire each solver tick.
// No DOM / React / imports so it can be unit-tested in Node and reused by the runtime clock.
// v4.4.0: covers every gear-change path — auto normal/hard upshift, downshift / rev-match blip,
// DCT/F1 paddle, motorcycle sequential, manual H-pattern gate + clutch-bite thunk, Neutral/Reverse
// engagement, grind stutter and traction slip — with physically distinct pattern selection.
export const SHIFT_HAPTIC_TYPES=Object.freeze(['upshift','upshiftHard','downshift','downshiftBlip','paddle','moto','hpattern','neutral','reverse','grind']);
export const TRACTION_HAPTIC_THRESHOLD=.12;

// Sequential paddle/DCT/F1 gearbox? In Manual mode any sequential box qualifies; in Auto only F1
// (whose seamless DCT still feels like a tight paddle click-thump) keeps the paddle character.
export function isPaddleShift(engine,hPattern=true,selector){
 if(!engine||engine.hybrid||engine.ev)return false;
 if(selector&&selector!=='M')return /^f1_/.test(engine.id||'');
 if(hPattern===false)return true;
 return /^f1_|^bike_/.test(engine.id||'');
}
export function isMotorcycle(engine){return /^bike_/.test(engine?.id||'');}

// H-pattern clutch smoothness 0..1 (1 = gentle ease-in → light thunk, 0 = dumped clutch → heavy thunk).
// Auto-clutch assist is smooth; a pedal held in the bite window is moderate; a floored pedal can dump.
export function hPatternSmoothness(config={}){
 if(config.clutchAssist)return .9;
 const pedal=Number.isFinite(+config.clutch)?Math.max(0,Math.min(1,+config.clutch)):0;
 if(pedal>=.74)return .35;
 if(pedal>.42)return .85;
 return .6;
}

// Gear change between two solver snapshots. Grinding (a rejected H-pattern gate) takes priority.
export function shiftHapticEvent(prev={},next={},config={}){
 const pg=Math.round(prev.gear||0),ng=Math.round(next.gear||0);
 const grindNow=Number(next.grindTimer)||0,grindPrev=Number(prev.grindTimer)||0;
 if(grindNow>0&&grindNow>grindPrev)return {type:'grind'};
 // Manual H-pattern gate: an accepted gate slot bumps manualSeq (even when N→1 lands on the same gear number).
 const gateEngaged=!!config.hPattern&&Number(next.manualSeq||0)>Number(prev.manualSeq||0);
 if(gateEngaged)return {type:'hpattern',from:pg,to:ng,smoothness:+hPatternSmoothness(config).toFixed(2)};
 if(!pg||!ng||pg===ng)return null;
 const selector=config.selector||'D';
 if(!['D','M','R'].includes(selector))return null;
 const up=ng>pg;
 if(config.moto)return {type:'moto',from:pg,to:ng};
 if(config.paddle)return {type:'paddle',from:pg,to:ng};
 if(up){
  const rpmShare=Number(config.rpmShare);
  const hard=Number.isFinite(rpmShare)&&rpmShare>0&&(Number(config.throttle)>.72||rpmShare>=.85);
  return {type:hard?'upshiftHard':'upshift',from:pg,to:ng};
 }
 const thr=Number(config.throttle);
 const blip=config.blip===true||(Number.isFinite(thr)&&thr>=0&&thr<.2);
 return {type:blip?'downshiftBlip':'downshift',from:pg,to:ng};
}
// Selector engagement cue: Neutral/Park and Reverse get a distinct soft double-tick detent; D↔M are
// mode switches with no gear engagement so they stay silent (avoids doubling a following gear cue).
export function selectorHapticEvent(prevSelector,nextSelector){
 if(!prevSelector||!nextSelector||prevSelector===nextSelector)return null;
 if(nextSelector==='R')return {type:'reverse',from:prevSelector,to:nextSelector};
 if(nextSelector==='N'||nextSelector==='P')return {type:'neutral',from:prevSelector,to:nextSelector};
 if(prevSelector==='R'||prevSelector==='N'||prevSelector==='P')return {type:'neutral',from:prevSelector,to:nextSelector};
 return null;
}
// Slip / traction severity 0..1 from wheelspin, sliding, or ABS intervention.
export function tractionSlipSeverity(vehicle,{throttle=0,brake=0,tractionControl=true}={}){
 const v=vehicle||{};
 const slip=Math.max(0,Number(v.slip)||0,Number(v.slipSeverity)||0);
 const sliding=v.sliding?Math.max(.45,slip):0;
 const abs= v.absActive?Math.max(.14,Number(v.absSlip)||0)*.5:0;
 const limited=v.tractionLimited&&throttle>.25?Math.max(.16,slip):0;
 const base=Math.max(slip,sliding,abs,limited);
 // Only pulse while the driver is actually asking for drive/brake force.
 const demand=Math.max(clamp01(throttle),clamp01(brake));
 if(demand<.15)return 0;
 return Math.min(1,base);
}
function clamp01(x){const n=Number(x);return Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;}
// All haptic events for one solver step. Returns [] when nothing should fire.
export function hapticEvents(prevVehicle,nextVehicle,config={}){
 const events=[];
 const shift=shiftHapticEvent(prevVehicle,nextVehicle,config);
 if(shift)events.push(shift);
 const sev=tractionSlipSeverity(nextVehicle,config);
 if(sev>TRACTION_HAPTIC_THRESHOLD)events.push({type:'traction',severity:+sev.toFixed(3)});
 return events;
}
// Dispatch one event to a haptics controller (from platform/haptics.js). Older controllers without the
// v4.4.0 methods gracefully fall back to the closest v4.3.0 method.
export function dispatchHapticEvent(haptics,event){
 if(!haptics||!event)return false;
 switch(event.type){
  case 'upshift':return haptics.upshift?.()??false;
  case 'upshiftHard':return haptics.upshiftHard?.()??haptics.upshift?.()??false;
  case 'downshift':return haptics.downshift?.()??false;
  case 'downshiftBlip':return haptics.downshiftBlip?.()??haptics.downshift?.()??false;
  case 'paddle':return haptics.paddleShift?.()??haptics.paddle?.()??false;
  case 'moto':return haptics.moto?.()??haptics.paddle?.()??false;
  case 'hpattern':return haptics.hpattern?.(event.smoothness)??false;
  case 'neutral':return haptics.neutral?.()??haptics.shift?.()??false;
  case 'reverse':return haptics.reverse?.()??haptics.neutral?.()??false;
  case 'grind':return haptics.grind?.()??false;
  case 'traction':return haptics.traction?.(event.severity)??false;
  default:return false;
 }
}
