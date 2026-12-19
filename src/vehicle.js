// Vehicle model composes transmission, tire forces and longitudinal mechanics.
import {transmissionProfile} from './transmissionPresets.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
import {clamp,GRAVITY,rpmToOmega} from './physicsMath.js';
import {GEARS,wheelRPM,gearRatio,shaftRPM,selectGear,planTransmission,coupledRPM,couplingState} from './transmission.js';
import {resistance,integrateLongitudinal,powerLimitedForce,brakeThermal} from './longitudinal.js';
import {roadConditions,tractionCapacity,brakeFade,tractiveForce} from './traction.js';
export {GEARS,wheelRPM,shaftRPM,selectGear,coupledRPM};
export const REGEN_EFF=.82;
export const initialVehicle=()=>({speed:0,gear:1,shiftTime:0,shiftCooldown:0,distance:0,acceleration:0,brakeTemp:25,brakeEnergy:0,wheelRPM:0,driveForce:0,brakeForce:0,wheelKW:0,shaftRPM:0,converterSlip:0,converterLock:0,transmissionTemp:25,tractionLimited:false,slip:0,gripForce:0,regenKW:0,regenForce:0,regenEnergy:0,gradeForce:0,elapsed:0,zeroTo100:null,batterySOC:65,motorAssistKW:0,systemInputKW:0,engineChargeKW:0});
export function vehicleSpec(spec,hybrid=false,payloadKg=0,aeroMode='top'){
 const real=spec.vehicleProfile;
 const aero=real?.aeroModes?.[aeroMode]||real?.aeroModes?.top;
 if(real)return {realProfile:true,mass:real.mass+clamp(Number(payloadKg)||0,0,600),curbMass:real.mass,radius:real.radius,finalDrive:real.transmission.finalDrive,gears:real.transmission.ratios,transmission:real.transmission,hybrid:false,cdA:aero?.cdA??real.cdA,highSpeedCdA:aero?.highSpeedCdA,roadLoad:real.roadLoad,crr:real.crr,highSpeedCrr:real.highSpeedCrr,efficiency:real.efficiency,layout:real.layout,wheelbase:real.wheelbase,cgHeight:real.cgHeight,frontWeight:real.frontWeight,mu:real.mu,topKmh:aero?.topKmh??real.topKmh,brakeMu:real.calibration?.brakeMu,airBrakeCdA:real.calibration?.airBrakeCdA,airBrakeLiftArea:real.calibration?.airBrakeLiftArea,brakePowerLimitKW:real.calibration?.brakePowerLimitKW,powerSplit:real.powerSplit};

 const heavy=spec.liters>8,moto=spec.liters<.5||['single','i2','two250'].includes(spec.id);
 const mass=moto?(spec.id==='i2'?240:260):heavy?clamp(spec.liters*850,7000,26000):clamp(1050+spec.liters*170,1100,2600),radius=heavy?.52:moto?.30:.32;
 const p=hybrid?(spec.hybridProfile||DEFAULT_HYBRID):null,transmission=transmissionProfile(spec,p?.radius??radius,p);
 const layout=moto||heavy||['v8c','v8f','v10','v12','i6','boxer6','rotary'].includes(spec.id)?'RWD':spec.id==='w16'?'AWD':'FWD';
 return {mass:(p?.mass??mass)+clamp(Number(payloadKg)||0,0,600),curbMass:p?.mass??mass,radius:p?.radius??radius,finalDrive:transmission.finalDrive,gears:transmission.ratios,transmission,hybrid,motorRatio:p?.motorRatio??8.5,motorMaxRPM:p?.motorMaxRPM??10500,motorNm:p?.motorNm??210,cdA:p?.cdA??(heavy?4.8:moto?.52:.67),crr:.012,efficiency:.88,layout:spec.id==='hybrid_truck'?'RWD':layout,wheelbase:heavy||spec.id==='hybrid_truck'?4.8:moto?1.45:2.7,cgHeight:heavy||spec.id==='hybrid_truck'?1.15:moto?.58:.53,frontWeight:spec.id==='hybrid_truck'?.49:layout==='FWD'?.60:.49,topKmh:spec.id==='truck13'||spec.id==='hybrid_truck'?90:undefined};
}
// Soft electronic limiter is separate from redline. It removes drive torque, not momentum.
export const governorFactor=(speed,v)=>v.topKmh?clamp((v.topKmh/3.6-speed)/.25,0,1):1;
export function advanceVehicle(s,c,dt){
 dt=clamp(dt,0,.1);
 const {spec,power,output,selector}=c,v=vehicleSpec(spec,c.hybrid,c.tune?.payloadKg,c.tune?.aeroMode),brake=clamp(c.brake||0,0,1),throttle=brake>.02?0:clamp(c.throttle||0,0,1),tune=c.tune||{};
 const tx=c.transmission||planTransmission(s,v,spec,throttle,selector,dt),ratio=gearRatio(tx.gear,v),shaft=shaftRPM(s.speed,tx.gear,v);
 const coupling=c.coupling||couplingState(s,v,spec,throttle,selector,tx.gear,dt,tx.shiftTime);
 const cap=c.revCeiling??spec.maxRPM,canDrive=!v.transmission.bench&&selector==='D'&&c.ignition&&throttle>0&&(v.hybrid?power.motorKW>0:power.combustion);
 const torque=v.hybrid?(power.motorTorque??Math.min(v.motorNm,(power.motorKW||0)*1000/Math.max(45,rpmToOmega(shaft)))):Math.max(0,output.torque);
 const limiter=v.powerSplit?1:v.hybrid?clamp((v.motorMaxRPM-shaft)/500,0,1):clamp((cap-shaft)/Math.max(5,cap*.002),0,1);
 const speedRatio=clamp(shaft/Math.max(800,power.rpm||800),0,1);
 const multiplier=v.transmission.kind==='converter'?1+(1-coupling.lock)*.65*(1-speedRatio):1;
 const transfer=tx.shiftTime>0?(v.transmission.shiftTransfer??.22):1;let raw=canDrive?torque*ratio*v.efficiency*transfer*limiter*multiplier/v.radius:0;
 const speedGovernor=c.speedGoverned?1:governorFactor(s.speed,v);
 raw*=speedGovernor;
 const available=Math.max(0,v.hybrid?power.motorKW:output.kw)*1000*v.efficiency;
 let budget=v.hybrid?Math.max(available,(power.motorAvailableKW||0)*1000*v.efficiency):available;
 const ps=v.powerSplit,soc=s.batterySOC??65;
 const assistScale=ps?.assistTaperStart?clamp(1-(s.speed*3.6-ps.assistTaperStart)/(ps.assistTaperEnd-ps.assistTaperStart),.12,1):1;
 const assistLimit=ps&&dt>0?Math.min(ps.motorKW,ps.dischargeKW*assistScale,Math.max(0,soc-30)*.01*ps.batteryKWh*3600/dt*.9):0;
 if(ps){
  const systemKW=canDrive?Math.min(ps.systemKW*throttle,output.kw+assistLimit*throttle):0;
  budget=systemKW*1000*v.efficiency*speedGovernor;
  raw=canDrive?ps.launchForce*throttle*speedGovernor:0;
 }
 const road=roadConditions(v,tune),grip=tractionCapacity(v,road,s.acceleration||0);
 const powerBound=powerLimitedForce(raw,budget,s.speed+Math.max(0,-road.gradeForce/v.mass)*dt,v.mass,dt);
 const tractive=tractiveForce(powerBound,grip,tune.tractionControl!==false);
 const driveForce=tractive.force;
 const airBrake=v.airBrakeCdA?clamp((brake-.5)*2,0,1)*clamp((s.speed-20)/15,0,1):0;
 const baseCdA=v.highSpeedCdA&&s.speed>=50?v.highSpeedCdA:v.cdA;
 const cdA=baseCdA+airBrake*((v.airBrakeCdA??baseCdA)-baseCdA);
 const {rolling,drag}=resistance(s.speed,{...v,cdA},driveForce+Math.max(0,-road.gradeForce));
 const engineBrake=selector==='D'&&!v.hybrid&&!ps&&throttle===0&&s.speed>1&&(power.phase==='running'||power.combustion)&&shaft>(spec.idleRPM??800)+250?Math.min(grip,v.mass*.45,spec.liters*8*ratio/v.radius)*coupling.lock:0;
 const brakeMu=v.brakeMu?road.mu*v.brakeMu/(v.mu||.95):road.mu;
 const aeroNormal=airBrake*.5*1.225*(v.airBrakeLiftArea||0)*s.speed*s.speed;
 const requestedBrake=Math.max(brake,selector==='P'?1:0)*(v.mass*(v.brakeMu?v.brakeMu*GRAVITY:8.2)+aeroNormal*brakeMu);
 // Total tire braking capacity includes engine braking. A parked vehicle holds against grade.
 const totalBrake=Math.min(Math.max(0,brakeMu*(road.normal+aeroNormal)-engineBrake),requestedBrake);
 let regenForce=0;
 if(v.hybrid&&selector==='D'&&c.ignition&&tune.regen!==false&&s.speed>.5&&brake>0){
  const hp=spec.hybridProfile||DEFAULT_HYBRID;
  const headroom=dt>0?Math.min(hp.chargeKW,Math.max(0,100-(c.previousSOC??power.soc))*hp.batteryKWh*.01*3600/dt):0;
  const regenBudget=Math.min(headroom/REGEN_EFF,hp.motorKW*.65)*1000;
  const maxSpeed=s.speed+Math.max(0,-road.gradeForce/v.mass)*dt;
  regenForce=Math.min(totalBrake,grip,hp.motorNm*.65*ratio/v.radius,regenBudget/Math.max(.5,maxSpeed))*clamp((s.speed-.5)/2,0,1);
 }
 if(ps&&selector==='D'&&c.ignition&&tune.regen!==false&&s.speed>.5&&brake>0&&dt>0){
  const headroom=Math.min(ps.chargeKW,Math.max(0,80-soc)*ps.batteryKWh*.01*3600/dt);
  regenForce=Math.min(totalBrake,grip,headroom/REGEN_EFF*1000/Math.max(.5,s.speed+Math.max(0,-road.gradeForce/v.mass)*dt))*clamp((s.speed-.5)/2,0,1);
 }
 const friction=Math.min(Math.max(0,totalBrake-regenForce)*brakeFade(s.brakeTemp),v.brakePowerLimitKW&&s.speed>0?(v.brakePowerLimitKW+650*(1-clamp((s.speed-75)/25,0,1)))*1000/s.speed:Infinity);
 const brakeForce=s.speed>0?friction+regenForce:Math.min(friction,Math.max(0,driveForce-road.gradeForce));
 const k=integrateLongitudinal(s.speed,driveForce-rolling-drag-engineBrake-brakeForce-road.gradeForce,v.mass,dt);
 const regenKW=dt>0?regenForce*k.distance/dt/1000*REGEN_EFF:0;
 const thermal=brakeThermal(s,Math.max(0,brakeForce-regenForce),k.distance,v,dt);
 const nextShaft=shaftRPM(k.speed,tx.gear,v),converterSlip=!v.hybrid&&!ps&&selector==='D'?Math.max(0,(power.rpm||0)-nextShaft):0;
 // Approximate clutch/converter slip dissipation; never count more than engine input power.
 const wheelKW=dt>0?driveForce*k.distance/dt/1000:0;
 const systemInputKW=ps?wheelKW/v.efficiency:0;
 const motorAssistKW=ps?Math.min(assistLimit,Math.max(0,systemInputKW-output.kw)):0;
 const chargeHeadroom=ps&&dt>0?Math.min(ps.chargeKW,Math.max(0,80-soc)*.01*ps.batteryKWh*3600/dt):0;
 const engineChargeKW=ps&&canDrive&&soc<65?Math.min(Math.max(0,chargeHeadroom-regenKW),Math.max(0,output.kw-systemInputKW)*.9):0;
 const batterySOC=ps?clamp(soc+(regenKW+engineChargeKW-motorAssistKW/.9)*dt/(3600*ps.batteryKWh)*100,30,80):soc;
 const slipHeat=canDrive&&!v.hybrid&&!ps?Math.max(0,Math.min(output.kw-wheelKW,torque*rpmToOmega(converterSlip)/1000*(1-coupling.lock))):0;
 const transmissionTemp=clamp(25+((s.transmissionTemp||25)-25)*Math.exp(-dt*.025)+slipHeat*dt/Math.max(12,v.mass*.025),25,250);
 const launching=s.speed===0&&k.speed>0;
 const elapsed=launching?dt:(s.elapsed||0)+(s.speed>0||k.speed>0?dt:0);
 const zeroTo100=(launching?null:s.zeroTo100)??(s.speed<100/3.6&&k.speed>=100/3.6?elapsed-dt+dt*(100/3.6-s.speed)/(k.speed-s.speed):null);
 return {...tx,batterySOC,motorAssistKW,systemInputKW,engineChargeKW,speed:k.speed,distance:s.distance+k.distance,acceleration:k.acceleration,...thermal,wheelRPM:wheelRPM(k.speed,v),driveForce,brakeForce,wheelKW,shaftRPM:nextShaft,converterSlip,converterLock:coupling.lock,transmissionTemp,tractionLimited:tractive.tractionLimited,slip:tractive.slip,gripForce:grip,regenKW,regenForce,regenEnergy:(s.regenEnergy||0)+regenKW*dt/3600,gradeForce:road.gradeForce,elapsed,zeroTo100};
}
export const speedKmh=s=>s.speed*3.6;
