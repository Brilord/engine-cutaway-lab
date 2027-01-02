// v4.3.0 driving tracks, elevation grade and cornering load (pure).
// Each track is a function of travelled distance: a smooth grade profile (%) and
// curvature (1/m). The flat strip is the exact identity (grade 0, curvature 0) so
// every existing flat-road calibration remains bit-for-bit unchanged.
import {clamp,GRAVITY} from '../math/physicsMath.js';

export const TRACK_IDS=Object.freeze(['flat','touge','circuit']);

// Grade (%) and curvature (1/m) profiles. Touge climbs and drops over repeating
// switchbacks; the circuit is a rolling winding course with alternating corners.
const PROFILES=Object.freeze({
 flat:{grade:()=>0,curvature:()=>0,lengthM:0,elevationM:()=>0},
 touge:{
  grade:d=>clamp(8.6*Math.sin(d/260)+4.2*Math.sin(d/95+1.2)+1.4*Math.sin(d/38+.4),-14,14),
  // Signed curvature: alternating left/right corners (sign gives the corner direction).
  curvature:d=>Math.sign(Math.sin(d/205+.2)||1)*(
   Math.pow(Math.max(0,Math.sin(d/170+.6)),6)*.013+
   Math.pow(Math.max(0,Math.sin(d/310+2.1)),2)*.0038),
  lengthM:2600,
  elevationM:d=>{let e=0;for(let i=0;i<24;i++)e+=PROFILES.touge.grade((i+.5)*d/24)*.01*(d/24);return e;},
 },
 circuit:{
  grade:d=>clamp(2.4*Math.sin(d/420+.3)+1.1*Math.sin(d/160+2.0),-6,6),
  curvature:d=>Math.sign(Math.sin(d/170+.1)||1)*Math.max(0,Math.sin(d/140+.8))*Math.pow(Math.max(0,Math.sin(d/280+.8)),1.3)*.0072,
  lengthM:1900,
  elevationM:d=>{let e=0;for(let i=0;i<16;i++)e+=PROFILES.circuit.grade((i+.5)*d/16)*.01*(d/16);return e;},
 },
});

// Surface grip multipliers (dry baseline .95 in traction.js). The low-grip wet option
// reuses the existing wet surface, and "lowgrip" is an explicit slippery polished/wet mix.
export const TRACK_SURFACES=Object.freeze({
 dry:{mu:.95,labelKey:'track.surface.dry'},
 wet:{mu:.55,labelKey:'track.surface.wet'},
 gravel:{mu:.38,labelKey:'track.surface.gravel'},
 ice:{mu:.14,labelKey:'track.surface.ice'},
 lowgrip:{mu:.32,labelKey:'track.surface.lowgrip'},
});

export const trackDefinition=id=>PROFILES[id]||PROFILES.flat;
export const trackId=value=>TRACK_IDS.includes(value)?value:'flat';

// Grade (%), curvature (1/m), cornering demand and grip state at a road position.
// `speed` is m/s; `mu` is the effective tire friction coefficient from traction.js.
export function trackState(track='flat',distance=0,speed=0,mu=.95){
 const id=trackId(track),p=PROFILES[id],d=Math.max(0,Number(distance)||0),v=Math.max(0,Number(speed)||0);
 const grade=clamp(Number(p.grade(d))||0,-15,15),curvature=Number(p.curvature(d))||0;
 const lateralAccel=v*v*curvature; // signed m/s² required to follow the corner
 const gripAccel=Math.max(.01,mu*GRAVITY*.92),latAbs=Math.abs(lateralAccel);
 const lateralG=lateralAccel/GRAVITY;
 const sliding=latAbs>gripAccel;
 const cornerSpeedKmh=Math.abs(curvature)>1e-6?Math.sqrt(gripAccel/Math.abs(curvature))*3.6:999;
 const gradeForceShare=Math.sin(Math.atan(grade/100));
 return {id,grade,gradePct:grade,curvature,lateralG:+lateralG.toFixed(3),sliding,cornerSpeedKmh:+cornerSpeedKmh.toFixed(1),
  gripUsage:clamp(latAbs/gripAccel,0,1.5),gradeForceShare:+gradeForceShare.toFixed(4),elevationM:+p.elevationM(d).toFixed(1)};
}

// Friction ellipse: cornering consumes lateral grip, leaving less for drive/brake force.
// Returns the longitudinal capacity (N) for a given total grip and lateral demand.
export function ellipseCapacity(totalGrip,lateralDemand){
 const g=Math.max(0,totalGrip),l=Math.max(0,lateralDemand);
 if(g<=0)return 0;
 if(l>=g)return 0;
 return Math.sqrt(g*g-l*l);
}
