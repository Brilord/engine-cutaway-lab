// data-only — v4.1.0 fuel tank capacities (litres; diesel/gasoline-class liquid fuel).
// Stock vehicles use published tank sizes; generic engines use a representative tank for their class.
// Pure EVs carry no liquid fuel (0 L) and must never show a fuel gauge.
export const VEHICLE_TANKS=Object.freeze({
 'elantra-n':47,'m340i':59,'mustang-gt':61,'chiron':100,'prius-le':43,'gt3-992':64,'g70-33t':60,
 'rx7-fd':76,'ferrari-812':92,'tesla-m3p':0,'tesla-ms-plaid':0
});
export const ENGINE_TANKS=Object.freeze({
 single:14,i2:16,i3:45,i4:50,i5:60,i6:60,v6:60,v8c:60,v8f:55,diesel4:55,diesel6:80,ethanol4:50,lpg4:60,
 boxer4:50,boxer6:64,v10:90,v12:92,w16:100,rotary:76,truck13:400,marine100:5000,radial9:200,hydrogen4:60,
 two250:12,
 // series hybrids
 hybrid:45,hybrid_i3:40,hybrid_i4_25:55,hybrid_diesel:50,hybrid_v6:65,hybrid_v8:70,hybrid_truck:300,
 // v4.1.0 motorsport: F1 race fuel load (V10 era ~125 L, V6 turbo hybrid ~100 kg), motorcycle tanks 14-16 L
 flat6:64,f1_v10:125,f1_v6t:100,bike_i4:16,bike_vtwin:15,bike_i3:14,diesel_i6_30:70,
 // v4.4.0 new engines: V12 GT 90 L, supercharged V8 66 L, I5 turbo 55 L, VR6 55 L
 v12_tt:90,v8_sc:66,i5_turbo:55,vr6_32:55
});
export const DEFAULT_TANK_L=50;
// Tank capacity in litres for an engine object (stock vehicle profile or generic engine). Pure EVs return 0.
export function tankLiters(engine){
 if(!engine||engine.ev)return 0;
 if(engine.vehicleProfile)return VEHICLE_TANKS[engine.vehicleProfile.id]??DEFAULT_TANK_L;
 return ENGINE_TANKS[engine.id]??DEFAULT_TANK_L;
}
