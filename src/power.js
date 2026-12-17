// Educational series-hybrid bench: gasoline engine drives a generator;
// battery and generator power a separate electric motor. No vehicle model.
export const BATTERY_KWH=1.5;
export const IDLE_RPM=800;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function acceleratorTarget(throttle,ceiling,hybrid=false,maxRPM=hybrid?6500:9000){
 const cap=clamp(ceiling,IDLE_RPM,maxRPM);
 return IDLE_RPM+(cap-IDLE_RPM)*Math.pow(clamp(throttle,0,1),1.35);
}
export const HYBRID_MODES=['auto','ev','charge'];
export function initialPower(){return {rpm:0,phase:'off',soc:65,motorRPM:0,engineKW:0,generatorKW:0,motorKW:0,batteryKW:0,starterKW:0,wantsEngine:false,combustion:false};}
export function advancePower(s,c,dt){
 dt=clamp(dt,0,.25);
 const hybrid=!!c.hybrid,ignition=!!c.ignition,throttle=clamp(c.throttle??1,0,1),load=clamp(Math.max(c.load||0,hybrid?(c.throttle??0):0),0,1),mode=c.mode||'auto';
 const targetRPM=acceleratorTarget(throttle,c.targetRPM||IDLE_RPM,hybrid,c.maxRPM??(hybrid?6500:9000));
 // Auto uses hysteresis so the engine does not chatter near the thresholds.
 const wantsEngine=ignition&&(!hybrid||mode==='charge'||(mode==='auto'&&(load>=.62||s.soc<=30||(s.wantsEngine&&(load>.28||s.soc<45)))));
 const canCrank=!hybrid||s.soc>1;
 let phase=s.phase,rpm=s.rpm;
 if(s.phase==='stalled'&&ignition){rpm=0;phase='stalled';}else if(wantsEngine&&canCrank){
  if(rpm<650){phase='cranking';rpm=Math.min(650,rpm+1250*dt);}
  else {phase='running';const target=hybrid?Math.min(targetRPM,6500):targetRPM;if(Number.isFinite(c.driveRPM)&&!hybrid){const coupled=clamp(c.driveRPM,800,c.maxRPM||9000);rpm+=clamp(coupled-rpm,-6000*dt,4200*dt);}else if(c.dynamics&&!hybrid){const d=c.dynamics;const omega=rpm*Math.PI/30;const drive=Math.max(0,d.torque)*clamp((target-rpm)/Math.max(180,target*.12),0,1);const idle=(target<=900&&rpm<850)?Math.max(0,(800-rpm)*.09):0;const friction=Math.max(0,d.friction);const brake=Math.max(0,d.brake);const next=omega+(drive+idle-friction-brake)/Math.max(.035,d.inertia)*dt;rpm=clamp(next*30/Math.PI,0,c.maxRPM||9000);if(rpm<420){phase='stalled';rpm=0;}}else rpm+=clamp(target-rpm,-2200*dt,2600*dt);}
 }else{
  rpm=Math.max(0,rpm-1800*dt);
  phase=rpm>0?'stopping':ignition?'standby':'off';
 }
 const combustion=phase==='running';
 const starterKW=hybrid&&phase==='cranking'?2.2:0;
 const demand=hybrid&&ignition?load*48:0;
 const generatorKW=hybrid&&combustion?Math.min(42,Math.max(0,(rpm-650)*.011),demand/.90+(s.soc<95?(mode==='charge'?18:9):0)):0;
 const engineKW=generatorKW/.90;
 // Battery discharge/charge caps, SOC integration in kWh; no regeneration invented.
 const batteryLimit=s.soc>1?Math.min(50,(s.soc-1)*BATTERY_KWH*.01*3600/Math.max(dt,.001)):0;
 const available=Math.max(0,generatorKW+batteryLimit-starterKW);
 const motorKW=Math.min(demand,available*.90);
 const motorElectrical=motorKW/.90;
 const batteryKW=motorElectrical+starterKW-generatorKW;
 const soc=hybrid?clamp(s.soc-batteryKW*dt/(3600*BATTERY_KWH)*100,1,100):s.soc;
 const motorTarget=hybrid&&ignition&&motorKW>.01?600+load*7200:0;
 const motorRPM=s.motorRPM+clamp(motorTarget-s.motorRPM,-3000*dt,4000*dt);
 return {rpm,phase,soc,motorRPM,engineKW,generatorKW,motorKW,batteryKW,starterKW,wantsEngine,combustion};
}
