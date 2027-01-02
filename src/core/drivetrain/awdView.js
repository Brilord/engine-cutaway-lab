// v4.3.0 4WD / AWD torque-vectoring view model (pure).
// Computes the live front/rear and left/right torque split from layout, throttle,
// cornering load and low-grip slip so the 3D transfer-case overlay can show it.
import {clamp} from '../math/physicsMath.js';

export const AWD_LAYOUTS=Object.freeze(['AWD','4WD']);
export function isAwdLayout(layout){return AWD_LAYOUTS.includes(layout);}

// Returns null when the vehicle is not all-wheel drive.
export function awdViewModel({spec,vehicle,power,engine,throttle=0,brake=0,selector='D'}={}){
 const layout=vehicle?.layout||spec?.vehicleProfile?.layout||spec?.layout||'';
 if(!isAwdLayout(layout))return null;
 const v=vehicle||{},p=power||{},t=clamp(Number(throttle)||0,0,1);
 const speed=Math.abs(v.speed||0),accel=Number(v.acceleration)||0;
 const latG=Number(v.lateralG)||0,slip=clamp(Number(v.slipSeverity)||0,0,1);
 const mu=Number(v.surfaceMu)||.95;
 const on=!!v.driveForce||!!(p.motorKW>0)||!!(p.combustion&&t>0);
 // Baseline split: 40/60 front/rear for a sport AWD, front-biased for a transverse FWD-based AWD.
 const frontBase=(spec?.vehicleProfile?.layout==='FWD'||spec?.layout==='FWD')?.55:.42;
 // Squat under acceleration shifts torque rearward; engine braking / lift shifts it forward.
 let front=frontBase-.10*clamp(accel/5,0,1)+.06*clamp(brake||0,0,1);
 // Low grip moves torque to the axle with more available traction (rearward bias under launch).
 front-=.08*slip;
 front=clamp(front,.15,.85);
 const frontPct=Math.round(front*100),rearPct=100-frontPct;
 // Torque vectoring left/right: cornering load favours the outside wheel; slip cuts the inside.
 const vector=clamp(latG*3.2,-22,22);
 const leftBase=50-vector*.5,rightBase=50+vector*.5;
 // Under grip loss, traction control brakes the spinning wheel: its torque share drops.
 const slipSplit=slip*10;
 const leftPct=clamp(Math.round(leftBase-(vector<0?slipSplit:0)),10,90);
 const rightPct=100-leftPct;
 const frontTorque=Math.max(0,(v.driveForce||0)*front),rearTorque=Math.max(0,(v.driveForce||0)*(1-front));
 const active=on&&(t>.03||accel>0.1);
 return {layout,awd:true,active,frontPct,rearPct,leftPct,rightPct,vectorNm:+vector.toFixed(1),
  frontTorqueN:+frontTorque.toFixed(0),rearTorqueN:+rearTorque.toFixed(0),
  vectoring:Math.abs(latG)>.05||slip>.1,tcsIntervene:slip>.12||!!v.tractionLimited,
  grip:mu,slip,latG:+latG.toFixed(2),speedKmh:+(speed*3.6).toFixed(1),selector};
}
