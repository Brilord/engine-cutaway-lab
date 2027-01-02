// v4.3.0 pure haptic trigger logic: decides which gear-shift and traction events fire each solver tick.
// No DOM / React / imports so it can be unit-tested in Node and reused by the runtime clock.
export const SHIFT_HAPTIC_TYPES=Object.freeze(['upshift','downshift','paddle','grind']);
export const TRACTION_HAPTIC_THRESHOLD=.12;

export function isPaddleShift(engine,hPattern=true){
 if(!engine||engine.hybrid||engine.ev)return false;
 if(hPattern===false)return true;
 return /^f1_|^bike_/.test(engine.id||'');
}
// Gear change between two solver snapshots. Grinding (a rejected H-pattern gate) takes priority.
export function shiftHapticEvent(prev={},next={},config={}){
 const pg=Math.round(prev.gear||0),ng=Math.round(next.gear||0);
 const grindNow=Number(next.grindTimer)||0,grindPrev=Number(prev.grindTimer)||0;
 if(grindNow>0&&grindNow>grindPrev)return {type:'grind'};
 if(!pg||!ng||pg===ng)return null;
 const selector=config.selector||'D';
 if(!['D','M','R'].includes(selector))return null;
 if(config.paddle)return {type:'paddle',from:pg,to:ng};
 return {type:ng>pg?'upshift':'downshift',from:pg,to:ng};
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
// Dispatch one event to a haptics controller (from platform/haptics.js).
export function dispatchHapticEvent(haptics,event){
 if(!haptics||!event)return false;
 if(event.type==='upshift')return haptics.upshift?.()??false;
 if(event.type==='downshift')return haptics.downshift?.()??false;
 if(event.type==='paddle')return haptics.paddle?.()??false;
 if(event.type==='grind')return haptics.grind?.()??false;
 if(event.type==='traction')return haptics.traction?.(event.severity)??false;
 return false;
}
