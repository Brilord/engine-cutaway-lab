// v3.9.0: combustion, intake/exhaust gas, smoke and afterfire visual model.
// Pure functions only (no DOM, no THREE): every mapping is unit-tested in Node.
import {burnActivity} from '../../core/engine/combustion.js';
import {camProfile as camProfileParams,exhaustFlowParams} from '../../core/engine/tuning.js';

export const FX_MODES=['enhanced','basic'];
export const DEFAULT_FX_MODE='enhanced';
export const FX_STORAGE_KEY='engine-lab-combustion-fx';

export const normalizeFxMode=value=>FX_MODES.includes(value)?value:DEFAULT_FX_MODE;
export function readFxMode(storage){
 try{return normalizeFxMode(storage?.getItem?.(FX_STORAGE_KEY));}catch{return DEFAULT_FX_MODE;}
}
export function writeFxMode(storage,value){
 const mode=normalizeFxMode(value);
 try{storage?.setItem?.(FX_STORAGE_KEY,mode);}catch{}
 return mode;
}

const clamp=(n,a,b)=>{const v=Number(n);return Number.isFinite(v)?Math.max(a,Math.min(b,v)):a;};
const clamp01=n=>clamp(n,0,1);
// Deterministic 0..1 hash used for flicker, skipped firings and particle jitter.
export function fxHash(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}

// Particle budgets by the existing Rendering quality setting (high / adaptive / eco).
const FX_BUDGETS=Object.freeze({
 high:Object.freeze({smoke:240,embers:150,intake:120,bursts:20}),
 eco:Object.freeze({smoke:90,embers:60,intake:48,bursts:8}),
 adaptive:Object.freeze({smoke:180,embers:110,intake:96,bursts:14})
});
// v4.0.0: shared frozen budget objects instead of a fresh object every frame.
export function fxBudget(quality='adaptive'){return FX_BUDGETS[quality]||FX_BUDGETS.adaptive;}
export const FX_CAPACITY={smoke:260,embers:160,intake:126,bursts:24};

// Flame colour temperatures per fuel and mixture (hex colours, sRGB).
export const FLAME_PALETTES={
 gasoline:{id:'gasoline',core:0xfff0c8,body:0xff9d2a,outer:0xff4308,spark:0x9fd0ff},
 lean:{id:'lean',core:0xeefaff,body:0x8fd6ff,outer:0x2f7dff,spark:0xbfe6ff},
 lpg:{id:'lpg',core:0xf0fbff,body:0x7fd4ff,outer:0x1e78ff,spark:0xc9ecff},
 ethanol:{id:'ethanol',core:0xf4fff9,body:0x8fe6c9,outer:0x1f9e86,spark:0xcbfff1},
 hydrogen:{id:'hydrogen',core:0xf4f8ff,body:0xbfd7ff,outer:0x6b7dff,spark:0xd8e6ff},
 diesel:{id:'diesel',core:0xffe2a6,body:0xff9a2c,outer:0x9c3a10,spark:0xffc46b},
};
// Lean mixtures, high boost and LPG/Hydrogen burn cooler cyan-blue; diesel is deep amber.
export function flamePalette({fuel='Gasoline',lambda=1,load=0.5,boost=0,boostLimit=0}={}){
 const f=String(fuel||'Gasoline').toLowerCase();
 if(f==='diesel')return FLAME_PALETTES.diesel;
 if(f==='lpg')return FLAME_PALETTES.lpg;
 if(f==='ethanol')return FLAME_PALETTES.ethanol;
 if(f==='hydrogen')return FLAME_PALETTES.hydrogen;
 const boostRatio=boostLimit>0?clamp01(boost/Math.max(.001,boostLimit)):clamp01(boost/2);
 if(lambda>1.06||(load>.85&&boostRatio>.55))return FLAME_PALETTES.lean;
 return FLAME_PALETTES.gasoline;
}

// Same ignition-timing envelope as burnActivity(), plus spark-arc and flame-front progress.
export function flamePhase(phaseRad,params,twoStroke=false){
 if(!params?.heatRise)return {f:0,burn:0,spark:0,front:0};
 const d=((phaseRad*180/Math.PI)%720+720)%720,physical=d*(twoStroke?.5:1),period=twoStroke?360:720;
 const angle=physical>period-90?physical-period:physical;
 const f=clamp01((angle+(params.advance||0))/Math.max(1,params.duration||48));
 const burn=4*f*(1-f);
 const spark=f>0&&f<.16?1-f/.16:0;
 return {f,burn,spark,front:f};
}

// Misfire: weaker, flickering flame and some cycles that never light at all.
export function misfireFlame(burn,{misfire=0,cycleIndex=0,cylinder=0,time=0}={}){
 const m=clamp01(misfire);
 if(!m||burn<=0)return burn;
 const skip=m>.35&&fxHash(Math.floor(cycleIndex)*7.13+cylinder*3.71+0.37)<(m-.3)*1.25;
 if(skip)return 0;
 const flick=.55+.45*Math.sin(time*(23+cylinder*5.3)+cylinder*1.7);
 return burn*(1-m*.72)*(.7+.3*flick);
}

// Afterfire / pop & bang: events per second on overrun, throttle lift or misfire.
export const POP_PRESET_SCALE={stock:.5,sport:1.4,track:2.6};
export function popRatePerSecond({rpm=0,maxRPM=6000,fuelCut=false,throttle=0,preset='stock',popIntensity=.35,misfire=0,timing=0,camProfile='stock',boostPct=0}={}){
 const rpmRatio=clamp(rpm/Math.max(1,maxRPM),0,1.15);
 if(rpmRatio<.42)return 0;
 const presetScale=POP_PRESET_SCALE[preset]??POP_PRESET_SCALE.stock;
 const p=clamp01(popIntensity??.35),m=clamp01(misfire??0);
 const overrun=fuelCut?clamp((rpm-1400)/900,0,1)*presetScale:0;
 const lift=(!fuelCut&&throttle<.2&&rpmRatio>.55)?(rpmRatio-.4)*presetScale*1.4:0;
 const misBackfire=m>.2?m*3.2:0;
 // v3.16.0: ignition retard, cam overlap and extra boost feed afterfire pops (Stock = 1).
 const t=Number.isFinite(+timing)?+timing:0,b=Number.isFinite(+boostPct)?+boostPct:0,cam=camProfileParams(camProfile);
 const tuneScale=1+Math.max(0,-t)*.055+cam.overlap*.75+Math.max(0,b)*.003;
 return clamp((overrun+lift+misBackfire)*(.3+1.4*p)*2.2*tuneScale,0,20);
}

// Exhaust heat glow colour stops: cold steel → cherry red → orange → white-orange.
export const HEAT_GLOW_STOPS=[0x000000,0x5a0d03,0xc82c06,0xff6a18,0xffc061];
export function heatGlowIntensity(heat){return clamp01(heat);}

const DEFAULT_STATE={kind:'haze',density:0,color:0x93a3b5,opacity:0,rate:0,size0:.16,size1:.9,speed:1.1,rise:.6};
// Aggregate the live telemetry into every visual effect parameter.
export function combustionFxState(input={}){
 const spec=input.spec||{},power=input.power||{},turbo=input.turbo||{},bench=input.bench||{},rates=input.rates||{},faults=input.faults||{},exhaust=input.exhaust||{};
 const fuel=spec.fuel||'Gasoline',diesel=String(fuel).toLowerCase()==='diesel';
 const maxRPM=Math.max(1,spec.maxRPM||6000),rpm=Math.max(0,power.rpm||0),rpmRatio=clamp(rpm/maxRPM,0,1.15);
 const throttle=clamp01(input.throttle);
 const phase=power.phase||(power.combustion?'running':'off');
 const spinning=phase==='running'||((power.combustion||power.fuelCut)&&rpm>100);
 const fuelCut=!!power.fuelCut&&spinning;
 const burning=!!power.combustion&&!fuelCut&&spinning;
 const misfire=clamp01((faults.misfire||0)/100),overheat=clamp01((faults.overheat||0)/100),boostLeak=clamp01((faults.boostLeak||0)/100);
 const coolant=Number.isFinite(bench.coolant)?bench.coolant:25;
 const blockTemp=Number.isFinite(bench.thermal?.blockTemp)?bench.thermal.blockTemp:coolant;
 const heatMetric=Math.max(coolant,blockTemp-35);
 const hotness=clamp01((heatMetric-90)/35);
 const boost=Math.max(0,turbo.boost||0),boostLimit=Math.max(0,input.boostLimit||0);
 const boostRatio=clamp01(boost/Math.max(.35,boostLimit||1));
 const lambda=Number.isFinite(rates.lambda)&&rates.lambda>0?rates.lambda:1;

 const palette=flamePalette({fuel,lambda,load:throttle,boost,boostLimit});
 const flameIntensity=burning?clamp(1-misfire*.55,.25,1):0;

 const intakeLevel=spinning?clamp((fuelCut?.12:.28+.5*throttle+.4*boostRatio+.2*rpmRatio+(boostLeak>0?.08:0)),0,1.35):0;
 const exhaustFlow=spinning?(fuelCut?clamp(.3+.3*rpmRatio,0,1):clamp(.3+.5*throttle+.35*rpmRatio+.15*boostRatio,0,1.25)):0;

 // Exhaust plume character.
 let smoke={...DEFAULT_STATE};
 if(spinning){
  const base=clamp(.22+.25*throttle+.18*rpmRatio,0,.65);
  smoke={...DEFAULT_STATE,kind:'haze',density:base,color:0x93a3b5,opacity:clamp(.18+base*.22,0,.36),size0:.11,size1:.78,speed:1.5+.8*rpmRatio,rise:.55};
  const fullLoad=throttle>.7&&rpmRatio>.55;
  if(diesel){
   const load=clamp01(throttle*.75+rpmRatio*.45);
   if(load>.35){const d=clamp((load-.25)*1.25,0,1);smoke={...smoke,kind:'diesel',density:d,color:0x2c3037,opacity:.78,size0:.18,size1:1.3+.45*d,speed:2.2+1.0*rpmRatio,rise:.8};}
  }else if(fullLoad){
   const d=clamp(.35+(throttle-.7)*1.6+(rpmRatio-.55)*1.3,0,1);
   smoke={...smoke,kind:'soot',density:d,color:0x76828f,opacity:clamp(.24+d*.24,0,.5),size0:.16,size1:1.0+.4*d,speed:2.0+1.0*rpmRatio,rise:.8};
  }
  if(misfire>.15){smoke={...smoke,kind:'unburned',color:0x565d68,opacity:.6,density:Math.max(smoke.density,clamp(misfire*1.1,0,.9)),size0:.2,size1:1.2};}
  if(fuelCut)smoke={...smoke,density:smoke.density*.5,opacity:smoke.opacity*.6};
 }
 smoke.rate=spinning?clamp(6+smoke.density*38*(.45+rpmRatio),0,62):0;

 // White/grey steam from the hot head and engine bay while the cooling fault is active.
 const steamAmount=overheat>0&&hotness>.08?clamp01(overheat*(.2+1.1*hotness)):0;
 // v3.13.0: the steam plume was technically emitted but visually lost over the bright head — larger, denser, brighter billows.
 const steam={amount:steamAmount,rate:clamp(steamAmount*36,0,42),color:0xe9eff6,opacity:clamp(.18+steamAmount*.45,0,.72),size0:.30,size1:2.0+.6*steamAmount};
 // Intermittent dark unburned puffs while a cylinder misfires.
 const unburned={amount:misfire>.15&&spinning?clamp01(misfire):0,color:0x474e59};

 // Exhaust manifold / turbo heat: driven by the exhaust gas temperature when available.
 const preset=exhaust.preset||input.exhaustPreset||'stock',popIntensity=clamp01(input.popIntensity??exhaust.popIntensity??.35),exFlow=exhaustFlowParams(preset);
 const exhaustTemp=Number.isFinite(bench.exhaust)?bench.exhaust:null;
 let heatTarget=exhaustTemp!=null?clamp01((exhaustTemp-210)/470):clamp01(rpmRatio*.6+throttle*.35);
 if(!spinning)heatTarget=Math.min(heatTarget,.04);
 // v3.16.0 workshop tuning adds glow/afterfire energy (Stock values contribute exactly 0).
 const tuningTiming=Number.isFinite(+exhaust.timing)?+exhaust.timing:0,cam=camProfileParams(exhaust.camProfile),tuningBoost=Number.isFinite(+exhaust.boostPct)?+exhaust.boostPct:0;
 heatTarget=clamp01(heatTarget+overheat*.12+(exFlow.flame-1)*.05+Math.max(0,-tuningTiming)*.006+cam.overlap*.08+Math.max(0,tuningBoost)*.001);

 const popRate=spinning?popRatePerSecond({rpm,maxRPM,fuelCut,throttle,preset,popIntensity,misfire,timing:tuningTiming,camProfile:exhaust.camProfile,boostPct:tuningBoost}):0;
 const popStrength=clamp((.35+.5*rpmRatio+.3*popIntensity)*exFlow.flame*(1+Math.max(0,-tuningTiming)*.02+cam.overlap*.35),0,1.35);

 return {
  spinning,fuelCut,burning,rpmRatio,throttle,boostRatio,misfire,overheat,boostLeak,hotness,
  palette,flameIntensity,
  intake:{level:intakeLevel,swirl:.6+1.6*boostRatio},
  exhaust:{flow:exhaustFlow},
  smoke,steam,unburned,
  heat:{target:heatTarget},
  pop:{rate:popRate,strength:popStrength,preset,popIntensity},
 };
}
