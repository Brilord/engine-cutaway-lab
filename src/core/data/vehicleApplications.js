// data-only — v4.1.0 motorsport applications for generic engines (Formula 1 car, motorcycles).
// These are representative vehicle-level assumptions (mass, tyres, drag, grip) that let the
// F1 V10 and motorcycle engines drive a road-like vehicle in the solver; they are not OEM specs.
export const VEHICLE_APPLICATIONS=Object.freeze({
 f1_v10:{label:'Formula 1 car (2000s)',mass:605,radius:.33,cdA:1.05,crr:.015,efficiency:.90,layout:'RWD',wheelbase:3.05,cgHeight:.26,frontWeight:.46,mu:1.75,kind:'race'},
 bike_i4:{label:'Liter superbike',mass:195,radius:.31,cdA:.36,crr:.018,efficiency:.88,layout:'RWD',wheelbase:1.41,cgHeight:.60,frontWeight:.53,mu:1.18,kind:'motorcycle'},
 bike_vtwin:{label:'V-twin sportbike',mass:196,radius:.31,cdA:.37,crr:.018,efficiency:.88,layout:'RWD',wheelbase:1.43,cgHeight:.60,frontWeight:.53,mu:1.15,kind:'motorcycle'},
 flat6:{label:'Rear-engine flat-six sports coupe',mass:1340,radius:.34,cdA:.66,crr:.012,efficiency:.90,layout:'RWD',wheelbase:2.45,cgHeight:.45,frontWeight:.39,mu:1.16,kind:'sport'},
 bike_i3:{label:'CP3 triple roadster',mass:193,radius:.30,cdA:.38,crr:.018,efficiency:.88,layout:'RWD',wheelbase:1.44,cgHeight:.60,frontWeight:.53,mu:1.12,kind:'motorcycle'}
});
export const applicationFor=id=>VEHICLE_APPLICATIONS[id]||null;
