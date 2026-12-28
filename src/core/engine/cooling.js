// Reduced-order coupled block / coolant energy model. Units: °C, kW, kJ/K,
// litres/minute. Values are representative assumptions, not OEM cooling maps.
import {clamp} from '../math/physicsMath.js';
const CP=3.65; // approximate water/glycol mixture, kJ/(kg K)
const DENSITY=1.05; // kg/L
const ramp=(v,min,max)=>clamp((v-min)/(max-min),0,1);
const approach=(from,to,dt,tau)=>from+(to-from)*(1-Math.exp(-dt/tau));
export function initialCooling(temperature=25){
 return {blockTemp:temperature,coolant:temperature,radiatorOutlet:temperature,thermostat:0,fan:0,pumpLpm:0,radiatorLpm:0,heatKW:0,rejectedKW:0,blockLossKW:0,blockToCoolantKW:0,ambient:temperature,thermalEnergyKJ:0,storedDeltaKJ:0,energyResidualKJ:0,afterRun:false,shutdown:false};
}
export function coolingCapacity(spec){
 const liters=Math.max(.2,spec.liters),total=spec.vehicleProfile?60+liters*45:28+liters*26;
 return {block:total*.67,coolant:total*.33};
}
export function thermalDerate(coolant,blockTemp=coolant,coolingType="liquid"){
 if(coolingType==="air")return clamp(1-Math.max(0,coolant-125,blockTemp-180)/85,.35,1);
 const effective=Math.max(coolant,blockTemp-35);
 return clamp(1-Math.max(0,effective-110)/75,.35,1);
}
export function stepCooling(previous,benchCoolant,power,rates,output,spec,tune,dt){
 dt=clamp(dt,0,.25);
 const ambient=clamp(Number.isFinite(tune.ambientC)?tune.ambientC:25,-15,45);
 // Warm-start benchmarks and callers may explicitly initialize coolant.
 const matches=previous&&Math.abs(previous.coolant-benchCoolant)<.00001;
 const s=matches?previous:{...initialCooling(benchCoolant),blockTemp:benchCoolant+Math.max(0,benchCoolant-ambient)*.1,thermostat:ramp(benchCoolant,80,98)};
 const liters=Math.max(.2,spec.liters),cap=coolingCapacity(spec),spin=clamp((power.rpm||0)/spec.maxRPM,0,1.1);
 // v3.6 fault model: a cooling fault (0..1) degrades heat rejection. 0 = exact identity.
 const coolingFault=clamp(Number.isFinite(+tune.coolingFault)?+tune.coolingFault:0,0,1),faultScale=1-0.93*coolingFault;
 if(spec.coolingType==='air'){
  // Radial: metal/oil thermal masses, with fin cooling from propeller wash.
  // The legacy coolant state represents oil here, not a water circuit.
  const fan=clamp(approach(s.fan,clamp(tune.cooling??1,0,1)*Math.sqrt(spin),dt,.7),0,1);
  const thermal=Math.max(0,rates.thermalKW||0),waste=Math.max(0,thermal-Math.max(0,output.kw||0));
  const heatKW=power.combustion?Math.min(thermal*.30,waste):0;
  const blockLossKW=liters*(.014+.20*fan)*(s.blockTemp-ambient)*faultScale;
  const rejectedKW=Math.max(0,s.coolant-ambient)*liters*(.015+.035*fan)*faultScale;
  const delta=s.blockTemp-s.coolant,contact=liters*.16;
  const blockToCoolantKW=Math.sign(delta)*Math.min(Math.abs(delta)*contact,dt>0?Math.abs(delta)/(dt*(1/cap.block+1/cap.coolant)):Infinity);
  const blockTemp=s.blockTemp+(heatKW*.85-blockToCoolantKW-blockLossKW)*dt/cap.block;
  const coolant=s.coolant+(heatKW*.15+blockToCoolantKW-rejectedKW)*dt/cap.coolant;
  const storedDeltaKJ=cap.block*(blockTemp-s.blockTemp)+cap.coolant*(coolant-s.coolant);
  return {...s,type:'air',blockTemp,coolant,radiatorOutlet:coolant,thermostat:0,fan,pumpLpm:0,radiatorLpm:0,heatKW,rejectedKW,blockLossKW,blockToCoolantKW,ambient,afterRun:false,shutdown:!!s.shutdown||coolant>=165||blockTemp>=245,storedDeltaKJ,thermalEnergyKJ:(s.thermalEnergyKJ||0)+storedDeltaKJ,energyResidualKJ:storedDeltaKJ-(heatKW-rejectedKW-blockLossKW)*dt};
 }
 const marine=spec.coolingType==='marine';
 const running=(power.rpm||0)>100,afterRun=!running&&Math.max(s.coolant,s.blockTemp-12)>95;
 const pumpEfficiency=clamp(tune.pumpEfficiency??1,0,1);
 const pumpLpm=liters*(running?10+42*Math.sqrt(spin):afterRun?7:0)*pumpEfficiency;
 const target=tune.thermostatMode==='closed'?0:tune.thermostatMode==='open'?1:ramp(s.coolant,80,98);
 const thermostat=clamp(approach(s.thermostat,target,dt,1.1),0,1);
 const radiatorLpm=pumpLpm*(.025+.975*thermostat);
 const fanLimit=clamp(tune.cooling??1,0,1);
 const automatic=tune.fanMode!=='manual';
 const fanTarget=automatic?ramp(s.coolant,89,105)*fanLimit:fanLimit;
 const fan=clamp(approach(s.fan,fanTarget,dt,.7),0,1);
 const airflow=marine?0:clamp((tune.roadSpeed||0)/45,0,1.5);
 // Heat exchanger effectiveness bounds rejection by both air-side conductance
 // and liquid mass flow. Even when rolling, no pump means no pumped rejection.
 const ua=liters*(marine?.025+(.24*fan+.20*spin)*fanLimit:.055+.45*fan+1.55*airflow)*faultScale;
 const flowCapacity=radiatorLpm/60*DENSITY*CP;
 const effectiveness=flowCapacity>1e-8?1-Math.exp(-ua/flowCapacity):0;
 // v3.6 cooling fault also throttles the effective liquid-side heat rejection (pump/fan/path failure).
 const rejectedKW=Math.max(0,s.coolant-ambient)*flowCapacity*effectiveness*faultScale;
 const radiatorOutlet=flowCapacity>1e-8?s.coolant-rejectedKW/flowCapacity:s.coolant;
 // Fuel heat minus shaft work supplies the available waste heat. Approximate
 // cooling-system fraction of fuel thermal input; other heat exits exhaust/air.
 const thermal=Math.max(0,rates.thermalKW||0),waste=Math.max(0,thermal-Math.max(0,output.kw||0));
 const heatKW=power.combustion?Math.min(thermal*.27,waste):0;
 const blockLossKW=liters*(.009+.009*airflow)*(s.blockTemp-ambient);
 const contact=liters*(.12+4.2*clamp(pumpLpm/(liters*40),0,1.2));
 // Bound conductive transfer so a finite step cannot invert temperature solely
 // due to exchange between the two masses.
 const delta=s.blockTemp-s.coolant;
 const transferLimit=dt>0?Math.abs(delta)/(dt*(1/cap.block+1/cap.coolant)):Infinity;
 const blockToCoolantKW=Math.sign(delta)*Math.min(Math.abs(delta)*contact,transferLimit);
 const blockTemp=s.blockTemp+(heatKW*.64-blockToCoolantKW-blockLossKW)*dt/cap.block;
 const coolant=s.coolant+(heatKW*.36+blockToCoolantKW-rejectedKW)*dt/cap.coolant;
 const shutdown=!!s.shutdown||coolant>=150||blockTemp>=205;
 const storedDeltaKJ=cap.block*(blockTemp-s.blockTemp)+cap.coolant*(coolant-s.coolant);
 return {type:marine?"marine":"liquid",blockTemp,coolant,radiatorOutlet,thermostat,fan,pumpLpm,radiatorLpm,heatKW,rejectedKW,blockLossKW,blockToCoolantKW,ambient,afterRun,shutdown,storedDeltaKJ,thermalEnergyKJ:(s.thermalEnergyKJ||0)+storedDeltaKJ,energyResidualKJ:storedDeltaKJ-(heatKW-rejectedKW-blockLossKW)*dt};
}
