// v3.9.0: pure mechanical-detail model helpers (timing, valvetrain, throttle, thermal colour).
// No DOM and no THREE: every helper is importable in Node unit tests.

const clamp01=n=>{const v=Number(n);return Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;};

// 4-stroke DOHC: the camshaft turns at exactly half the crankshaft speed.
export const CAMSHAFT_RATIO=.5;
export function camAngle(crankAngle,twoStroke=false){return crankAngle*(twoStroke?1:CAMSHAFT_RATIO);}

// Valve events in crank degrees (same window as valveLift() in engine.js).
export const VALVE_EVENTS={intake:[348,580],exhaust:[145,374]};
export function valveEventCenter(valve,valveTiming=0){
 const [start,end]=VALVE_EVENTS[valve]||VALVE_EVENTS.intake;
 return (start+end)/2-(valve==='intake'?(Number(valveTiming)||0):0);
}
// Cam phase so that the lobe tip points straight down (pushes the lifter) at the event centre.
// `firingRad` is this cylinder's firing offset (cylinderState: phase = crank − firing), so the
// cam rotation is locked to the crank − firing phase like the valve lift, not to the raw crank
// angle (v3.14.0 fix: cylinders other than the firing-0 one had their lobes half a cycle out).
export function camLobePhaseOffset(valve,valveTiming=0,twoStroke=false,firingRad=0){
 const mid=valveEventCenter(valve,valveTiming);
 const firing=Number.isFinite(+firingRad)?+firingRad:0;
 // crank angle (rad) at which this cylinder's valve event is centred
 const crank=firing+(twoStroke?mid*.5:mid)*Math.PI/180;
 const rotated=camAngle(crank,twoStroke);
 return Math.PI-rotated;
}
// Coil spring shortens as the valve opens (lift 0..1 → 100%..58% of free length).
export function valveSpringScale(lift){return 1-clamp01(lift)*.42;}
// Throttle butterfly: 0 = closed (blocks the bore), 1 = wide open (parallel to flow).
export function butterflyAngle(throttle){return (Math.PI/2)*(1-clamp01(throttle)*.94);}
// Timing belt/chain scrolls with crank rotation (texture offset in turns per radian).
export function beltOffset(crankAngle,sprocketRadius=.115,beltLength=7.6,repeats=40){
 return -crankAngle*Math.max(0,sprocketRadius)*repeats/Math.max(.1,beltLength);
}
// Coolant jacket colour: cool blue → teal → warn amber → hot red.
export const JACKET_STOPS=[[25,0x2f78c8],[70,0x2f9fb8],[90,0x3fae94],[105,0xd8872e],[120,0xd93a2c]];
export function jacketColor(coolant){
 const c=Number.isFinite(+coolant)?+coolant:25,s=JACKET_STOPS;
 if(c<=s[0][0])return s[0][1];
 for(let i=1;i<s.length;i++){
  if(c<=s[i][0]){
   const t=(c-s[i-1][0])/(s[i][0]-s[i-1][0]);
   const a=s[i-1][1],b=s[i][1];
   const ar=a>>16&255,ag=a>>8&255,ab=a&255,br=b>>16&255,bg=b>>8&255,bb=b&255;
   return (Math.round(ar+(br-ar)*t)<<16)|(Math.round(ag+(bg-ag)*t)<<8)|Math.round(ab+(bb-ab)*t);
  }
 }
 return s[s.length-1][1];
}
// Number of teeth on the flywheel ring gear and main bearing caps for an engine layout.
export const RING_GEAR_TEETH=36;
export function mainCapPositions(cylinderXs=[]){
 const xs=[...new Set(cylinderXs.map(x=>Math.round(x*100)/100))].sort((a,b)=>a-b);
 if(!xs.length)return [];
 const out=[xs[0]-.51];
 for(let i=0;i<xs.length-1;i++)out.push((xs[i]+xs[i+1])/2);
 out.push(xs[xs.length-1]+.51);
 return out;
}
// Engine-level mechanical systems present for an architecture.
export function mechanicalSystems(engine={}){
 const rotary=!!engine.rotary,twoStroke=!!engine.twoStroke,radial=!!engine.radial,banked=!!engine.bankAngle;
 return {
  valvetrain:!rotary&&!twoStroke&&!radial,
  camshafts:!rotary&&!twoStroke&&!radial,
  timingDrive:!rotary&&!twoStroke&&!radial&&!banked,
  flywheelRing:!rotary&&!radial,
  oilPan:!radial,
  intakePlenum:!rotary&&!radial,
  waterJacket:!radial,
  starter:!rotary&&!radial,
 };
}
