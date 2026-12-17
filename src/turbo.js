// Illustrative turbo bench: exhaust-driven spool, wastegate limit and intake density.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const TURBO_TYPES={none:{label:'Naturally aspirated',max:0,spool:1,threshold:0},single:{label:'Single turbo',max:1.5,spool:.65,threshold:.18},twin:{label:'Twin turbo',max:2,spool:.42,threshold:.12}};
export function initialTurbo(){return {boost:0,shaftRPM:0};}
export function advanceTurbo(s,power,throttle,spec,type,limit,dt){
 const t=TURBO_TYPES[type]||TURBO_TYPES.none;
 if(t.max===0)return initialTurbo();
 dt=clamp(dt,0,.25);
 const rpm=clamp((power.rpm||0)/spec.maxRPM,0,1),load=clamp(throttle||0,0,1);
 const exhaust=power.combustion?Math.pow(load,.85)*clamp((rpm-t.threshold)/(.68-t.threshold),0,1):0;
 const target=clamp(limit,0,t.max)*exhaust;
 const tau=target>s.boost?t.spool:.24;
 const boost=s.boost+(target-s.boost)*(1-Math.exp(-dt/tau));
 const targetShaft=power.combustion?12000+exhaust*138000:0;
 const shaftRPM=s.shaftRPM+(targetShaft-s.shaftRPM)*(1-Math.exp(-dt/(targetShaft>s.shaftRPM?t.spool:.5)));
 return {boost:Math.max(0,boost),shaftRPM:Math.max(0,shaftRPM)};
}
export function densityMultiplier(boost){const ratio=1+Math.max(0,boost||0)/1.01325;return ratio/(1+.09*(ratio-1));}
export function engineOutput(engine,power,rates,throttle,spec){
 if(!power.combustion||power.rpm<=0)return {kw:0,hp:0,torque:0,availableKW:0};
 const speed=Math.max(0,Math.min(1,power.rpm/spec.maxRPM));
 const diesel=spec.fuel==='Diesel';
 const efficiency=(diesel?.39:.32)*(.72+.28*Math.sin(Math.PI*speed*.85));
 const friction=spec.liters*(.7+2.3*speed*speed);
 const availableKW=Math.max(0,rates.thermalKW*efficiency-friction);
 // Series hybrid crankshaft is loaded by the generator. Do not add motor power to ICE power.
 const kw=engine.hybrid?Math.min(availableKW,Math.max(0,power.engineKW||0)):availableKW;
 return {kw,hp:kw/.745699872,torque:kw*1000/(power.rpm*2*Math.PI/60),availableKW};
}
