// Representative application-matched gearboxes, not OEM transmission specifications.
// Design speed is the theoretical speed in top gear at engine redline, not predicted top speed.
const profile=(label,ratios,designKmh,upLow,upHigh,downLow,downHigh,shiftSeconds,cooldown)=>Object.freeze({
 label,ratios:Object.freeze(ratios),designKmh,upLow,upHigh,downLow,downHigh,shiftSeconds,cooldown
});
const P=Object.freeze({
 city:profile('5-speed city automatic',[3.55,2.05,1.38,1,.78],185,.49,.88,.22,.37,.25,.65),
 moto:profile('6-speed motorcycle sequential',[2.85,1.95,1.52,1.25,1.08,.95],160,.57,.92,.28,.43,.13,.45),
 twin:profile('6-speed twin sequential',[2.73,1.95,1.55,1.30,1.13,1.00],205,.55,.92,.27,.43,.13,.45),
 compact:profile('6-speed compact automatic',[3.8,2.25,1.52,1.14,.86,.68],260,.53,.87,.23,.41,.22,.7),
 touring:profile('8-speed touring automatic',[4.71,3.14,2.11,1.67,1.29,1,.84,.67],280,.48,.87,.22,.39,.18,.65),
 sport:profile('7-speed sport dual-clutch',[3.45,2.25,1.68,1.30,1.05,.87,.72],320,.55,.94,.27,.47,.12,.45),
 performance:profile('8-speed performance automatic',[4.56,2.97,2.08,1.69,1.27,1,.85,.65],340,.52,.92,.24,.44,.14,.5),
 hyper:profile('7-speed hypercar dual-clutch',[3.18,2.13,1.61,1.26,1,.82,.68],440,.56,.94,.28,.48,.11,.45),
 diesel:profile('8-speed diesel automatic',[4.7,3.13,2.10,1.67,1.28,1,.84,.67],225,.48,.83,.26,.42,.23,.7),
 heavy:profile('10-speed heavy-duty automatic',[6.0,4.45,3.32,2.50,1.89,1.44,1.12,.89,.73,.61],150,.52,.86,.30,.45,.28,.65),
 truck:profile('12-speed automated truck gearbox',[14.94,11.73,9.04,7.09,5.54,4.35,3.44,2.70,2.08,1.63,1.27,1],115,.54,.88,.31,.46,.32,.7),
 marine:profile('Fixed marine reduction (bench)',[2.5],35,.6,.9,.25,.4,0,0),
 radial:profile('Fixed aircraft reduction (bench)',[1.6],150,.6,.9,.25,.4,0,0),
 // v3.18.0: stepped hybrid / electric-drive gearboxes replace the old 1-speed electric reduction.
 hybrid6:profile('6-speed hybrid automatic',[3.8,2.25,1.52,1.14,.86,.68],200,.55,.90,.24,.42,.20,.55),
 hybrid8:profile('8-speed hybrid automatic',[4.56,2.97,2.08,1.69,1.27,1,.84,.66],250,.52,.90,.23,.42,.18,.5),
 hybrid10:profile('10-speed hybrid heavy-duty automatic',[6.0,4.45,3.32,2.50,1.89,1.44,1.12,.89,.73,.61],115,.52,.86,.28,.44,.18,.12)
});
const byEngine=Object.freeze({
 single:'moto',two250:'moto',i2:'twin',i3:'city',i4:'compact',i5:'touring',i6:'touring',v6:'touring',v8c:'performance',v8f:'sport',
 diesel4:'diesel',diesel6:'heavy',ethanol4:'compact',lpg4:'city',boxer4:'sport',boxer6:'sport',v10:'sport',v12:'performance',w16:'hyper',rotary:'sport',
 truck13:'truck',marine100:'marine',radial9:'radial',hydrogen4:'compact'
});
// Each series-hybrid preset gets an application-matched stepped gearbox and a design
// top speed at the motor redline; final drive is derived from that target so every
// ratio stays a real wheel-speed calculation.
const hybridGear=Object.freeze({
 hybrid:['hybrid6',200],hybrid_i3:['hybrid6',175],hybrid_i4_25:['hybrid6',215],hybrid_diesel:['hybrid6',195],
 hybrid_v6:['hybrid8',250],hybrid_v8:['hybrid8',295],hybrid_truck:['hybrid10',115]
});
export function transmissionProfile(spec,radius,hybridProfile=null){
 if(hybridProfile){
  const [key,designKmh]=hybridGear[spec.id]||['hybrid6',200],p=P[key],top=p.ratios[p.ratios.length-1];
  const redline=hybridProfile.motorMaxRPM||spec.maxRPM;
  const finalDrive=redline*(2*Math.PI*radius)*.06/(designKmh*top);
  return {...p,designKmh,finalDrive,kind:'clutch',bench:false,hybrid:true};
 }
 const p=P[byEngine[spec.id]]||P.compact;
 const top=p.ratios[p.ratios.length-1];
 // Fixed-ratio marine/aircraft examples represent shaft reduction, not a calibrated road vehicle.
 const bench=spec.id==='marine100'||spec.id==='radial9';
 const finalDrive=bench?1:spec.maxRPM*(2*Math.PI*radius)*.06/(p.designKmh*top);
 const key=byEngine[spec.id]||'compact';
 const kind=bench?'fixed':['moto','twin','sport','hyper','truck'].includes(key)?'clutch':'converter';
 return {...p,finalDrive,bench,kind};
}
