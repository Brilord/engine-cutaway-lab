// Module: app/controller/usePedalRamp — v3.15.0 progressive accelerator ramp (25 ms fixed-dt model) with haptic feedback.
// Press starts the ramp (onPress), dragging down retargets a partial throttle (onDrag), release returns smoothly to idle.
import {useRef} from 'react';
import {idlePedal,pressPedal,releasePedal,dragPedal,stepPedal,crossedMilestones,isFullDetent} from '../../ui/accelPedal.js';
import {applyPedalCalibration} from '../../ui/pedalCalibration.js';

export function usePedalRamp({latest,hapticsRef,setThrottle}){
 const pedalRef=useRef(null);if(!pedalRef.current)pedalRef.current=idlePedal(0);
 const pressing=useRef(false);
 // Returns the applied throttle (0 when blocked by brake, pause or ignition off) so the ramp can detect a hard cutoff.
 // v4.5.0: the pedal travel (raw ramp value) is mapped through the saved calibration (dead zone, curve,
 // sensitivity) before it reaches the solver. Default calibration is the exact identity.
 function changeThrottle(v){const c=latest.current;const raw=Number.isFinite(+v)?+v:0;const mapped=applyPedalCalibration(Math.max(0,Math.min(1,raw)),c.pedalCalibration);const n=c.ignition&&!c.paused&&(c.brake||0)<.02?mapped:0;latest.current.throttle=n;setThrottle(n);return n;}
 function advancePedal(ms){
  const st=pedalRef.current;if(!st||st.phase!=='moving')return;
  const next=stepPedal(st,ms);if(next===st)return;
  pedalRef.current=next;
  const applied=changeThrottle(next.value);
  if(next.value>0&&applied===0){pressing.current=false;pedalRef.current=idlePedal(0);hapticsRef.current?.cancel();return;}
  const hp=hapticsRef.current;
  if(hp&&pressing.current){if(crossedMilestones(st.value,next.value).length)hp.step();if(isFullDetent(st.value,next.value))hp.detent();}
 }
 function pressAccelerator(){
  const c=latest.current;if(!c.ignition||c.paused)return;
  const st=pedalRef.current||idlePedal(0);
  pressing.current=true;
  if(st.phase==='hold'&&st.value>=1)return;
  hapticsRef.current?.tap();
  pedalRef.current=pressPedal(st);
 }
 function dragAccelerator(target){if(!pressing.current)return;pedalRef.current=dragPedal(pedalRef.current,target);}
 function releaseAccelerator(){
  const st=pedalRef.current||idlePedal(0);
  if(!pressing.current&&st.phase!=='moving'&&st.value<=0)return;
  pressing.current=false;
  if(st.value<=0){pedalRef.current=idlePedal(0);return;}
  hapticsRef.current?.release();
  pedalRef.current=releasePedal(st);
 }
 return {pedalRef,pressing,changeThrottle,advancePedal,pressAccelerator,dragAccelerator,releaseAccelerator};
}
