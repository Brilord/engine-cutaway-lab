// Representative application-matched gearboxes, not OEM transmission specifications.
// Design speed is the theoretical speed in top gear at engine redline, not predicted top speed.
// v4.0.0: every road preset keeps progressive steps (>= ~1.2 between gears) and a real
// overdrive; per-engine design speeds keep final drives in a realistic 2.6-4.8 range and
// top-gear cruise near 25-60 % of redline.
const profile=(label,ratios,designKmh,upLow,upHigh,downLow,downHigh,shiftSeconds,cooldown)=>Object.freeze({
 label,ratios:Object.freeze(ratios),designKmh,upLow,upHigh,downLow,downHigh,shiftSeconds,cooldown
});
const P=Object.freeze({
 city:profile('5-speed city automatic',[3.55,2.05,1.38,1,.78],235,.49,.88,.22,.37,.25,.65),
 moto:profile('6-speed motorcycle sequential',[2.90,1.95,1.48,1.16,.94,.78],175,.57,.92,.28,.43,.13,.45),
 twin:profile('6-speed twin sequential',[2.80,1.95,1.50,1.18,.95,.78],195,.55,.92,.27,.43,.13,.45),
 compact:profile('6-speed compact automatic',[3.8,2.25,1.52,1.14,.86,.68],295,.53,.87,.23,.41,.22,.7),
 touring:profile('8-speed touring automatic',[4.71,3.14,2.11,1.67,1.29,1,.80,.63],355,.48,.87,.22,.39,.18,.65),
 sport:profile('7-speed sport dual-clutch',[3.45,2.25,1.68,1.30,1.05,.86,.70],390,.55,.94,.27,.47,.12,.45),
 performance:profile('8-speed performance automatic',[4.56,2.97,2.08,1.69,1.32,1,.78,.62],365,.52,.92,.24,.44,.14,.5),
 hyper:profile('7-speed hypercar dual-clutch',[3.18,2.13,1.61,1.26,1,.82,.68],440,.56,.94,.28,.48,.11,.45),
 diesel:profile('8-speed diesel automatic',[4.7,3.13,2.10,1.67,1.28,1,.80,.63],260,.48,.83,.26,.42,.23,.7),
 heavy:profile('10-speed heavy-duty automatic',[6.0,4.45,3.32,2.50,1.89,1.44,1.12,.89,.73,.61],175,.52,.86,.30,.45,.28,.65),
 truck:profile('12-speed automated truck gearbox',[14.94,11.45,8.77,6.72,5.15,3.94,3.02,2.31,1.77,1.36,1.04,.80],150,.54,.88,.31,.46,.32,.7),
 marine:profile('Fixed marine reduction (bench)',[2.5],35,.6,.9,.25,.4,0,0),
 radial:profile('Fixed aircraft reduction (bench)',[1.6],150,.6,.9,.25,.4,0,0),
 // v3.18.0: stepped hybrid / electric-drive gearboxes replace the old 1-speed electric reduction.
 hybrid6:profile('6-speed hybrid automatic',[3.8,2.25,1.52,1.14,.86,.68],200,.55,.90,.24,.42,.20,.55),
 hybrid8:profile('8-speed hybrid automatic',[4.56,2.97,2.08,1.69,1.32,1,.80,.64],250,.52,.90,.23,.42,.18,.5),
 hybrid10:profile('10-speed hybrid heavy-duty automatic',[6.0,4.45,3.32,2.50,1.89,1.44,1.12,.89,.73,.61],200,.52,.86,.28,.44,.18,.12),
 // v4.1.0 motorsport gearboxes: close-ratio Formula 1 boxes (7-speed V10 era, 8-speed V6 turbo hybrid)
 // and sequential 6-speed motorcycle boxes. Internal ratios, the final drive is derived from the design speed.
 f1v10:profile('7-speed F1 close-ratio sequential',[4.05,3.05,2.47,2.10,1.84,1.64,1.47],375,.60,.97,.30,.47,.035,.25),
 f1h:profile('8-speed F1 hybrid sequential',[3.15,2.40,1.92,1.60,1.38,1.22,1.07,.93],430,.62,.97,.31,.48,.04,.25),
 superbike:profile('6-speed superbike sequential',[2.60,2.05,1.68,1.42,1.24,1.12],300,.58,.95,.30,.46,.09,.40),
 vtwin:profile('6-speed V-twin sport sequential',[2.466,1.763,1.35,1.13,1.0,.909],270,.58,.95,.30,.46,.10,.42),
 cp3:profile('6-speed CP3 triple sequential',[2.667,1.947,1.529,1.273,1.13,1.0],235,.57,.94,.29,.45,.10,.42),
 // v4.2.0 dedicated flat-six sports coupe: 6-speed manual transaxle
 flat6:profile('6-speed flat-six manual',[3.91,2.32,1.61,1.24,1.0,.82],330,.55,.93,.28,.46,.11,.5),
 // v4.3.0 3.0 L turbodiesel: 8-speed automatic
 diesel_i6_30:profile('8-speed diesel automatic',[4.70,3.13,2.10,1.67,1.28,1.0,.80,.63],240,.48,.83,.26,.42,.23,.7),
 // v4.4.0 twin-turbo V12: 7-speed dual-clutch with a long-legged top gear; narrow-angle VR6: 6-speed manual transaxle
 v12tt:profile('7-speed DCT twin-turbo V12',[3.30,2.12,1.55,1.19,.95,.78,.65],440,.55,.94,.27,.47,.09,.45),
 vr6:profile('6-speed VR6 manual',[3.36,2.09,1.47,1.10,.87,.72],290,.55,.93,.28,.46,.12,.5)
});
const byEngine=Object.freeze({
 single:'moto',two250:'moto',i2:'twin',i3:'city',i4:'compact',i5:'touring',i6:'touring',v6:'touring',v8c:'performance',v8f:'sport',
 diesel4:'diesel',diesel6:'heavy',ethanol4:'compact',lpg4:'city',boxer4:'sport',boxer6:'sport',v10:'sport',v12:'performance',w16:'hyper',rotary:'sport',
 truck13:'truck',marine100:'marine',radial9:'radial',hydrogen4:'compact',
 f1_v10:'f1v10',bike_i4:'superbike',bike_vtwin:'vtwin',bike_i3:'cp3',flat6:'flat6',diesel_i6_30:'diesel_i6_30',
 v12_tt:'v12tt',v8_sc:'performance',i5_turbo:'sport',vr6_32:'vr6'
});
// Top-gear speed at redline per engine class (km/h). Higher-revving engines get a longer
// top gear so the derived final drive stays realistic and highway rpm stays relaxed.
const designByEngine=Object.freeze({
 single:175,two250:180,i2:195,i3:235,lpg4:235,i4:295,ethanol4:295,hydrogen4:295,i5:355,i6:355,v6:355,
 v8c:365,v12:450,v8f:390,boxer6:390,v10:390,rotary:395,boxer4:370,w16:440,diesel4:260,diesel6:175,truck13:150,
 f1_v10:375,bike_i4:300,bike_vtwin:270,bike_i3:235,flat6:330,diesel_i6_30:240,
 v12_tt:440,v8_sc:370,i5_turbo:330,vr6_32:290
});
// Each series-hybrid preset gets an application-matched stepped gearbox and a design
// top speed at the motor redline; final drive is derived from that target so every
// ratio stays a real wheel-speed calculation.
const hybridGear=Object.freeze({
 hybrid:['hybrid6',200],hybrid_i3:['hybrid6',175],hybrid_i4_25:['hybrid6',215],hybrid_diesel:['hybrid6',195],
 hybrid_v6:['hybrid8',250],hybrid_v8:['hybrid8',295],hybrid_truck:['hybrid10',200],f1_v6t:['f1h',430]
});
export function transmissionProfile(spec,radius,hybridProfile=null){
 if(hybridProfile){
  const [key,designKmh]=hybridGear[spec.id]||['hybrid6',200],p=P[key],top=p.ratios[p.ratios.length-1];
  const redline=hybridProfile.motorMaxRPM||spec.maxRPM;
  const finalDrive=redline*(2*Math.PI*radius)*.06/(designKmh*top);
  return {...p,designKmh,finalDrive,kind:'clutch',bench:false,hybrid:true};
 }
 const key=byEngine[spec.id]||'compact',p=P[key];
 const designKmh=designByEngine[spec.id]??p.designKmh;
 const top=p.ratios[p.ratios.length-1];
 // Fixed-ratio marine/aircraft examples represent shaft reduction, not a calibrated road vehicle.
 const bench=spec.id==='marine100'||spec.id==='radial9';
 const finalDrive=bench?1:spec.maxRPM*(2*Math.PI*radius)*.06/(designKmh*top);
 const kind=bench?'fixed':['moto','twin','sport','hyper','truck','f1v10','superbike','vtwin','cp3','flat6','v12tt','vr6'].includes(key)?'clutch':'converter';
 return {...p,designKmh,finalDrive,bench,kind};
}
