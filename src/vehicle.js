// Deterministic, level-road-equivalent drivetrain model. SI units internally.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const GEARS=Object.freeze([3.8,2.25,1.52,1.14,.86,.68]);
export const initialVehicle=()=>({speed:0,gear:1,shiftTime:0,distance:0,acceleration:0,brakeTemp:25,wheelRPM:0,driveForce:0,brakeForce:0});
export function vehicleSpec(spec,hybrid=false){
 const mass=clamp(300+spec.liters*620,320,26000),radius=spec.liters>8?.52:.32;
 return {mass,radius,finalDrive:3.6*clamp(spec.maxRPM/6500,.15,1.5)*(radius/.32),hybrid,cdA:spec.liters>8?4.8:.67};
}
export function wheelRPM(speed,v){return Math.max(0,speed)*60/(2*Math.PI*v.radius);}
export function shaftRPM(speed,gear,v){return wheelRPM(speed,v)*(v.hybrid?8.5:GEARS[clamp(gear,1,6)-1]*v.finalDrive);}
export function selectGear(s,v,spec,throttle){
 if(v.hybrid)return 1;
 const g=clamp(s.gear,1,6),rpm=shaftRPM(s.speed,g,v),up=spec.maxRPM*(.48+.40*throttle),down=spec.maxRPM*(.20+.20*throttle);
 if(s.speed<1)return 1;
 if(s.shiftTime>0)return g;
 if(g<6&&rpm>up)return g+1;
 if(g>1&&rpm<down&&shaftRPM(s.speed,g-1,v)<spec.maxRPM*.88)return g-1;
 return g;
}
export function coupledRPM(s,v,spec,throttle,selector){
 if(selector!=='D'||v.hybrid)return null;
 const g=selectGear(s,v,spec,throttle);
 const locked=shaftRPM(s.speed,g,v),launch=800+throttle*Math.min(1700,spec.maxRPM*.28);
 return clamp(Math.max(800,locked,launch*Math.max(0,1-s.speed/8)),800,spec.maxRPM);
}
export function advanceVehicle(s,c,dt){
 dt=clamp(dt,0,.1);const {spec,power,output,selector}=c,v=vehicleSpec(spec,c.hybrid),brake=clamp(c.brake||0,0,1),throttle=brake>.02?0:clamp(c.throttle||0,0,1);
 const gear=selector==='D'?selectGear(s,v,spec,throttle):s.gear;
 const shiftTime=gear!==s.gear?.24:Math.max(0,s.shiftTime-dt);
 const ratio=v.hybrid?8.5:GEARS[gear-1]*v.finalDrive;
 const coupled=shaftRPM(s.speed,gear,v);
 // Converter allows launch and decouples idle; wheel power is limited at speed.
 const canDrive=selector==='D'&&c.ignition&&(v.hybrid?power.motorKW>0:power.combustion)&&throttle>0;
 const driveTorque=v.hybrid?Math.min(210,(power.motorKW||0)*1000/Math.max(45,coupled*Math.PI/30)):Math.max(0,output.torque)*throttle;
 const revLimiter=!v.hybrid&&coupled>=spec.maxRPM*.995?0:1;
 const raw=canDrive?driveTorque*ratio*.88/v.radius*(shiftTime>0?.22:1)*revLimiter:0;
 const availableKW=v.hybrid?power.motorKW:output.kw;
 const driveForce=Math.min(v.mass*9.81*.75,raw,Math.max(0,availableKW)*1000*.88/Math.max(s.speed,1));
 const rolling=s.speed>.015||driveForce>0?v.mass*9.81*.012:0,drag=.5*1.184*v.cdA*s.speed*s.speed;
 const engineBrake=selector==='D'&&!v.hybrid&&throttle===0&&s.speed>1&&power.combustion?Math.min(v.mass*.45, spec.liters*8*ratio/v.radius):0;
 const brakeForce=Math.max(brake,selector==='P'?1:0)*v.mass*8.2;
 const a=(driveForce-rolling-drag-engineBrake-brakeForce)/v.mass;
 const speed=Math.max(0,s.speed+a*dt);
 const brakeTemp=clamp(s.brakeTemp+(brakeForce*(s.speed+speed)/2/Math.max(8000,v.mass*22)-(s.brakeTemp-25)*.035)*dt,25,850);
 return {speed,gear,shiftTime,distance:s.distance+(s.speed+speed)/2*dt,acceleration:dt>0?(speed-s.speed)/dt:0,brakeTemp,wheelRPM:wheelRPM(speed,v),driveForce,brakeForce};
}
export const speedKmh=s=>s.speed*3.6;
