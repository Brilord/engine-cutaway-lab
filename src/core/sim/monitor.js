export const SAMPLE_LIMIT=60;
export function addSample(history,power,rates,throttle,time){
 const sample={time,rpm:Math.max(0,power.rpm||0),hp:Math.max(0,rates.hp||0),boost:Math.max(0,rates.boost||0),fuel:Math.max(0,rates.fuelLph||0),oxygen:Math.max(0,rates.oxygenKgph||0),torque:Math.max(0,rates.torque||0),speed:Math.max(0,rates.speed||0),gear:rates.gear||0,wheelKW:Math.max(0,rates.wheelKW||0),regenKW:rates.regenKW||0,slip:rates.slip||0,pressure:rates.pressure||0,bsfc:rates.bsfc||0,bmep:rates.bmep||0,coolant:rates.coolant??25,blockTemp:rates.blockTemp??25,radiatorOutlet:rates.radiatorOutlet??25,heatKW:rates.heatKW??0,rejectedKW:rates.rejectedKW??0,pumpLpm:rates.pumpLpm??0,fan:rates.fan??0,oilPressure:rates.oilPressure??0,throttle:Math.max(0,Math.min(1,throttle||0))};
 return [...history.slice(-(SAMPLE_LIMIT-1)),sample];
}
export function plotPoints(samples,key,max,width=300,height=42){
 const n=samples.length,limit=Math.max(1,max);
 return samples.map((s,i)=>[(width*(SAMPLE_LIMIT-n+i)/(SAMPLE_LIMIT-1)).toFixed(1),(height-Math.min(1,Math.max(0,s[key]/limit))*height).toFixed(1)].join(',')).join(' ');
}
