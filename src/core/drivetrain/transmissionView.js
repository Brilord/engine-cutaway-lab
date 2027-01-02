// v4.1.0 animated transmission view model (pure). Turns the live solver state into every
// quantity the 3D gearbox cutaway needs: gear selected, shaft speeds, clutch engagement,
// synchro sleeve target and torque flow. Shaft speeds follow the real gear ratios:
//   input shaft (engine / motor side)  →  internal gear ratio  →  layshaft / output  →  final drive  →  wheels.
import {gearCount,gearRatio,wheelRPM} from './transmission.js';
import {vehicleSpec} from './vehicle.js';
import {clamp} from '../math/physicsMath.js';
import {clutchEngagement,assistClutchPedal} from './clutch.js';

export function transmissionViewModel({spec,engine,vehicle,power,selector='D',ignition=false,throttle=0,brake=0,clutchPedal=0,hPattern=true,assist=false}={}){
 const s=spec||{},hybrid=!!(engine?.hybrid||s.hybridProfile),ev=!!(engine?.ev||s.evProfile);
 const v=vehicleSpec(s,hybrid);
 const bench=!!v.transmission?.bench,n=gearCount(v);
 const driving=selector==='D'||selector==='M'||selector==='R';
 const gear=bench?1:clamp(Math.round(vehicle?.gear)||1,1,n);
 const ratios=Array.from({length:n},(_,i)=>v.gears[i]); // internal gear ratios
 const overall=Array.from({length:n},(_,i)=>gearRatio(i+1,v)); // internal × final drive
 const fd=n===1&&ev?1:v.finalDrive; // an EV's single ratio already is the motor reduction
 const internal=n===1&&ev?overall[0]:gh(gear-1);
 function gh(i){return ratios[Math.min(n-1,Math.max(0,i))]||1;}
 const speed=Math.abs(Number(vehicle?.speed)||0);
 const wheelRPMv=wheelRPM(speed,v);
 const outputRPM=driving?wheelRPMv*fd:0; // layshaft / gearbox output shaft
 const ratioNow=overall[gear-1]||1;
 const idealInput=driving?wheelRPMv*ratioNow:0; // gearbox input speed matched to road speed
 const shiftTime=Number(vehicle?.shiftTime)||0,shifting=driving&&shiftTime>0;
 const running=ev?!!(power?.motorKW>0):!!(power?.combustion);
 // Input shaft: engine crank rpm for combustion engines, matched road speed for series hybrids/EVs.
 const inputRPM=ev||hybrid?(driving?Math.max(0,vehicle?.shaftRPM??idealInput):0):Math.max(0,Number(power?.rpm)||0);
 // v4.2.0 H-pattern manual cars: the clutch plate separation follows the real pedal / bite curve.
 const manual=!ev&&!hybrid&&!bench&&selector==='M';
 const pedalIn=clamp(Number(clutchPedal)||0,0,1);
 let engagement=1;
 if(manual){
  const auto=assist?clutchEngagement(Math.max(pedalIn,assistClutchPedal({rpm:inputRPM,shaft:idealInput,idle:s.idleRPM??800}))):0;
  engagement=Math.max(clutchEngagement(pedalIn),auto);
 }
 // Clutch / launch coupling: open while shifting or in P/N, clamped during a manual launch.
 const clutch=!driving?0:manual?(shifting?Math.min(engagement,.15):engagement):shifting?0:ev?1:hybrid?1:clamp((inputRPM-(s.idleRPM??800))/700,.25,1);
 // Synchro sleeves sit between gear pairs (1-2, 3-4, ...); one sleeve slides onto the active gear.
 const pair=Math.floor((gear-1)/2),side=(gear-1)%2===0?-1:1;
 const engage=shifting?0:1;
 const pedal=brake>.02?0:clamp(Number(throttle)||0,0,1);
 const torqueFlow=!driving||!ignition?0:ev||hybrid?clamp((power?.motorKW||0)/Math.max(1,(s.evProfile||s.hybridProfile)?.motorKW||40),0,1):clamp(pedal,0,1);
 const rpmLimit=hybrid?(v.motorMaxRPM||s.maxRPM):s.maxRPM||8000;
 return {kind:ev?'ev':hybrid?'hybrid':bench?'bench':'combustion',ev,hybrid,bench,n,gear,ratios,overall,finalDrive:fd,
  inputRPM,outputRPM,wheelRPM:wheelRPMv,idealInput,ratio:ratioNow,internal:internal,
  shifting,shiftTime,clutch,engage,sleeve:{pair,side,x:side*engage},
  torqueFlow:Number.isFinite(torqueFlow)?+torqueFlow.toFixed(3):0,running,ignition:!!ignition,
  rpmLimit,revPct:clamp(inputRPM/Math.max(1,rpmLimit),0,1.2),
  manual,hPattern:!!hPattern,clutchPedal:pedalIn,slip:manual?+(1-engagement).toFixed(3):0,
  grinding:(Number(vehicle?.grindTimer)||0)>0,stalled:power?.phase==='stalled'};
}
// How far through a shift the gearbox is (0 = just left the old gear, 1 = new gear locked).
export function shiftEngagement(clutch,shifting){return shifting?clamp(clutch||0,0,1):1;}
