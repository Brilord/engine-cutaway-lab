// Illustrative turbo bench: exhaust-driven spool, wastegate limit and intake density.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const TURBO_TYPES={none:{label:'Naturally aspirated',max:0,spool:1,threshold:0},single:{label:'Single turbo',max:2.2,spool:.65,threshold:.18},twin:{label:'Twin turbo',max:2,spool:.42,threshold:.12},sequential:{label:'Sequential turbo',max:2,spool:.35,threshold:.10},quad:{label:'Quad turbo',max:2.2,spool:.48,threshold:.14},roots:{label:'Roots supercharger',max:1.2,spool:.12,threshold:0},screw:{label:'Twin-screw supercharger',max:1.5,spool:.10,threshold:0},centrifugal:{label:'Centrifugal supercharger',max:1.4,spool:.12,threshold:0}};
export function initialTurbo(){return {boost:0,shaftRPM:0};}
export function advanceTurbo(s,power,throttle,spec,type,limit,dt,limitScale=1,spoolScale=1){
 const t=TURBO_TYPES[type]||TURBO_TYPES.none;
 if(t.max===0)return initialTurbo();
 dt=clamp(dt,0,.25);
 const rpm=clamp((power.rpm||0)/spec.maxRPM,0,1),load=clamp(throttle||0,0,1);
 const exhaust=power.combustion?Math.pow(load,.85)*clamp((rpm-t.threshold)/(Math.max(t.threshold+.08,(spec.vehicleProfile?.calibration?.fullBoostRPM??(spec.operating?.fullBoostRPM||.68*spec.maxRPM))/spec.maxRPM)-t.threshold),0,1):0;
 const supercharged=['roots','screw','centrifugal'].includes(type);const drive=power.combustion&&supercharged?load*(type==='centrifugal'?rpm*rpm:Math.min(1,rpm*2.7)):exhaust;
 const target=clamp(limit,0,t.max)*clamp(Number.isFinite(+limitScale)?+limitScale:1,0,1)*drive;
 // v3.16.0: tuning boost trim changes spool feel (default 1 = v3.15 exact).
 const spool=clamp(Number.isFinite(+spoolScale)?+spoolScale:1,.5,2);
 const tau=target>s.boost?t.spool*spool:.24;
 const boost=s.boost+(target-s.boost)*(1-Math.exp(-dt/tau));
 const targetShaft=power.combustion?(supercharged?power.rpm*(type==='centrifugal'?8:2.5):12000+exhaust*138000):0;
 const shaftRPM=s.shaftRPM+(targetShaft-s.shaftRPM)*(1-Math.exp(-dt/(targetShaft>s.shaftRPM?t.spool*spool:.5)));
 return {boost:Math.max(0,boost),shaftRPM:Math.max(0,shaftRPM)};
}
export function densityMultiplier(boost){const ratio=1+Math.max(0,boost||0)/1.01325;return ratio/(1+.09*(ratio-1));}
export function engineOutput(engine,power,rates,throttle,spec){
 if(!power.combustion||power.rpm<=0)return {kw:0,hp:0,torque:0,availableKW:0};
 const speed=Math.max(0,Math.min(1,power.rpm/spec.maxRPM));
 const diesel=spec.fuel==='Diesel';
 const op=spec.operating;
 const efficiency=op?op.gross*(.86+.14*Math.exp(-Math.pow((speed-(diesel?.58:.78))/.4,2))):(diesel?.39:.32)*(.76+.24*Math.sin(Math.PI*speed*.9));
 // Friction mean effective pressure (bar) scales with piston speed and cycle
 // frequency, not a constant power per liter that penalizes slow large engines.
 const pistonSpeed=spec.rotary?power.rpm/1000*1.4:2*spec.stroke*.001*power.rpm/60;
 const fmep=.55+.045*pistonSpeed+.0015*pistonSpeed**2+(spec.rotary?.3:0);
 const friction=op?fmep*spec.liters*power.rpm/(spec.twoStroke||spec.rotary?600:1200):spec.liters*(.40+1.0*speed+2.1*speed*speed);
 const availableKW=Math.max(0,rates.thermalKW*efficiency-friction);
 // Series hybrid crankshaft is loaded by the generator. Do not add motor power to ICE power.
 const kw=engine.hybrid&&!spec.hybridProfile?.parallel?Math.min(availableKW,Math.max(0,power.engineKW||0)):availableKW;
 return {kw,hp:kw/.745699872,torque:kw*1000/(power.rpm*2*Math.PI/60),availableKW};
}
