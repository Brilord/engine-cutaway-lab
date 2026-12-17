// SI units throughout. Pedal: 0 released (engaged), 1 pressed (open).
export const CAR={mass:1420,wheelRadius:.31,finalDrive:4.10,inertia:.23,redline:7000,idle:850,maxClutchTorque:350,cdA:.68,rolling:.013};
export const GEARS=[0,3.62,2.19,1.52,1.15,.91,.74];
export const ROADS={flat:{name:'Dry highway',grade:0,mu:.9},hill:{name:'Uphill 8%',grade:.08,mu:.9},down:{name:'Downhill 6%',grade:-.06,mu:.9},wet:{name:'Wet road',grade:0,mu:.46}};
const rad=rpm=>rpm*Math.PI/30;
const rpm=w=>w*30/Math.PI;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const towardZero=(x,amount)=>Math.abs(x)<=amount?0:Math.sign(x)*(Math.abs(x)-amount);
export const engagement=pedal=>{const x=clamp((.78-pedal)/.62,0,1);return x*x*(3-2*x);};
export function initialDrive(){return {w:rad(CAR.idle),v:0,distance:0,gear:0,stalled:false,temp:25,accel:0,torque:0,slip:0,power:0,locked:false,elapsed:0};}
export function restart(s,pedal){return s.gear===0||pedal>.85?{...s,w:rad(CAR.idle),stalled:false}:s;}
export function shift(s,gear,pedal){return Number.isInteger(gear)&&gear>=0&&gear<GEARS.length&&(gear===0||pedal>.8)?{...s,gear}:s;}
export function engineTorque(w,throttle,stalled){
 if(stalled)return -Math.min(25,w*.7);
 const r=rpm(w),t=clamp(throttle,0,1);
 // Illustrative gasoline torque curve plus idle governor and friction/pumping losses.
 const peak=115+125*Math.exp(-Math.pow((r-4000)/2400,2));
 const cut=clamp((CAR.redline+150-r)/250,0,1);
 const idle=clamp((CAR.idle-r)*.15,0,52)*(1-t);
 return (t*peak*cut+idle)-(12+.0028*r+(1-t)*.0018*r);
}
export function advance(s,control,dt){
 const {mass,wheelRadius,finalDrive,inertia,maxClutchTorque,cdA,rolling}=CAR;
 const road=ROADS[control.road]||ROADS.flat;
 const pedal=clamp(control.clutch,0,1), brake=clamp(control.brake,0,1), throttle=clamp(control.throttle,0,1);
 const ratio=GEARS[s.gear]*finalDrive, k=ratio/wheelRadius, g=9.81, slope=Math.atan(road.grade);
 const normal=mass*g*Math.cos(slope);
 // Longitudinal resistance and grade; brakes and rolling resistance oppose signed motion.
 const gravity=-mass*g*Math.sin(slope), drag=-.5*1.225*cdA*s.v*Math.abs(s.v);
 const resist=normal*(rolling+brake*Math.min(.95,road.mu));
 let vf=towardZero(s.v+(gravity+drag)/mass*dt,resist/mass*dt);
 let wf=Math.max(0,s.w+engineTorque(s.w,throttle,s.stalled)/inertia*dt);
 const fade=1-.60*clamp((s.temp-170)/230,0,1);
 const capacity=maxClutchTorque*engagement(pedal)*fade;
 // Impulse required to synchronize crank and transmission. Reflected vehicle inertia
 // is represented by k²/m. Static clutch friction locks only within its capacity.
 let torque=0, locked=false;
 if(k&&capacity>0){
  const needed=(wf-k*vf)/(dt*(1/inertia+k*k/mass));
  const limit=Math.min(capacity,normal*road.mu/Math.abs(k));
  torque=clamp(needed,-limit,limit);locked=Math.abs(needed)<=limit;
  wf-=torque*dt/inertia;vf+=torque*k*dt/mass;
  // A held brake can resist driveline force at a standstill.
  if(brake>0&&Math.abs(s.v)<.08&&Math.abs(torque*k+gravity)<=resist)vf=0;
 }
 const slip=wf-k*vf;
 const power=k?Math.abs(torque*(s.w-k*s.v+slip)*.5):0;
 let stalled=s.stalled;
 if(!stalled&&wf<rad(450)&&s.gear!==0&&engagement(pedal)>.25){stalled=true;wf=0;locked=false;}
 // The ignition switch restarts a stalled engine; no automatic bump-start model.
 if(stalled)wf=0;
 wf=clamp(wf,0,rad(CAR.redline+150));
 const temp=clamp(s.temp+(power/11000-(s.temp-25)/100)*dt,25,500);
 return {...s,w:wf,v:vf,distance:s.distance+(s.v+vf)*dt*.5,accel:(vf-s.v)/dt,torque,slip:k?wf-k*vf:0,power,temp,locked:locked&&!stalled,stalled,elapsed:s.elapsed+dt};
}
export function telemetry(s){return {...s,rpm:rpm(s.w),speed:s.v*3.6,inputRPM:rpm(s.v*GEARS[s.gear]*CAR.finalDrive/CAR.wheelRadius),slipRPM:rpm(s.slip)};}
