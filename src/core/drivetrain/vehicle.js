// Vehicle model composes transmission, tire forces and longitudinal mechanics.
import {transmissionProfile} from './transmissionPresets.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
import {hybridBands,HYBRID_SOC} from './hybrid.js';
import {evBands} from './ev.js';
import {applicationFor} from '../data/vehicleApplications.js';
import {clamp,GRAVITY,rpmToOmega,AIR_DENSITY} from '../math/physicsMath.js';
import {GEARS,wheelRPM,gearRatio,shaftRPM,selectGear,planTransmission,coupledRPM,couplingState,isDriving,reverseRatio,REVERSE_LIMIT_KMH} from './transmission.js';
import {resistance,integrateLongitudinal,powerLimitedForce,brakeThermal} from './longitudinal.js';
import {roadConditions,tractionCapacity,advanceBrakeFade,FADE,tractiveForce,absBrakeForce} from './traction.js';
import {trackState} from './track.js';
export {GEARS,wheelRPM,shaftRPM,selectGear,coupledRPM};
export const REGEN_EFF=.82;
// v3.10 power-split (Prius) battery bands: assist floor, target and top guard (% SOC).
export const PS_SOC=Object.freeze({floor:30,target:65,ceiling:80});
export const initialVehicle=()=>({speed:0,gear:1,shiftTime:0,shiftCooldown:0,shiftRequest:0,distance:0,acceleration:0,brakeTemp:25,brakeFade:0,brakeEnergy:0,wheelRPM:0,driveForce:0,brakeForce:0,wheelKW:0,shaftRPM:0,converterSlip:0,converterLock:0,transmissionTemp:25,tractionLimited:false,slip:0,gripForce:0,regenKW:0,regenForce:0,regenEnergy:0,gradeForce:0,elapsed:0,zeroTo100:null,batterySOC:65,motorAssistKW:0,systemInputKW:0,engineChargeKW:0,psCharging:false,absActive:false,absSlip:0,brakeLocked:false,motorRamp:0,shiftEase:1,regenEase:0,manualSeq:0,manualTarget:null,grindTimer:0,trackId:'flat',trackGrade:0,lateralG:0,curvature:0,cornerSpeedKmh:999,surfaceMu:.95,sliding:false,slipSeverity:0,layout:'FWD'});
export function vehicleSpec(spec,hybrid=false,payloadKg=0,aeroMode='top'){
 const real=spec.vehicleProfile;
 const aero=real?.aeroModes?.[aeroMode]||real?.aeroModes?.top;
 if(real)return {realProfile:true,mass:real.mass+clamp(Number(payloadKg)||0,0,600),curbMass:real.mass,radius:real.radius,finalDrive:real.transmission.finalDrive,gears:real.transmission.ratios,transmission:real.transmission,hybrid:false,ev:!!real.ev,evProfile:real.evProfile||null,motorRatio:real.evProfile?.motorRatio,motorMaxRPM:real.evProfile?.motorMaxRPM,motorNm:real.evProfile?.motorNm,cdA:aero?.cdA??real.cdA,highSpeedCdA:aero?.highSpeedCdA,roadLoad:real.roadLoad,crr:real.crr,highSpeedCrr:real.highSpeedCrr,efficiency:real.efficiency,layout:real.layout,parallel:false,wheelbase:real.wheelbase,cgHeight:real.cgHeight,frontWeight:real.frontWeight,mu:real.mu,topKmh:aero?.topKmh??real.topKmh,brakeMu:real.calibration?.brakeMu,airBrakeCdA:real.calibration?.airBrakeCdA,airBrakeLiftArea:real.calibration?.airBrakeLiftArea,downforceArea:real.calibration?.downforceArea||0,brakePowerLimitKW:real.calibration?.brakePowerLimitKW,powerSplit:real.powerSplit};

 const heavy=spec.liters>8,moto=spec.liters<.5||['single','i2','two250'].includes(spec.id);
 // v4.1.0 motorsport applications (F1 V10, motorcycles): representative vehicle-level overrides.
 const app=hybrid?null:applicationFor(spec.id);
 const mass=app?app.mass:moto?(spec.id==='i2'?240:260):heavy?clamp(spec.liters*850,7000,26000):clamp(1050+spec.liters*170,1100,2600),radius=app?app.radius:heavy?.52:moto?.30:.32;
 const p=hybrid?(spec.hybridProfile||DEFAULT_HYBRID):null,transmission=spec.customTransmission?{...transmissionProfile(spec,p?.radius??radius,p),ratios:Object.freeze([...spec.customTransmission.ratios]),finalDrive:spec.customTransmission.finalDrive,label:spec.customTransmission.ratios.length+'-speed custom gearbox',kind:'clutch',bench:false}:transmissionProfile(spec,p?.radius??radius,p);
 const layout=app?app.layout:spec.id==='diesel_i6_30'?'AWD':moto||heavy||['v8c','v8f','v10','v12','i6','boxer6','rotary'].includes(spec.id)?'RWD':spec.id==='w16'?'AWD':'FWD';
 return {parallel:!!p?.parallel,mass:(p?.mass??mass)+clamp(Number(payloadKg)||0,0,600),curbMass:p?.mass??mass,radius:p?.radius??radius,finalDrive:transmission.finalDrive,gears:transmission.ratios,transmission,hybrid,ev:false,evProfile:null,motorRatio:p?.motorRatio??8.5,motorMaxRPM:p?.motorMaxRPM??10500,motorNm:p?.motorNm??210,cdA:p?.cdA??app?.cdA??(heavy?4.8:moto?.52:.67),crr:app?.crr??.012,efficiency:app?.efficiency??.88,layout:p?.layout??(spec.id==='hybrid_truck'?'RWD':layout),wheelbase:app?app.wheelbase:heavy||spec.id==='hybrid_truck'?4.8:moto?1.45:2.7,cgHeight:app?app.cgHeight:heavy||spec.id==='hybrid_truck'?1.15:moto?.58:.53,frontWeight:p?.frontWeight??(app?app.frontWeight:spec.id==='hybrid_truck'?.49:layout==='FWD'?.60:.49),mu:p?.mu??app?.mu,topKmh:spec.id==='truck13'||spec.id==='hybrid_truck'?90:undefined};
}
// Soft electronic limiter is separate from redline. It removes drive torque, not momentum.
export const governorFactor=(speed,v)=>v.topKmh?clamp((v.topKmh/3.6-Math.abs(speed))/.25,0,1):1;
export function advanceVehicle(s,c,dt){
 dt=clamp(dt,0,.1);
 const {spec,power,output,selector}=c,v=vehicleSpec(spec,c.hybrid,c.tune?.payloadKg,c.tune?.aeroMode),brake=clamp(c.brake||0,0,1),throttle=brake>.02?0:clamp(c.throttle||0,0,1),tune=c.tune||{};
 const driving=isDriving(selector),reverse=selector==='R',speedAbs=Math.abs(s.speed),moving=speedAbs>0,sign=s.speed>0?1:s.speed<0?-1:0,parallel=!!v.parallel,elec=(v.hybrid&&!parallel)||v.ev,ps=v.powerSplit,elecDrive=elec||!!ps;
 // v4.3.0 track elevation/cornering pre-read (flat strip is grade 0, curvature 0 identity).
 const preRoad=roadConditions(v,tune,null),track=trackState(tune.track,s.distance||0,speedAbs,preRoad.mu);
 const tx=c.transmission||planTransmission(s,v,spec,throttle,selector,dt,track.id==='flat'?(tune.roadGrade||0):track.grade);
 const ratio=reverse?reverseRatio(v):gearRatio(tx.gear,v),shaft=shaftRPM(speedAbs,tx.gear,v);
 const coupling=c.coupling||couplingState(s,v,spec,throttle,selector,tx.gear,dt,tx.shiftTime);
 const cap=c.revCeiling??spec.maxRPM,canDrive=!v.transmission.bench&&driving&&c.ignition&&throttle>0&&(elec?power.motorKW>0:(power.combustion||(parallel&&(power.motorKW||0)>0)));
 const torque=elec?(power.motorTorque??Math.min(v.motorNm,(power.motorKW||0)*1000/Math.max(45,rpmToOmega(shaft)))):Math.max(0,output.torque);
 const limiter=v.powerSplit?1:elec?clamp((v.motorMaxRPM-shaft)/500,0,1):clamp((cap-shaft)/Math.max(5,cap*.002),0,1);
 // v3.18.0 smooth electric torque handoff: first-order ramps on throttle launch and gear
 // engagement remove the 1-step torque steps that felt like jolts during shifts (combustion
 // cars keep the exact previous transfer model, so all calibrations are unchanged).
 const shiftTarget=tx.shiftTime>0?0:1,baseTransfer=v.transmission.shiftTransfer??.22;
 // v4.3.0 electric torque fill: hybrids/EVs keep a larger minimum torque share during a shift so the motor fills the gap.
 const minTransfer=elecDrive?Math.max(baseTransfer,.42):baseTransfer;
 // Slew-rate limited (not a single exponential step) so launch and shift hand-off accelerate smoothly.
 const easeRate=dt/.09,rampRate=dt/.16;
 const shiftEase=elecDrive?clamp((s.shiftEase??1)+clamp(shiftTarget-(s.shiftEase??1),-easeRate,easeRate),0,1):shiftTarget;
 const rampTarget=canDrive?1:0,motorRamp=elecDrive?clamp((s.motorRamp??0)+clamp(rampTarget-(s.motorRamp??0),-rampRate,rampRate),0,1):1;
 const transfer=minTransfer+(1-minTransfer)*shiftEase;
 let raw=canDrive?torque*ratio*v.efficiency*transfer*motorRamp*limiter*(coupling.multiplier??1)/v.radius:0;
 // Reverse is limited to a low maneuvering speed regardless of pedal.
 if(reverse)raw*=clamp((REVERSE_LIMIT_KMH/3.6-speedAbs)/.6,0,1);
 const speedGovernor=c.speedGoverned?1:governorFactor(speedAbs,v);
 raw*=speedGovernor;
 const available=Math.max(0,elec?power.motorKW:output.kw)*1000*v.efficiency;
 let budget=elec?Math.max(available,(power.motorAvailableKW||0)*1000*v.efficiency):available;
 const soc=s.batterySOC??65;
 const assistScale=ps?.assistTaperStart?clamp(1-(speedAbs*3.6-ps.assistTaperStart)/(ps.assistTaperEnd-ps.assistTaperStart),.12,1):1;
 const assistLimit=ps&&dt>0?Math.min(ps.motorKW,ps.dischargeKW*assistScale,Math.max(0,soc-30)*.01*ps.batteryKWh*3600/dt*.9):0;
 if(ps){
  const systemKW=canDrive?Math.min(ps.systemKW*throttle,output.kw+assistLimit*throttle):0;
  budget=systemKW*1000*v.efficiency*speedGovernor;
  raw=canDrive?ps.launchForce*throttle*motorRamp*speedGovernor:0;
  if(reverse)raw*=clamp((REVERSE_LIMIT_KMH/3.6-speedAbs)/.6,0,1);
 }
 const road0=roadConditions(v,tune,track.id==='flat'?null:track);
 // Aerodynamic downforce ∝ v² adds tire normal load for traction and braking.
 const downforce=.5*AIR_DENSITY*(v.downforceArea||0)*s.speed*s.speed;
 const road=downforce>0?{...road0,normal:road0.normal+downforce}:road0;
 const lateralAccel=s.speed*s.speed*track.curvature;
 const grip=tractionCapacity(v,road,s.acceleration||0,lateralAccel);
 const powerBound=powerLimitedForce(raw,budget,speedAbs+Math.max(0,-road.gradeForce/v.mass)*dt,v.mass,dt);
 const tractive=tractiveForce(powerBound,grip,tune.tractionControl!==false);
 const driveMag=tractive.force,driveForce=reverse?-driveMag:driveMag;
 const airBrake=v.airBrakeCdA?clamp((brake-.5)*2,0,1)*clamp((speedAbs-20)/15,0,1):0;
 const baseCdA=v.highSpeedCdA&&speedAbs>=50?v.highSpeedCdA:v.cdA;
 // v4.2.0 F1 DRS: an open drag-reduction flap cuts the car's drag area while the driver keeps the throttle pinned.
 const drsFactor=parallel&&power.drsActive?Math.max(.5,1-(spec.hybridProfile?.drsDragReduction??.25)):1;
 const cdA=baseCdA*drsFactor+airBrake*((v.airBrakeCdA??baseCdA)-baseCdA);
 const {rolling,drag}=resistance(s.speed,{...v,cdA},driveForce+Math.max(0,-road.gradeForce),tune.ambientC);
 // v4.3.0 cornering: tire scrub drag grows with lateral load; past the grip limit the car slides and scrubs speed.
 const latAbs=Math.abs(lateralAccel),gripAccel=Math.max(.01,road.mu*GRAVITY*.92),slideExcess=Math.max(0,latAbs-gripAccel);
 const cornerDrag=speedAbs>0?Math.max(0,v.mass*latAbs*clamp(latAbs/gripAccel,0,.8)*.045+v.mass*slideExcess*.55):0;
 const engineBrake=driving&&!reverse&&!elec&&!ps&&throttle===0&&speedAbs>1&&(power.phase==='running'||power.combustion)&&shaft>(spec.idleRPM??800)+250?Math.min(grip,v.mass*.45,spec.liters*8*ratio/v.radius)*coupling.lock:0;
 const brakeMu=v.brakeMu?road.mu*v.brakeMu/(v.mu||.95):road.mu;
 const aeroNormal=airBrake*.5*1.225*(v.airBrakeLiftArea||0)*s.speed*s.speed;
 const requestedBrake=Math.max(brake,selector==='P'?1:0)*(v.mass*(v.brakeMu?v.brakeMu*GRAVITY:8.2)+aeroNormal*brakeMu+downforce*brakeMu);
 // Tire-limited service braking capacity (includes aerodynamic load and any air-brake load).
 const capacityTotal=Math.max(0,brakeMu*(road.normal+aeroNormal)-engineBrake);
 // ABS modulator keeps the tire near peak slip when demand exceeds grip; without ABS the wheel locks.
 const absResult=absBrakeForce(Math.max(0,requestedBrake-engineBrake),capacityTotal,tune.abs!==false);
 const totalBrake=absResult.force;
 let regenForce=0,regenEase=s.regenEase??0;
 const hybridRegen=(elec||ps||parallel)&&driving&&!reverse&&c.ignition&&tune.regen!==false&&dt>0;
 if(hybridRegen){
  const hp=(elec||parallel)?(v.ev?spec.evProfile:(spec.hybridProfile||DEFAULT_HYBRID)):null;
  const bands=ps?PS_SOC:v.ev?evBands(hp):hybridBands(hp);
  // v3.10 SOC top guard: auto / EV stop at the profile ceiling (85 %), manual CHG at 90 %.
  // v3.18.0 pure EV: regen stops at the EV ceiling (95 %).
  const ceiling=ps?PS_SOC.ceiling:v.ev?bands.ceiling:parallel?(spec.hybridProfile?.ersSocCeiling??95):(c.mode==='charge'?bands.manualCeiling:bands.ceiling);
  const prevSoc=ps?soc:(c.previousSOC??power.soc);
  const headroom=Math.min(ps?ps.chargeKW:hp.chargeKW,Math.max(0,ceiling-prevSoc)*(ps?ps.batteryKWh:hp.batteryKWh)*.01*3600/dt);
  // Braking regen: full above ~9 km/h, fading to zero at 1.8 km/h (low-speed cutoff).
  const brakeActive=brake>0&&speedAbs>.5&&headroom>0;
  if(brakeActive){
   const maxSpeed=speedAbs+Math.max(0,-road.gradeForce/v.mass)*dt;
   const lowCut=clamp((speedAbs-.5)/2,0,1);
   if(ps)regenForce=Math.min(totalBrake,grip,headroom/REGEN_EFF*1000/Math.max(.5,maxSpeed))*lowCut;
   else{const regenBudget=Math.min(headroom/REGEN_EFF,hp.motorKW*.65)*1000;regenForce=Math.min(totalBrake,grip,hp.motorNm*.65*ratio/v.radius,regenBudget/Math.max(.5,maxSpeed))*lowCut;}
   regenEase=Math.max(0,regenEase-dt/.1);
  }
  // v3.10 lift-off / coasting regen, v3.18.0 slew-limited (≈200 ms fade-in) so lifting off or
  // re-applying the throttle never snaps a sudden motor-braking jolt into the car.
  if(brake<=0&&speedAbs>1.2&&headroom>0){
   regenEase=clamp(throttle<.02?regenEase+dt/.2:regenEase-dt/.15,0,1);
   if(regenEase>0){
    const coastCut=clamp((speedAbs-1.2)/3,0,1),coastForce=ps?Math.min(grip,ps.motorNm*.22*ratio/v.radius,Math.min(headroom/REGEN_EFF,ps.chargeKW*.5)*1000/Math.max(.5,speedAbs))*coastCut:Math.min(grip,hp.motorNm*.24*ratio/v.radius,Math.min(headroom/REGEN_EFF,hp.motorKW*.22)*1000/Math.max(.5,speedAbs))*coastCut;
    if(!brakeActive)regenForce=coastForce*regenEase;
   }
  }else if(!brakeActive)regenEase=Math.max(0,regenEase-dt/.15);
 }
 // Thermal brake fade with cooling hysteresis.
 const fadeTarget=clamp(Math.max(0,s.brakeTemp-FADE.engageC)/650,0,FADE.max);
 const fadeState=s.brakeFade===undefined?fadeTarget:advanceBrakeFade(s.brakeFade,s.brakeTemp,fadeTarget,dt);
 const friction=Math.min(Math.max(0,totalBrake-regenForce)*clamp(1-fadeState,0,1),v.brakePowerLimitKW&&speedAbs>0?(v.brakePowerLimitKW+650*(1-clamp((speedAbs-75)/25,0,1)))*1000/speedAbs:Infinity);
 // Holding force at rest (no phantom heat); moving brakes oppose the direction of travel.
 const holding=Math.min(friction,Math.abs(driveForce-road.gradeForce));
 const brakeForce=moving?friction+regenForce:holding;
 const slopePush=driveForce-road.gradeForce;
 let net;
 if(moving)net=driveForce-sign*(rolling+drag+cornerDrag+engineBrake+brakeForce)-road.gradeForce;
 else if(reverse){const resist=Math.min(friction,Math.abs(slopePush));net=Math.abs(slopePush)<=resist?0:slopePush-Math.sign(slopePush)*(resist+rolling+drag);}
 else{const resist=Math.min(friction,Math.max(0,slopePush));net=Math.max(0,slopePush-resist);}
 const k=integrateLongitudinal(s.speed,net,v.mass,dt);
 const regenKW=dt>0&&moving&&!reverse?regenForce*Math.abs(k.distance)/dt/1000*REGEN_EFF:0;
 const thermal=brakeThermal(s,Math.max(0,brakeForce-regenForce),Math.abs(k.distance),v,dt);
 const nextShaft=shaftRPM(Math.abs(k.speed),tx.gear,v),converterSlip=!elec&&!ps&&driving?Math.max(0,(power.rpm||0)-nextShaft):0;
 const wheelKW=dt>0?driveForce*k.distance/dt/1000:0;
 const systemInputKW=ps?wheelKW/v.efficiency:0;
 const motorAssistKW=ps?Math.min(assistLimit,Math.max(0,systemInputKW-output.kw)):0;
 // v3.10: surplus engine power charges the power-split battery automatically whenever the SOC is
 // below the top guard (80 %), tapering over the last few percent so it never overcharges.
 const chargeHeadroom=ps&&dt>0?Math.min(ps.chargeKW,Math.max(0,PS_SOC.ceiling-soc)*.01*ps.batteryKWh*3600/dt):0;
 const psChargeTaper=clamp((PS_SOC.ceiling-soc)/6,.15,1);
 const engineChargeKW=ps&&c.ignition&&!v.transmission.bench&&chargeHeadroom>0?Math.min(Math.max(0,chargeHeadroom-regenKW),Math.max(0,output.kw-systemInputKW)*.9*psChargeTaper):0;
 // v3.10 hysteresis latch for power-split auto charging: start below 63 %, stop at 68 %.
 const psCharging=ps?(s.psCharging?soc<PS_SOC.target+3:soc<PS_SOC.target-2):false;
 const batterySOC=ps?clamp(soc+(regenKW+engineChargeKW-motorAssistKW/.9)*dt/(3600*ps.batteryKWh)*100,PS_SOC.floor,PS_SOC.ceiling):soc;
 // Converter slip dissipation = pump power × (1 − converter efficiency).
 const pumpKW=Math.max(0,output.kw||0),slipEfficiency=coupling.efficiency??1;
 const slipHeat=canDrive&&!elec&&!ps?Math.max(0,Math.min(pumpKW,Math.max(0,pumpKW-wheelKW),pumpKW*(1-slipEfficiency))):0;
 const transmissionTemp=clamp(25+((s.transmissionTemp||25)-25)*Math.exp(-dt*.025)+slipHeat*dt/Math.max(12,v.mass*.025),25,250);
 const launching=s.speed===0&&k.speed!==0;
 const elapsed=launching?dt:(s.elapsed||0)+(speedAbs>0||Math.abs(k.speed)>0?dt:0);
 const zeroTo100=(launching?null:s.zeroTo100)??(s.speed<100/3.6&&k.speed>=100/3.6?elapsed-dt+dt*(100/3.6-s.speed)/(k.speed-s.speed):null);
 return {...tx,batterySOC,regenEase,manualSeq:tx.manualSeq??s.manualSeq??0,grindTimer:Math.max(0,((tx.grindTimer??s.grindTimer)||0)-dt),motorAssistKW,systemInputKW,engineChargeKW,psCharging,psChargeRamp:ps?clamp(Number(c.psChargeRamp)||0,0,.45):0,speed:k.speed,distance:s.distance+k.distance,acceleration:k.acceleration,...thermal,brakeFade:fadeState,absActive:absResult.active,absSlip:absResult.slip,brakeLocked:absResult.locked,wheelRPM:wheelRPM(k.speed,v),driveForce,brakeForce,wheelKW,shaftRPM:nextShaft,converterSlip,converterLock:coupling.lock,converterEfficiency:slipEfficiency,converterMultiplier:coupling.multiplier??1,transmissionTemp,tractionLimited:tractive.tractionLimited,slip:tractive.slip,gripForce:grip,regenKW,regenForce,regenEnergy:(s.regenEnergy||0)+regenKW*dt/3600,gradeForce:road.gradeForce,elapsed,zeroTo100,motorRamp:elecDrive?motorRamp:1,shiftEase:elecDrive?shiftEase:1,trackId:track.id,trackGrade:track.grade,lateralG:track.lateralG,curvature:track.curvature,cornerSpeedKmh:track.cornerSpeedKmh,surfaceMu:road.mu,sliding:track.sliding,slipSeverity:Math.max(tractive.slip,track.sliding?.45+clamp(slideExcess/2,0,.55):0,absResult.active?absResult.slip*.5:0),layout:road.layout};
}
export const speedKmh=s=>s.speed*3.6;
