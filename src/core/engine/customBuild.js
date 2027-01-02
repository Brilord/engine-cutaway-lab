// v4.3.0 Custom Engine Builder (pure): configure cylinder layout, displacement, aspiration,
// redline, compression, gears/final drive and fuel, then turn the build into a live engine
// object for the solver + 3D cutaway and estimate its performance against stock presets.
import {clamp,AIR_DENSITY,GRAVITY,rpmToOmega} from '../math/physicsMath.js';
import {dynoSweep,defaultTune,initialBench} from '../sim/bench.js';
import {getSpec} from '../sim/consumption.js';
import {vehicleSpec} from '../drivetrain/vehicle.js';
import {baselineInduction} from '../data/engineOperatingProfiles.js';

export const CUSTOM_LAYOUTS=Object.freeze({
 i4:{id:'i4',cyl:4,order:[1,3,4,2],labelKey:'builder.layout.i4'},
 i6:{id:'i6',cyl:6,order:[1,5,3,6,2,4],labelKey:'builder.layout.i6'},
 v6:{id:'v6',cyl:6,order:[1,4,2,5,3,6],bankAngle:30,labelKey:'builder.layout.v6'},
 v8:{id:'v8',cyl:8,order:[1,8,4,3,6,5,7,2],bankAngle:45,labelKey:'builder.layout.v8'},
 flat6:{id:'flat6',cyl:6,order:[1,6,2,4,3,5],bankAngle:90,boxer:true,labelKey:'builder.layout.flat6'},
 v12:{id:'v12',cyl:12,order:[1,12,5,8,3,10,7,2,11,4,9,6],bankAngle:30,labelKey:'builder.layout.v12'},
});
export const CUSTOM_FUELS=Object.freeze({gasoline:{fuel:'Gasoline',labelKey:'builder.fuel.gasoline'},diesel:{fuel:'Diesel',labelKey:'builder.fuel.diesel'},hybrid:{fuel:'Gasoline',hybrid:true,labelKey:'builder.fuel.hybrid'}});
export const CUSTOM_ASPIRATIONS=Object.freeze({na:{type:'none',labelKey:'builder.asp.na'},turbo:{type:'single',labelKey:'builder.asp.turbo'},twin:{type:'twin',labelKey:'builder.asp.twin'}});
export const CUSTOM_LIMITS=Object.freeze({displacementL:[0.6,8.0],redline:[3000,9500],compression:[6,20],boostBar:[0.2,2.2],gears:[4,10],finalDrive:[2.2,6.0]});
export const CUSTOM_STORAGE_KEY='engine-lab-custom-builds';

const bound=(v,a,b,f)=>Number.isFinite(+v)?clamp(+v,a,b):f;
let seq=0;
export function newBuildId(){seq=(seq+1)%100000;return 'b'+Date.now().toString(36)+seq.toString(36);}

// Normalise any saved/user build into a safe, complete record.
export function normalizeCustomBuild(input={}){
 const raw=input&&typeof input==='object'?input:{};
 const layout=CUSTOM_LAYOUTS[raw.layout]?raw.layout:'i4';
 const fuel=CUSTOM_FUELS[raw.fuel]?raw.fuel:'gasoline';
 const aspiration=CUSTOM_ASPIRATIONS[raw.aspiration]?raw.aspiration:fuel==='diesel'?'turbo':'na';
 const diesel=fuel==='diesel';
 return {
  id:typeof raw.id==='string'&&raw.id?raw.id:newBuildId(),
  name:String(raw.name||'Custom engine').slice(0,42)||'Custom engine',
  layout,fuel,aspiration,
  displacementL:+bound(raw.displacementL,CUSTOM_LIMITS.displacementL[0],CUSTOM_LIMITS.displacementL[1],layout==='v12'?6.5:2).toFixed(1),
  redline:Math.round(bound(raw.redline,CUSTOM_LIMITS.redline[0],CUSTOM_LIMITS.redline[1],diesel?4800:layout==='v12'?8200:7000)/100)*100,
  compression:+bound(raw.compression,CUSTOM_LIMITS.compression[0],CUSTOM_LIMITS.compression[1],diesel?16.5:layout==='v12'?12.5:10.5).toFixed(1),
  boostBar:+bound(raw.boostBar,CUSTOM_LIMITS.boostBar[0],CUSTOM_LIMITS.boostBar[1],aspiration==='twin'?1.4:1.0).toFixed(2),
  gears:Math.round(bound(raw.gears,CUSTOM_LIMITS.gears[0],CUSTOM_LIMITS.gears[1],6)),
  finalDrive:+bound(raw.finalDrive,CUSTOM_LIMITS.finalDrive[0],CUSTOM_LIMITS.finalDrive[1],3.6).toFixed(2),
 };
}
export function defaultCustomBuild(over={}){return normalizeCustomBuild({name:'My I4 turbo',layout:'i4',fuel:'gasoline',aspiration:'turbo',displacementL:2.0,redline:7000,compression:10.5,boostBar:1.0,gears:6,finalDrive:3.6,...over});}

// Bore/stroke from displacement + cylinder count (representative square-ish proportions).
export function boreStroke(build){
 const b=normalizeCustomBuild(build),lay=CUSTOM_LAYOUTS[b.layout],n=lay.cyl,mm3=b.displacementL*1e6;
 const ratio=b.fuel==='diesel'?1.12:lay.id==='v12'?0.82:lay.id==='v8'?0.9:1.0;
 const bore=Math.cbrt(4*mm3/(Math.PI*n*ratio));
 return {bore:+bore.toFixed(1),stroke:+(bore*ratio).toFixed(1),cc:Math.round(Math.PI/4*bore*bore*(bore*ratio)*n/1000)};
}
// Progressive gear ratios for N gears between a 3.45:1 first and a 0.68:1 overdrive.
export function gearSet(n,finalDrive){
 const count=Math.round(clamp(n,4,10)),first=3.45,top=.68,q=Math.pow(first/top,1/Math.max(1,count-1));
 const ratios=Array.from({length:count},(_,i)=>+(first/Math.pow(q,i)).toFixed(3));
 return {ratios,finalDrive:+clamp(finalDrive,2.2,6.0).toFixed(2)};
}
// Representative hybrid-assist series profile scaled from the engine size.
export function hybridProfileFor(build,specLike){
 const b=normalizeCustomBuild(build),kwScale=clamp(specLike?.liters||b.displacementL,1,6);
 return {label:'Custom hybrid assist',description:'Custom engine with a series electric assist motor and compact battery.',batteryKWh:+(1.4+kwScale*.35).toFixed(1),motorKW:Math.round(62+kwScale*14),motorNm:Math.round(190+kwScale*30),generatorKW:Math.round(34+kwScale*9),dischargeKW:Math.round(54+kwScale*12),chargeKW:Math.round(28+kwScale*7),starterKW:2,motorRatio:8.5,motorMaxRPM:12500,mass:1310,radius:.32,cdA:.67,autoLoad:.6,chargeTargetKW:Math.round(18+kwScale*4),layout:'FWD'};
}
// Build a live engine object the solver/scene can use directly.
export function engineFromBuild(input){
 const b=normalizeCustomBuild(input),lay=CUSTOM_LAYOUTS[b.layout],bs=boreStroke(b),fuelDef=CUSTOM_FUELS[b.fuel],asp=CUSTOM_ASPIRATIONS[b.aspiration];
 const id='custom_'+b.id;
 const engine={id,name:b.name,layout:lay.boxer?'Flat-6 · Custom':lay.bankAngle?'V'+lay.cyl+' · Custom':'Inline '+lay.cyl+' · Custom',order:[...lay.order],...(lay.bankAngle?{bankAngle:lay.bankAngle}:{}),...(lay.boxer?{boxer:true}:{}),
  description:'Custom-built '+b.displacementL.toFixed(1)+' L '+lay.id.toUpperCase()+' '+CUSTOM_ASPIRATIONS[b.aspiration].labelKey.split('.').pop()+' · '+fuelDef.fuel+(fuelDef.hybrid?' hybrid assist':''),
  custom:true,customBuild:b,diesel:b.fuel==='diesel',
  operatingId:b.fuel==='diesel'?'diesel6':lay.cyl>=8?'v8c':lay.cyl>=6?'i6':'i4',
  customSpec:{id,bore:bs.bore,stroke:bs.stroke,compression:b.compression,maxRPM:b.redline,fuel:fuelDef.fuel},
  boostConfig:{type:asp.type,boost:b.boostBar}};
 engine.customTransmission=gearSet(b.gears,b.finalDrive);
 if(fuelDef.hybrid){engine.hybrid=true;engine.hybridProfileData=hybridProfileFor(b,{liters:b.displacementL});}
 return engine;
}
// Representative mass for a custom engine (used for weight-to-power and estimates).
export function estimateMass(engineOrBuild){
 const engine=engineOrBuild?.customBuild?engineOrBuild:engineFromBuild(engineOrBuild),b=engine.customBuild,lay=CUSTOM_LAYOUTS[b.layout];
 const base=980+b.displacementL*165+lay.cyl*22+(b.fuel==='hybrid'?150:0)+(b.fuel==='diesel'?110:0)+(lay.bankAngle&&lay.id!=='flat6'?80:0);
 return Math.round(clamp(base,940,2700));
}
// Lightweight acceleration / top-speed estimates from the live dyno curve.
export function estimatePerformance(engine){
 const spec=getSpec(engine),ind=baselineInduction(engine),points=dynoSweep(engine,ind.type,ind.boost,defaultTune(),initialBench(90));
 const peak=points.reduce((a,p)=>p.kw>a.kw?p:a,points[0]),peakTq=points.reduce((a,p)=>p.torque>a.torque?p:a,points[0]);
 const mass=estimateMass(engine),v=vehicleSpec(spec,!!engine.hybrid),layout=(spec?.vehicleProfile?.layout||v.layout||'FWD');
 const share=layout==='AWD'?0.95:layout==='RWD'?0.62:0.55;
 const P=Math.max(1,peak.kw*1000*.86),Fmax=.95*mass*GRAVITY*share,cdA=v.cdA,crr=.012,radius=v.radius;
 let speed=0,t=0;const dt=.02;
 while(speed<100/3.6&&t<25){const drag=.5*AIR_DENSITY*cdA*speed*speed+crr*mass*GRAVITY;const force=Math.min(Fmax,P/Math.max(speed,2.2));
  const a=(force-drag)/mass;speed=Math.max(0,speed+a*dt);t+=dt;}
 const zeroTo100=speed>=100/3.6?t:null;
 // Top speed: drag power = available wheel power (bisection).
 let lo=1,hi=160;for(let i=0;i<40;i++){const mid=(lo+hi)/2,need=(.5*AIR_DENSITY*cdA*mid*mid+crr*mass*GRAVITY)*mid;if(need<P)lo=mid;else hi=mid;}
 const topKmh=Math.min(420,lo*3.6);
 const kgPerKW=mass/Math.max(.1,peak.kw),hpPerTon=peak.hp/Math.max(.1,mass/1000);
 return {points,peakKW:peak.kw,peakHP:peak.hp,peakTorque:peakTq.torque,peakTorqueRPM:peakTq.rpm,mass,kgPerKW,hpPerTon,zeroTo100,topKmh,layout,cc:spec.cc,liters:spec.liters};
}
// Side-by-side compare data for a custom build against a stock engine/powertrain entry.
export function customCompare(customEngine,stockEngine){
 const mine=estimatePerformance(customEngine);
 const stock=stockEngine?estimatePerformance(stockEngine):null;
 return {custom:mine,stock};
}
