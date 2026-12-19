// Representative (not OEM-identical) baseline operating calibrations.
// VE multiplier and peak normalized RPM shape the trapped air model.
// Gross indicated efficiency includes combustion/expansion before mechanical friction.
const e=(idle,ve,peak,gross,induction='none',boost=0,fullBoostRPM=0,ratedRPM=0)=>Object.freeze({idle,ve,peak,gross,induction,boost,fullBoostRPM,ratedRPM});
export const ENGINE_OPERATING_PROFILES=Object.freeze({
 single:e(1250,1.02,.80,.39),i2:e(1250,1.05,.86,.40),
 i3:e(800,1.00,.72,.40),i4:e(800,1.05,.70,.40),
 i5:e(800,1.04,.78,.40),i6:e(800,1.06,.82,.40),
 v6:e(750,1.08,.82,.40),v8c:e(700,1.09,.80,.40),
 hybrid:e(800,1.02,.68,.43),hybrid_i3:e(800,1.01,.69,.43),hybrid_i4_25:e(800,1.03,.69,.43),
 hybrid_v6:e(800,1.04,.74,.41),hybrid_diesel:e(750,1.02,.55,.48,'single',1.05,1800,3900),
 hybrid_v8:e(750,1.06,.80,.41),hybrid_truck:e(650,1.06,.50,.49,'single',1.45,1300,2350),
 diesel4:e(750,1.03,.55,.47,'single',1.25,1800,4000),
 diesel6:e(650,1.05,.51,.48,'single',1.10,1350,2600),
 ethanol4:e(800,1.05,.80,.42),lpg4:e(800,.98,.75,.40),
 boxer4:e(800,1.06,.82,.40),boxer6:e(800,1.13,.88,.41),
 v10:e(850,1.12,.88,.41),v12:e(850,1.13,.87,.41),w16:e(800,1.04,.80,.40,'quad',1.40,2500),
 rotary:e(850,.96,.85,.35,'none'),two250:e(1500,.92,.88,.36),
 truck13:e(600,1.06,.51,.49,'single',1.38,1100,1750),
 marine100:e(400,1.07,.75,.49,'single',1.95,650,1000),
 radial9:e(600,.94,.80,.37),hydrogen4:e(800,1.03,.78,.40),v8f:e(850,1.12,.87,.41)
});
export const operatingProfile=id=>ENGINE_OPERATING_PROFILES[id]||ENGINE_OPERATING_PROFILES.i4;
export const baselineInduction=engine=>engine.vehicleProfile?{type:engine.vehicleProfile.induction,boost:engine.vehicleProfile.boost}:{type:operatingProfile(engine.id).induction,boost:operatingProfile(engine.id).boost};

// Broad representative warm crank-output envelopes (kW and Nm), NOT measured
// OEM targets. Independent plausibility guardrails for each generic architecture.
// Hybrid envelopes are generator-constrained shaft output, not combined wheel power.
export const DYNO_ENVELOPES=Object.freeze({
 single:[12,26,18,33],i2:[40,65,55,85],i3:[35,75,75,125],i4:[85,155,155,245],
 i5:[100,180,190,300],i6:[140,250,240,390],v6:[165,300,300,480],v8c:[270,460,480,760],
 hybrid:[35,65,100,240],hybrid_i3:[25,45,70,165],hybrid_i4_25:[55,105,160,310],
 hybrid_v6:[80,145,200,400],hybrid_diesel:[45,85,240,410],hybrid_v8:[120,200,260,510],
 hybrid_truck:[95,180,800,1500],diesel4:[85,150,260,440],diesel6:[165,290,750,1350],
 ethanol4:[95,175,160,275],lpg4:[75,145,145,240],boxer4:[100,175,160,250],boxer6:[260,405,350,520],
 v10:[330,520,440,670],v12:[440,680,570,860],w16:[750,1200,1200,2050],
 rotary:[110,220,140,270],two250:[20,43,24,45],truck13:[280,450,1900,2900],
 marine100:[1450,2600,17000,32000],radial9:[350,700,1550,2900],hydrogen4:[60,120,110,210],v8f:[310,480,425,660]
});
