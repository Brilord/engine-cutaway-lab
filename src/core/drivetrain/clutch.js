// v4.2.0 manual clutch & H-pattern shifter physics helpers (pure).
// Pedal travel: 0 = fully released (clutch engaged), 1 = pedal floored (clutch disengaged).
// A progressive bite window gives a real slip zone; dumping the pedal at low RPM either
// stalls (assist off) or bog, and shifting without the clutch is rejected unless the
// engine speed is rev-matched or auto-clutch assist is enabled.
import {clamp} from '../math/physicsMath.js';

export const CLUTCH=Object.freeze({
 biteStart:.42,      // pedal travel where the release bearing starts to lift the plate
 biteEnd:.74,        // pedal travel where the clutch is fully disengaged
 launchRise:1.9,     // slipping launch target RPM = idle + throttle * idle * launchRise
 stallEngagement:.85,// engagement above which a dumped clutch can stall the engine
 stallShaftRatio:.5, // road-shaft speed below idle × this counts as a standstill dump
 revMatchRPM:450,    // clutchless H-pattern shifts need engine and target shaft within this
 grindSeconds:.45,   // how long the "grind / rejected" feedback lasts
 assistFloor:.78,    // auto-clutch holds at least this much pedal pedal when creeping
});

// Smooth engagement curve: 1 = locked, 0 = free. Monotonic decreasing in pedal travel.
export function clutchEngagement(pedal){
 const p=clamp(Number(pedal)||0,0,1);
 if(p<=CLUTCH.biteStart)return 1;
 if(p>=CLUTCH.biteEnd)return 0;
 const x=(p-CLUTCH.biteStart)/(CLUTCH.biteEnd-CLUTCH.biteStart);
 return 1-(x*x*(3-2*x));
}
// Pedal travel (%) at which the torque starts to bite and where the plate is fully open.
export const clutchBitePoint=()=>CLUTCH.biteStart;
export const clutchReleasePoint=()=>CLUTCH.biteEnd;
export const clutchInBite=(pedal)=>{const p=clamp(Number(pedal)||0,0,1);return p>CLUTCH.biteStart&&p<CLUTCH.biteEnd;};

// Auto-clutch assist: keeps the pedal partly in around idle/standstill so the engine cannot
// stall, then hands the clutch fully over as revs or road speed rise.
export function assistClutchPedal({rpm=800,shaft=0,idle=800}){
 if(shaft>=idle*1.8)return 0;
 const launch=clamp(1-(Math.max(rpm,idle)-idle)/(idle*1.6),0,1);
 // At idle the auto clutch holds the pedal inside the bite window; it eases off as RPM climbs.
 return clamp(.35+launch*.28,0,1);
}
// Effective engagement with optional assist. Assist never overrides a driver pressing the pedal
// further; it only keeps the clutch slipping around idle/standstill so the engine cannot stall.
export function effectiveEngagement({pedal=0,rpm=800,shaft=0,idle=800,assist=false}){
 const manual=clutchEngagement(pedal);
 const autoPedal=assist?assistClutchPedal({rpm,shaft,idle}):0;
 const engagement=assist?clutchEngagement(Math.max(clamp(Number(pedal)||0,0,1),autoPedal)):manual;
 return {engagement,manual,autoPedal};
}

// Coupling for a manual combustion car: slipping launch target, transmitted torque fraction,
// stall on a dumped clutch at low RPM and bogging when lugging a high gear at low speed.
export function manualDriveState({pedal=0,throttle=0,rpm=800,shaft=0,idle=800,gear=1,assist=false}={}){
 const {engagement,manual,autoPedal}=effectiveEngagement({pedal,rpm,shaft,idle,assist});
 const launchTarget=Math.max(idle,idle+clamp(throttle,0,1)*idle*CLUTCH.launchRise);
 const slipping=engagement<.999;
 // Slipping: engine heads towards the higher of road speed and launch RPM. Locked: road speed drives it.
 const target=Math.max(idle,shaft+(Math.max(shaft,launchTarget)-shaft)*(1-engagement));
 const lock=!slipping?clamp((shaft-(idle+50))/650,0,1):engagement*.6;
 // Stall: clutch dumped with the car (almost) stationary and not enough throttle.
 const stall=!assist&&engagement>=CLUTCH.stallEngagement&&shaft<idle*CLUTCH.stallShaftRatio&&rpm<idle*1.1&&clamp(throttle,0,1)<.34;
 // Bog: letting the clutch out in a tall gear at low road speed loads the engine heavily.
 const bog=!assist&&engagement>.6&&gear>=3&&shaft<idle*1.35&&shaft>0&&clamp(throttle,0,1)>.2;
 const multiplier=clamp(engagement*(bog?.5:1),0,1);
 return {engagement,manual,autoPedal,slipping,lock,target,multiplier,stall,bog,bite:clutchInBite(pedal)};
}

// H-pattern gate layout for an n-speed gearbox + reverse: returns selectable slots in a
// 3-column grid (odd gears top row, even gears bottom row, N in the middle, R on the far column).
export function hPatternGate(n){
 const count=Math.max(1,Math.round(n)||1);
 const cols=Math.max(2,Math.ceil(count/2));
 const slots=[{id:0,label:'N',col:Math.floor(cols/2),row:.5,kind:'neutral'}];
 for(let g=1;g<=count;g++){
  const index=g-1,row=index%2===0?0:1; // top row: 1,3,5… bottom row: 2,4,6…
  slots.push({id:g,label:String(g),col:Math.floor(index/2),row,kind:'gear'});
 }
 slots.push({id:-1,label:'R',col:cols,row:1,kind:'reverse'});
 return {cols:cols+1,slots,neutral:{col:Math.floor(cols/2),row:.5}};
}
// Nearest gate slot to a pointer position (normalised col/row) for drag shifting.
export function nearestGateSlot(gate,x,y){
 let best=null,dist=Infinity;
 for(const s of gate.slots){
  const dx=s.col-x,dy=(s.row-y)*2;
  const d=dx*dx+dy*dy;
  if(d<dist){dist=d;best=s;}
 }
 return best;
}

// Decide whether a requested manual shift is accepted. H-pattern (needsClutch) needs clutch
// disengagement, rev-match or auto assist; sequential/paddle boxes shift clutchless with a cut.
export function evaluateShift({current=1,target=1,gearCount=6,rpm=800,shaft=0,pedal=0,assist=false,needsClutch=true,revCeiling=8000,shaftAt=v=>v}){
 const t=Math.round(target);
 if(!Number.isInteger(t)||t<1||t>gearCount)return {accepted:false,grind:false,reason:'range'};
 if(t===current)return {accepted:true,grind:false,reason:'same'};
 const nextShaft=shaftAt(t);
 // Over-rev protection on a downshift.
 if(t<current&&nextShaft>revCeiling)return {accepted:false,grind:false,reason:'overrev'};
 if(!needsClutch)return {accepted:true,grind:false,reason:'clutchless',blip:t<current};
 const engagement=clutchEngagement(pedal);
 const revMatch=Math.abs(rpm-nextShaft)<=CLUTCH.revMatchRPM;
 const ok=assist||engagement<=.35||revMatch;
 return ok?{accepted:true,grind:false,reason:assist?'assist':engagement<=.35?'clutch':'revmatch',blip:t<current&&engagement>.35}:{accepted:false,grind:true,reason:'grind'};
}
