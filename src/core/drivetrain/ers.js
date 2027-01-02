// v4.2.0 F1 parallel hybrid ERS (MGU-K energy store) and DRS drag-reduction model (pure).
// The MGU-K sits directly on the driveline: its deployment torque adds to the V6 turbo's
// crank torque through the 8-speed gearbox, and braking / lift-off turns it into a generator
// that refills the battery. Deployment modes follow Formula 1 practice:
//   recharge – no electric boost, maximum energy harvesting
//   balanced – partial deployment under load, normal harvesting
//   overtake – full MGU-K deployment while the store has charge
import {clamp} from '../math/physicsMath.js';

export const ERS_MODES=Object.freeze(['recharge','balanced','overtake']);
export const ERS_CONFIG=Object.freeze({
 mgukKW:120,        // MGU-K peak power (kW), 2014+ F1 regulation value
 regenKW:120,       // max harvesting power under braking / lift-off
 socMin:4,          // usable energy floor (%)
 socCeiling:95,     // top guard (%)
 balancedFrac:.45,  // fraction of MGU-K power in balanced mode
 overtakeFrac:1,    // full deployment in overtake
 rechargeFrac:0,    // no deployment while recharging
 drsMinSpeed:45,    // m/s (~162 km/h) before DRS can open
 drsMinThrottle:.5, // DRS closes when the driver lifts
 defaultDragDrop:.25, // drag-area reduction when DRS is open (25 %)
});

export function normalizeErsMode(mode,fallback='balanced'){
 const m=String(mode||'').toLowerCase();
 if(ERS_MODES.includes(m))return m;
 if(m==='charge')return 'recharge';
 if(m==='ev'||m==='auto')return fallback;
 return fallback;
}
export function initialErs(profile={}){
 const p=profile||{};
 return {soc:clamp(Number.isFinite(p.ersSocStart)?p.ersSocStart:70,0,100),deployKW:0,regenKW:0,batteryKW:0,harvestWh:0,deployWh:0,drs:false,drsActive:false,mode:'balanced'};
}
// Whether DRS may open: enabled, fast enough, throttle on and ignition live.
export function drsEligible({drs=false,throttle=0,speed=0,ignition=true}={}){
 return !!(drs&&ignition&&clamp(throttle,0,1)>=ERS_CONFIG.drsMinThrottle&&Math.abs(speed)>=ERS_CONFIG.drsMinSpeed);
}
// One ERS step. dt in seconds. Returns the new battery state and instantaneous electric flows (kW).
export function stepErs(state,{mode='balanced',throttle=0,brake=0,speed=0,ignition=true,drs=false,dt=0,profile={},ersMode=null}={}){
 const p={...ERS_CONFIG,...(profile||{})};
 const kwh=Math.max(.2,Number(profile?.batteryKWh)||4);
 const soc=clamp(Number.isFinite(state?.soc)?state.soc:p.ersSocStart??70,0,100);
 const h=clamp(Number(dt)||0,0,.25);
 const activeMode=normalizeErsMode(ersMode??mode);
 const drsActive=drsEligible({drs,throttle,speed,ignition});
 const mgukKW=clamp(Number(p.mgukKW)||120,0,400);
 const capFrac=clamp((soc-p.socMin)/12,0,1); // taper when the store is nearly empty
 let deployKW=0;
 if(ignition&&h>0&&clamp(throttle,0,1)>.05&&activeMode!=='recharge'){
  const frac=activeMode==='overtake'?p.overtakeFrac:activeMode==='balanced'?p.balancedFrac:activeMode==='ev'?1:p.rechargeFrac;
  const demand=mgukKW*frac*clamp((clamp(throttle,0,1)-.05)/.45,0,1);
  deployKW=Math.min(demand,capFrac*mgukKW);
 }
 // Harvest: braking recovers at full regen power, closed-throttle coasting at a partial rate.
 // In recharge mode the MGU-K also harvests lightly under load.
 let regenKW=0;
 if(ignition&&h>0&&Math.abs(speed)>2.5){
  const room=Math.max(0,p.socCeiling-soc)*.01*kwh*3600000/h/1000; // kW that fills the remaining headroom
  const regenMax=clamp(Number(p.regenKW)||120,0,400);
  let want=0;
  if(brake>.02)want=regenMax*clamp(brake*1.2,.2,1);
  else if(clamp(throttle,0,1)<.02)want=regenMax*.75*clamp((Math.abs(speed)-2.5)/12,0,1);
  else if(activeMode==='recharge')want=regenMax*.55*clamp((clamp(throttle,0,1)-.05)/.6,0,1);
  regenKW=Math.min(want,room);
 }
 const batteryKW=deployKW-regenKW; // + discharging, − charging
 const socNext=clamp(soc-batteryKW*h/(3600*kwh)*100,0,100);
 return {soc:socNext,deployKW:+deployKW.toFixed(3),regenKW:+regenKW.toFixed(3),batteryKW:+batteryKW.toFixed(3),
  harvestWh:(state?.harvestWh||0)+regenKW*h/3600,deployWh:(state?.deployWh||0)+deployKW*h/3600,
  drsActive,mode:activeMode};
}
// Aerodynamic drag-area multiplier: 1 closed, (1 − drop) with DRS open.
export function drsDragFactor(drsActive,profile={}){
 if(!drsActive)return 1;
 const drop=clamp(Number.isFinite(profile?.drsDragReduction)?profile.drsDragReduction:ERS_CONFIG.defaultDragDrop,0,.5);
 return 1-drop;
}
// UI view model for the F1 ERS/DRS telemetry (pure).
export function ersViewModel({power={},spec={},vehicle={},mode='balanced'}={}){
 const hp=spec?.hybridProfile||{};
 const soc=clamp(Number.isFinite(power.soc)?power.soc:70,0,100);
 const drsActive=power.drsActive!==undefined?!!power.drsActive:drsEligible({drs:!!power.drs,throttle:power.throttle??1,speed:Math.abs(vehicle.speed||0),ignition:true});
 const speedKmh=Math.abs(vehicle.speed||0)*3.6;
 return {
  parallel:!!hp.parallel,mgukKW:hp.mgukKW??ERS_CONFIG.mgukKW,soc,
  deployKW:Math.max(0,power.motorKW||0),regenKW:Math.max(0,power.regenKW||0),
  batteryKW:power.batteryKW??((power.motorKW||0)-(power.regenKW||0)),
  mode:normalizeErsMode(mode),drs:!!power.drs,armed:!!power.drs,
  drsActive,drsEligible:drsEligible({drs:true,throttle:power.throttle??1,speed:Math.abs(vehicle.speed||0),ignition:true}),
  speedKmh,low:soc<=15,charging:(power.regenKW||0)>(power.motorKW||0),
  deployedWh:power.deployWh||0,harvestedWh:power.harvestWh||0,
 };
}
