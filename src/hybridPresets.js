// Generic educational series-hybrid powertrains, not manufacturer specifications.
// Motor / generator limits in kW, torque in Nm, energy in kWh, mass in kg.
const preset=(id,name,order,dimensions,profile,bankAngle)=>Object.freeze({
 engine:Object.freeze({id,name,order,hybrid:true,layout:'Series hybrid · '+(bankAngle?'V':'I')+order.length+' + electric drive',description:profile.description,...(bankAngle?{bankAngle}:{})}),
 dimensions:Object.freeze(dimensions),
 profile:Object.freeze(profile)
});
export const HYBRID_PRESETS=Object.freeze([
 preset('hybrid','Hybrid inline four',[1,3,4,2],['Gasoline',80.5,97.6,13,6500],{label:'Standard HEV',description:'A gasoline inline four powers a generator; the battery and independent motor drive the wheels.',batteryKWh:1.5,motorKW:48,motorNm:210,generatorKW:42,dischargeKW:50,chargeKW:35,starterKW:2.2,motorRatio:8.5,motorMaxRPM:10500,mass:1390,radius:.32,cdA:.67,autoLoad:.62,chargeTargetKW:18}),
 preset('hybrid_i3','Compact hybrid inline three',[1,2,3],['Gasoline',73,95.5,12.5,6000],{label:'City HEV',description:'Small gasoline generator engine and compact electric drive for city use.',batteryKWh:1.0,motorKW:35,motorNm:145,generatorKW:30,dischargeKW:40,chargeKW:22,starterKW:1.5,motorRatio:9.1,motorMaxRPM:11000,mass:1130,radius:.30,cdA:.57,autoLoad:.55,chargeTargetKW:12}),
 preset('hybrid_i4_25','Long-range hybrid inline four',[1,3,4,2],['Gasoline',87.5,104,13.5,6200],{label:'Long-range series HEV',description:'Larger gasoline generator and battery for extended electric driving.',batteryKWh:5.0,motorKW:90,motorNm:260,generatorKW:70,dischargeKW:85,chargeKW:45,starterKW:2.5,motorRatio:8.4,motorMaxRPM:12000,mass:1650,radius:.33,cdA:.71,autoLoad:.65,chargeTargetKW:26}),
 preset('hybrid_v6','V6 range extender',[1,4,2,5,3,6],['Gasoline',86,86,11.5,6800],{label:'Large-battery range extender',description:'Six-cylinder generator engine and a larger battery driving an independent high-output motor.',batteryKWh:18,motorKW:150,motorNm:350,generatorKW:100,dischargeKW:160,chargeKW:65,starterKW:3.2,motorRatio:8.8,motorMaxRPM:14500,mass:2050,radius:.35,cdA:.82,autoLoad:.80,chargeTargetKW:35},30),
 preset('hybrid_diesel','Diesel hybrid inline four',[1,3,4,2],['Diesel',84,90,16.5,4500],{label:'Diesel series HEV',description:'Compression-ignition generator engine with a high-torque electric motor.',batteryKWh:3.5,motorKW:75,motorNm:280,generatorKW:55,dischargeKW:75,chargeKW:38,starterKW:3,motorRatio:8.6,motorMaxRPM:11000,mass:1720,radius:.33,cdA:.76,autoLoad:.60,chargeTargetKW:24}),
 preset('hybrid_v8','V8 performance range extender',[1,8,4,3,6,5,7,2],['Gasoline',86,86,10.5,7500],{label:'Performance series hybrid',description:'V8 generator and high-power electric traction motor; engine and wheels are mechanically separate.',batteryKWh:25,motorKW:220,motorNm:470,generatorKW:145,dischargeKW:245,chargeKW:100,starterKW:4,motorRatio:8.0,motorMaxRPM:16500,mass:2180,radius:.35,cdA:.80,autoLoad:.70,chargeTargetKW:52},45),
 preset('hybrid_truck','Truck diesel hybrid I6',[1,5,3,6,2,4],['Diesel',107,124,17,3000],{label:'Heavy-duty series hybrid',description:'Six-cylinder diesel generator, high-torque motor and large battery for a heavy commercial vehicle demonstration.',batteryKWh:40,motorKW:180,motorNm:950,generatorKW:125,dischargeKW:200,chargeKW:85,starterKW:5,motorRatio:12,motorMaxRPM:8500,mass:8500,radius:.48,cdA:4.2,autoLoad:.50,chargeTargetKW:45})
]);
export const DEFAULT_HYBRID=HYBRID_PRESETS[0].profile;
const profiles=Object.fromEntries(HYBRID_PRESETS.map(p=>[p.engine.id,p.profile]));
export const hybridProfile=id=>profiles[id]||DEFAULT_HYBRID;
