import {HYBRID_PRESETS} from '../drivetrain/hybridPresets.js';
export const TAU = Math.PI * 2;
export const CYCLE = TAU * 2;
export const R = 0.39;
export const L = 1.18;
export const mod = (n,m) => ((n % m) + m) % m;
export const ENGINES = [
 {id:'single', name:'Single cylinder', layout:'Single', order:[1], description:'A single combustion pulse every two crank revolutions.'},
 {id:'i2', name:'Inline twin', layout:'Inline · 360°', order:[1,2], description:'A 360° parallel twin with alternating power strokes.'},
 {id:'i3', name:'Inline three', layout:'Inline', order:[1,2,3], description:'Even 240° firing intervals with a 120° crank.'},
 {id:'i4', name:'Inline four', layout:'Inline', order:[1,3,4,2], description:'Classic inline four with paired pistons and even firing.'},
 {id:'i5', name:'Inline five', layout:'Inline', order:[1,2,4,5,3], description:'Five cylinders, with a distinctive 144° firing interval.'},
 {id:'i6', name:'Inline six', layout:'Inline', order:[1,5,3,6,2,4], description:'A smooth six-cylinder arrangement with even 120° firing.'},
 {id:'v6', name:'V6', layout:'V · 60°', bankAngle:30, order:[1,4,2,5,3,6], description:'Illustrative even-fire V6 with offset crank throws.'},
 {id:'v8c', name:'V8 crossplane', layout:'V · 90°', bankAngle:45, order:[1,8,4,3,6,5,7,2], description:'Crossplane crank with uneven exhaust pulses within each bank.'},
 ...HYBRID_PRESETS.map(p=>p.engine),
 {id:'diesel4', name:'Inline four diesel', layout:'Inline · Compression ignition', order:[1,3,4,2], description:'Lean diesel combustion with direct injection and higher compression.'},
 {id:'diesel6', name:'Inline six diesel', layout:'Inline · Heavy duty', order:[1,5,3,6,2,4], description:'Large displacement low-speed six-cylinder diesel.'},
 {id:'ethanol4', name:'Inline four ethanol', layout:'Inline · E100', order:[1,3,4,2], description:'Spark-ignition ethanol demonstration with lower fuel energy density.'},
 {id:'lpg4', name:'Inline four LPG', layout:'Inline · Propane', order:[1,3,4,2], description:'Spark-ignition propane surrogate with liquid-equivalent fuel volume.'},
 {id:'boxer4',name:'Boxer four',layout:'Opposed · 180°',bankAngle:90,order:[1,3,2,4],description:'Opposed cylinders with separate crank throws.'},
 {id:'boxer6',name:'Boxer six',layout:'Opposed · 180°',bankAngle:90,order:[1,6,2,4,3,5],description:'Horizontally opposed six-cylinder demonstration.'},
 // v4.2.0 dedicated Boxer Flat-6: its own horizontally-opposed 3D cutaway stage (boxerScene.js).
 {id:'flat6',name:'Boxer Flat-6 4.0',layout:'Opposed · 180° Flat-6',bankAngle:90,boxer:true,order:[1,6,2,4,3,5],description:'4.0 L naturally aspirated horizontally-opposed flat-six: paired pistons punch outward and inward in opposition on flat crank throws, with a 9,000 rpm redline and the unmistakable boxer burble.'},
 // v4.3.0 dedicated 3.0 L inline-six turbo diesel: compression ignition, glow plugs, strong low-end torque.
 {id:'diesel_i6_30',name:'3.0L Inline-6 Turbo Diesel',layout:'Inline · Compression ignition',diesel:true,order:[1,5,3,6,2,4],description:'3.0 L inline-six turbodiesel with 16.8:1 compression ignition, glow-plug cold start, a 4,800 rpm redline and a deep low-end torque curve.'},
 {id:'v10',name:'V10',layout:'V · 72°',bankAngle:36,order:[1,6,3,8,5,10,2,7,4,9],description:'Representative even-fire ten-cylinder layout.'},
 {id:'v12',name:'V12',layout:'V · 60°',bankAngle:30,order:[1,12,5,8,3,10,7,2,11,4,9,6],description:'Even 60° firing with alternating banks; each bank fires every 120°, giving the 6th/12th-order V12 harmonics.'},
 {id:'w16',name:'W16',layout:'W · four banks',bankAngle:36,w:true,order:[1,9,5,13,3,11,7,15,2,10,6,14,4,12,8,16],description:'Four-bank W architecture; simplified shared crank.'},
 {id:'rotary',name:'Twin-rotor Wankel',layout:'Rotary · eccentric shaft',rotary:true,order:[1,2],description:'Two triangular rotors orbit and rotate in epitrochoid housings; no pistons.'},
 {id:'two250',name:'Two-stroke single',layout:'Two-stroke · ported',twoStroke:true,order:[1],description:'Port-timed single cylinder, one power event per revolution.'},
 {id:'truck13',name:'Truck diesel I6',layout:'Heavy duty diesel',order:[1,5,3,6,2,4],description:'Representative 13-liter commercial diesel.'},
 {id:'marine100',name:'Marine diesel I6',layout:'Large marine diesel',order:[1,5,3,6,2,4],description:'Illustrative large four-stroke marine engine.'},
 {id:'radial9',name:'Radial nine',layout:'Radial · air cooled',radial:true,order:[1,3,5,7,9,2,4,6,8],description:'Aircraft-style radial, simplified master/articulated linkage.'},
 {id:'hydrogen4',name:'Hydrogen I4',layout:'Hydrogen · spark ignition',order:[1,3,4,2],description:'Lean hydrogen combustion; fuel tracked by mass.'},
 {id:'v8f', name:'V8 flat-plane', layout:'V · 90°', bankAngle:45, order:[1,8,3,6,5,4,7,2], description:'Flat-plane crank with alternating bank pulses.'},
 // v4.4.0 new engine types: flagship twin-turbo V12, supercharged cross-plane V8, odd-fire inline-5 turbo and a narrow-angle VR6.
 {id:'v12_tt',name:'Twin-Turbo V12 6.0',layout:'V · 60° twin-turbo',bankAngle:30,order:[1,12,5,8,3,10,7,2,11,4,9,6],searchWords:'twin turbo biturbo grand tourer flagship',description:'6.0 L 60° V12 with twin turbochargers: deep, muscular low-mid torque, massive smooth power, 12-cylinder firing harmonics and a broad, relaxed redline.'},
 {id:'v8_sc',name:'Supercharged V8 6.2',layout:'V · 90° supercharged',bankAngle:45,order:[1,8,4,3,6,5,7,2],searchWords:'supercharger roots blower muscle',description:'6.2 L cross-plane V8 with a roots supercharger: instant low-end torque, a broad muscular plateau and a subtle, low-pitched supercharger whine.'},
 {id:'i5_turbo',name:'Inline-5 Turbo 2.5',layout:'Inline · turbo',order:[1,2,4,5,3],searchWords:'turbo five cylinder odd fire',description:'2.5 L inline-five turbo: five cylinders with an uneven 144° firing interval give a distinctive odd-fire warble and growl, with a strong mid-range turbo pull.'},
 {id:'vr6_32',name:'VR6 3.2 narrow-angle',layout:'VR · 15° narrow-angle',bankAngle:7.5,order:[1,5,3,6,2,4],searchWords:'vr6 narrow angle compact',description:'3.2 L narrow-angle VR6: six cylinders staggered inside a 15° V, a compact block and a tight, smooth six-cylinder growl.'},
 // v4.1.0 motorsport powertrains: 2000s Formula 1 V10, liter-class motorcycles (the 1.6 L V6 turbo hybrid F1 engine lives in HYBRID_PRESETS).
 {id:'f1_v10', name:'F1 V10 NA (2000s)', layout:'V · 90° race', bankAngle:45, order:[1,6,3,8,5,10,2,7,4,9], description:'3.0 L naturally aspirated Formula 1 V10 from the 2000s: 19,000 rpm redline, 72° firing intervals and a screaming high-order exhaust.'},
 {id:'bike_i4', name:'Superbike inline-4', layout:'Inline · transverse', order:[1,2,4,3], description:'Liter-class 4-cylinder superbike engine with a 180° crank, 14,500 rpm redline and a screaming inline-four note.'},
 {id:'bike_vtwin', name:'Sport V-twin', layout:'L-twin · 90°', bankAngle:45, order:[1,2], description:'1,198 cc 90° V-twin sportbike engine with a punchy twin thump and 10,500 rpm redline.'},
 {id:'bike_i3', name:'Inline-3 CP3', layout:'Inline · 240° triple', order:[1,2,3], description:'890 cc CP3-style inline triple with 240° firing and a distinctive three-cylinder howl.'},
];
export const STROKES = [
 {name:'Power', color:'#ff8b35', desc:'Combustion pushes the piston down.'},
 {name:'Exhaust', color:'#b7a4e9', desc:'Exhaust valve opens; the piston rises.'},
 {name:'Intake', color:'#54bfff', desc:'Intake valve opens; the piston descends.'},
 {name:'Compression', color:'#f1cc72', desc:'Both valves close; the piston rises.'},
];
export function cylinders(engine){
 const n=engine.order.length, isV=!!engine.bankAngle;
 return Array.from({length:n},(_,i)=>{
  const number=i+1, bank=isV?(i%2===0?1:-1):0;
  if(engine.radial)return {number,bank:0,angle:i*TAU/n,x:0,firing:engine.order.indexOf(number)*CYCLE/n,radial:true};
  if(engine.w)return {number,bank,angle:[-54,-18,18,54][i%4]*Math.PI/180,x:(Math.floor(i/4)-1.5)*1.15+(i%4-1.5)*.15,firing:engine.order.indexOf(number)*CYCLE/n};
  return {number, bank, twoStroke:!!engine.twoStroke, rotary:!!engine.rotary, angle:bank*(engine.bankAngle||0)*Math.PI/180,
   x:isV?(Math.floor(i/2)-(n/2-1)/2)*1.15+(bank===1?-.13:.13):(i-(n-1)/2)*1.02,
   firing:engine.order.indexOf(number)*CYCLE/n};
 });
}
export function pistonHeight(theta){return R*Math.cos(theta)+Math.sqrt(L*L-R*R*Math.sin(theta)**2);}
// Smooth cam lift with representative overlap near gas-exchange TDC.
export function valveLift(phase,start,end,lift=1){
 const d=mod(phase*180/Math.PI-start,720),duration=end-start;
 return d<duration?Math.sin(Math.PI*d/duration)**2*lift:0;
}
// v3.16.0: optional cam profile {lift,duration} widens and deepens the valve events; null/default = v3.15 exact.
export function cylinderState(crank,cylinder,valveTiming=0,cam=null){
 const phase=mod((crank-cylinder.firing)*(cylinder.twoStroke?2:1),CYCLE), theta=cylinder.twoStroke?phase/2:phase%TAU;
 const degrees=theta*180/Math.PI;
 const stroke=cylinder.twoStroke?(degrees<125?0:degrees<160?1:degrees<235?2:3):Math.min(3,Math.floor(phase/Math.PI));
 const progress=(phase%Math.PI)/Math.PI;
 const duration=Number.isFinite(+cam?.duration)&&+cam.duration>0?+cam.duration:1;
 const lift=Number.isFinite(+cam?.lift)&&+cam.lift>0?+cam.lift:1;
 let intake=0,exhaust=0;
 if(!cylinder.twoStroke){
  const intakeHalf=(580-348)*.5*duration,intakeCenter=464-valveTiming;
  const exhaustHalf=(374-145)*.5*duration,exhaustCenter=(145+374)*.5;
  intake=valveLift(phase,intakeCenter-intakeHalf,intakeCenter+intakeHalf,lift);
  exhaust=valveLift(phase,exhaustCenter-exhaustHalf,exhaustCenter+exhaustHalf,lift);
 }
 return {phase,theta,stroke,progress,y:pistonHeight(theta),pinY:R*Math.cos(theta),pinZ:R*Math.sin(theta),intake,exhaust,flash:stroke===0?Math.exp(-phase/Math.PI*8):0};
}
export function pulsesPerSecond(rpm,n,engine){return rpm*n/(engine?.twoStroke||engine?.rotary?60:120);}
