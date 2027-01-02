// Generic educational series-hybrid powertrains, not manufacturer specifications.
// Motor / generator limits in kW, torque in Nm, energy in kWh, mass in kg.
const preset=(id,name,order,dimensions,profile,bankAngle)=>Object.freeze({
 engine:Object.freeze({id,name,order,hybrid:true,layout:(profile.parallel?'Parallel hybrid · V':'Series hybrid · '+(bankAngle?'V':'I'))+order.length+(profile.parallel?' + MGU-K':' + electric drive'),description:profile.description,...(bankAngle?{bankAngle}:{})}),
 dimensions:Object.freeze(dimensions),
 profile:Object.freeze(profile)
});
export const HYBRID_PRESETS=Object.freeze([
 preset('hybrid','Hybrid inline four',[1,3,4,2],['Gasoline',80.5,97.6,13,6500],{label:'Standard HEV',description:'A gasoline inline four powers a generator; the battery and independent motor drive the wheels.',batteryKWh:1.5,motorKW:88,motorNm:260,generatorKW:56,dischargeKW:74,chargeKW:42,starterKW:2.2,motorRatio:8.5,motorMaxRPM:12500,mass:1390,radius:.32,cdA:.67,autoLoad:.62,chargeTargetKW:24}),
 preset('hybrid_i3','Compact hybrid inline three',[1,2,3],['Gasoline',73,95.5,12.5,6000],{label:'City HEV',description:'Small gasoline generator engine and compact electric drive for city use.',batteryKWh:1.0,motorKW:68,motorNm:205,generatorKW:36,dischargeKW:56,chargeKW:30,starterKW:1.5,motorRatio:9.1,motorMaxRPM:13000,mass:1130,radius:.30,cdA:.57,autoLoad:.55,chargeTargetKW:17}),
 preset('hybrid_i4_25','Long-range hybrid inline four',[1,3,4,2],['Gasoline',87.5,104,13.5,6200],{label:'Long-range series HEV',description:'Larger gasoline generator and battery for extended electric driving.',batteryKWh:5.0,motorKW:132,motorNm:330,generatorKW:86,dischargeKW:112,chargeKW:58,starterKW:2.5,motorRatio:8.4,motorMaxRPM:13500,mass:1650,radius:.33,cdA:.71,autoLoad:.65,chargeTargetKW:32}),
 preset('hybrid_v6','V6 range extender',[1,4,2,5,3,6],['Gasoline',86,86,11.5,6800],{label:'Large-battery range extender',description:'Six-cylinder generator engine and a larger battery driving an independent high-output motor.',batteryKWh:18,motorKW:220,motorNm:430,generatorKW:125,dischargeKW:200,chargeKW:82,starterKW:3.2,motorRatio:8.8,motorMaxRPM:15500,mass:2050,radius:.35,cdA:.82,autoLoad:.80,chargeTargetKW:45},30),
 preset('hybrid_diesel','Diesel hybrid inline four',[1,3,4,2],['Diesel',84,90,16.5,4500],{label:'Diesel series HEV',description:'Compression-ignition generator engine with a high-torque electric motor.',batteryKWh:3.5,motorKW:118,motorNm:340,generatorKW:76,dischargeKW:102,chargeKW:50,starterKW:3,motorRatio:8.6,motorMaxRPM:12000,mass:1720,radius:.33,cdA:.76,autoLoad:.60,chargeTargetKW:30}),
 preset('hybrid_v8','V8 performance range extender',[1,8,4,3,6,5,7,2],['Gasoline',86,86,10.5,7500],{label:'Performance series hybrid',description:'V8 generator and high-power electric traction motor; engine and wheels are mechanically separate.',batteryKWh:25,motorKW:320,motorNm:560,generatorKW:178,dischargeKW:275,chargeKW:120,starterKW:4,motorRatio:8.0,motorMaxRPM:17000,mass:2180,radius:.35,cdA:.80,autoLoad:.70,chargeTargetKW:60},45),
 preset('hybrid_truck','Truck diesel hybrid I6',[1,5,3,6,2,4],['Diesel',107,124,17,3000],{label:'Heavy-duty series hybrid',description:'Six-cylinder diesel generator, high-torque motor and large battery for a heavy commercial vehicle demonstration.',batteryKWh:40,motorKW:320,motorNm:1250,generatorKW:155,dischargeKW:310,chargeKW:110,starterKW:5,motorRatio:12,motorMaxRPM:9000,mass:8500,radius:.48,cdA:4.2,autoLoad:.50,chargeTargetKW:58}),
 // v4.2.0: modern-era Formula 1 1.6 L V6 turbo hybrid is a TRUE PARALLEL hybrid — the 120 kW
 // MGU-K sits directly on the driveline and sums its torque with the turbo V6 through the 8-speed
 // gearbox (no series generator bus). ERS battery SoC, Recharge/Balanced/Overtake deployment,
 // braking/lift-off harvesting and a DRS drag-reduction flap complete the power unit.
 preset('f1_v6t','F1 V6 Turbo Hybrid',[1,4,2,5,3,6],['Gasoline',80,53,10.5,15000],{label:'F1 V6 turbo parallel hybrid',description:'1.6 L turbo V6 Formula 1 power unit with a parallel 120 kW MGU-K on the driveline, ERS battery deployment modes and DRS.',parallel:true,iceKW:405,mgukKW:120,regenKW:120,drsDragReduction:.22,motorKW:120,motorNm:420,generatorKW:0,dischargeKW:120,chargeKW:120,batteryKWh:6,ersSocStart:90,ersSocMin:4,ersSocCeiling:95,starterKW:4,motorRatio:4.67,motorMaxRPM:15000,mass:798,radius:.33,cdA:1.17,autoLoad:.55,chargeTargetKW:0,layout:'RWD',mu:1.55,frontWeight:.46},45)
]);
export const DEFAULT_HYBRID=HYBRID_PRESETS[0].profile;
const profiles=Object.fromEntries(HYBRID_PRESETS.map(p=>[p.engine.id,p.profile]));
export const hybridProfile=id=>profiles[id]||DEFAULT_HYBRID;
