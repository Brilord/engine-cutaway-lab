// v4.3.0 exhaust pops & bangs, anti-lag crackle and turbo blow-off valve (BOV) flutter events (pure).
// Trigger conditions and gain envelopes only — Web Audio scheduling lives in audio/player/voices.js.
import {clamp} from '../../core/math/physicsMath.js';
import {TURBO_AUDIO} from './turboTone.js';
const finite=(v,f=0)=>Number.isFinite(+v)?+v:f;

// Engine-type traits for afterfire behaviour. Pure EV never pops; diesel only thumps softly;
// rotary/boxer burble more; hybrids stay quiet; turbo engines are gated separately.
export function popTraits(engine,{turboOn=false}={}){
 const id=engine?.id||'';
 const ev=!!engine?.ev||!!engine?.evProfile;
 const diesel=!!engine?.diesel||engine?.customBuild?.fuel==='diesel'||/diesel|truck13|marine100/i.test(id);
 const rotary=!!engine?.rotary,boxer=!!engine?.boxer,twoStroke=!!engine?.twoStroke,hybrid=!!engine?.hybrid;
 const turbo=!ev&&!!turboOn;
 const popScale=ev?0:diesel?.5:rotary?1.32:boxer?1.15:twoStroke?.75:hybrid?.22:1;
 const bangScale=ev?0:diesel?.3:rotary?1.35:turbo?1.25:boxer?1.05:.9;
 return {id,ev,diesel,rotary,boxer,twoStroke,hybrid,turbo,popScale:+popScale.toFixed(3),bangScale:+bangScale.toFixed(3),allowed:!ev};
}

// Overrun pop / bang on a high-RPM throttle lift-off, an aggressive over-rev downshift, or a
// quick rev-match blip that closes again. `prev/next` carry rpm, throttle, fuelCut, boost.
export function overrunPopEvent(prev={},next={},traits={},redline=7000){
 if(!traits.allowed||traits.popScale<=0)return {trigger:false,intensity:0,kind:'none'};
 const pr=Math.max(0,finite(prev.rpm)),nr=Math.max(0,finite(next.rpm)),rl=Math.max(1000,finite(redline,7000));
 const pt=clamp(finite(prev.throttle),0,1),nt=clamp(finite(next.throttle),0,1);
 const lift=pt>.42&&nt<.12;
 const cutStart=!prev.fuelCut&&!!next.fuelCut&&pt>.3;
 const highRpm=pr>=rl*.52;
 const downshift=next.rpm-pr>Math.max(650,rl*.11)&&nt<.22&&nr>=rl*.38;
 const revBlip=lift&&pr>=rl*.35&&finite(prev.blipRecent,0)>0;
 if(!(lift||cutStart||downshift||revBlip))return {trigger:false,intensity:0,kind:'none'};
 if(!highRpm&&!downshift&&!revBlip)return {trigger:false,intensity:0,kind:'none'};
 const rpmShare=clamp((pr-rl*.45)/(rl*.55),0,1),loadShare=.4+.6*pt;
 let kind='pop',intensity=clamp((.32+.55*rpmShare*loadShare)*traits.popScale,.12,1);
 if(downshift){kind='bang';intensity=clamp((.55+.35*rpmShare)*traits.bangScale,.2,1);}
 else if(revBlip){kind='crackle';intensity=clamp((.34+.3*rpmShare)*traits.popScale,.15,.9);}
 else if(pr>=rl*.72&&(traits.turbo||traits.rotary||traits.boxer)){kind='bang';intensity=clamp(intensity*traits.bangScale,0,1);}
 const count=kind==='bang'?1+(pr>=rl*.8?1:0):kind==='crackle'?3:traits.turbo&&pr>=rl*.65?2:1;
 return {trigger:intensity>.08,intensity:+intensity.toFixed(3),kind,count,durationMs:kind==='bang'?110:kind==='crackle'?60:75};
}

// Anti-lag crackle: only for turbo engines when enabled, off-throttle at rpm with the turbo
// spooled/boost still built (the classic bang-bang idle crackle). Bounded rate/gain envelope.
export const ANTILAG_LIMITS=Object.freeze({minRateHz:5,maxRateHz:13,maxGain:.26,minRpmShare:.32});
export function antiLagEvent(state={},traits={},enabled=false){
 const off={active:false,rateHz:0,gain:0,intensity:0};
 if(!enabled||!traits.allowed||!traits.turbo||traits.ev)return off;
 const rpm=Math.max(0,finite(state.rpm)),rl=Math.max(1000,finite(state.redline,7000)),rpmShare=rpm/rl;
 const throttle=clamp(finite(state.throttle),0,1),boost=Math.max(0,finite(state.boost));
 if(!state.combustion&&!state.fuelCut)return off;
 if(throttle>=.15)return off;
 if(rpmShare<ANTILAG_LIMITS.minRpmShare)return off;
 // Needs either built boost or high revs (turbo still spinning from a recent pull).
 if(boost<.06&&rpmShare<.5)return off;
 const intensity=clamp((.35+.5*rpmShare)*(traits.diesel?.45:1)*Math.min(1,.45+boost),0,1);
 return {active:true,intensity:+intensity.toFixed(3),rateHz:+(ANTILAG_LIMITS.minRateHz+(ANTILAG_LIMITS.maxRateHz-ANTILAG_LIMITS.minRateHz)*rpmShare).toFixed(2),gain:+(ANTILAG_LIMITS.maxGain*intensity).toFixed(3)};
}

// Turbo blow-off valve (BOV) flutter / whoosh: positive boost built, then the throttle closes
// (or fuel cut starts). Returns a bounded burst envelope plus a flutter train spec.
export const BOV_LIMITS=Object.freeze({minBoost:.3,maxWhoosh:.24,maxFlutter:.16,minFlutterHz:16,maxFlutterHz:30,maxFlutters:5,whooshHz:TURBO_AUDIO.bovWhooshHz,flutterBandMinHz:TURBO_AUDIO.bovFlutterMinHz,flutterBandMaxHz:TURBO_AUDIO.bovFlutterMaxHz});
export function turboBlowOffEvent(prev={},next={},traits={}){
 const off={trigger:false,intensity:0,duration:0,flutterHz:0,whooshGain:0,flutterGain:0,flutters:0,whooshHz:BOV_LIMITS.whooshHz,flutterBandMinHz:BOV_LIMITS.flutterBandMinHz,flutterBandMaxHz:BOV_LIMITS.flutterBandMaxHz};
 if(!traits.allowed||!traits.turbo||traits.ev)return off;
 const prevBoost=clamp(finite(prev.boost),0,6),pt=clamp(finite(prev.throttle),0,1);
 const nt=clamp(finite(next.throttle),0,1),cut=!prev.fuelCut&&!!next.fuelCut;
 if(prevBoost<BOV_LIMITS.minBoost)return off;
 if(pt<.35&&!cut)return off;
 if(nt>.2&&!cut)return off;
 const intensity=clamp((prevBoost-.2)/1.5,0,1);
 if(intensity<.12)return off;
 const flutterHz=clamp(BOV_LIMITS.minFlutterHz+(BOV_LIMITS.maxFlutterHz-BOV_LIMITS.minFlutterHz)*intensity,16,30);
 const flutters=Math.min(BOV_LIMITS.maxFlutters,2+Math.round(intensity*3));
 return {trigger:true,intensity:+intensity.toFixed(3),duration:+(.14+.22*intensity).toFixed(3),flutterHz:+flutterHz.toFixed(1),
  whooshGain:+(BOV_LIMITS.maxWhoosh*(.45+.55*intensity)).toFixed(3),flutterGain:+(BOV_LIMITS.maxFlutter*intensity).toFixed(3),flutters,
  whooshHz:BOV_LIMITS.whooshHz,flutterBandMinHz:BOV_LIMITS.flutterBandMinHz,flutterBandMaxHz:BOV_LIMITS.flutterBandMaxHz};
}
