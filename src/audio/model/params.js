// 모듈: audio/model/params — 책임: 라이브 상태→오디오 활성/합성 파라미터 매핑(순수). 의존: core, audio/model/{firing,character,mix,events}.
import {clamp} from '../../core/math/physicsMath.js';
import {TURBO_TYPES} from '../../core/engine/turbo.js';
import {finite,REFERENCE_RPM,toneProfile,firingFrequency,cycleFrequency} from './firing.js';
import {exhaustTuning,exhaustCharacter,exhaustSpace} from './character.js';
import {formantBands,AUDIO_MIX} from './mix.js';
import {idleLope} from './events.js';
import {camProfile} from '../../core/engine/tuning.js';
import {TURBO_AUDIO,isForcedInductionEngine} from './turboTone.js';
import {mufflerTuning,turboCutoffCeiling} from './muffler.js';

// Engine-independent state mapping: live physics -> synthesis parameters.
// Every output is finite and clamped so a NaN in telemetry can not reach the
// audio graph.
// Should the audio bus be audible at all? ICE combustion or fuel-cut pops for combustion
// engines; for hybrids and the power-split vehicle the electric motor / regen whine keeps
// the sound alive in EV mode while the combustion layers are silent.
export function audioActive({power={},engine,ignition=true,vehicle}={}){
 const p=power||{},v=vehicle||{};
 if(!ignition&&!Math.abs(finite(p.motorKW,0))&&!Math.abs(finite(p.regenKW,0))&&!Math.abs(finite(v.regenKW,0)))return false;
 // v3.17.0: a hybrid with ignition on is never silent — in EV / auto-stop standby the inverter
 // ready hum (motorWhineGain/motorWhineHz) replaces the combustion layers.
 const hybrid=!!engine?.hybrid||!!engine?.vehicleProfile?.powerSplit||!!engine?.ev||!!engine?.vehicleProfile?.ev||/hybrid/i.test(engine?.id||'');
 if(ignition&&hybrid)return true;
 if(p.combustion||p.fuelCut)return true;
 if(Math.abs(finite(p.motorKW,0))>.05||Math.abs(finite(p.regenKW,0))>.05||Math.abs(finite(v.regenKW,0))>.05||Math.abs(finite(v.motorAssistKW,0))>.05||Math.abs(finite(v.engineChargeKW,0))>.05)return true;
 return p.phase==='running'||p.phase==='cranking';
}
// v4.2.0 electric motor / inverter noise budget (linear oscillator gain). Deliberately tiny:
// v3.18.0 used .028 standby / .028+.050 load / .016 combustion assist (ceiling .10); v4.2.0 is about
// 17 dB lower across the board so the motor is almost silent at low load and a faint whir at full load.
export const ELECTRIC_NOISE=Object.freeze({evStandby:.0038,evLoad:.0075,combustionAssist:.0022,ceiling:.013});
// Lower bound for the combined (exhaust preset × muffler) low-pass multiplier so a dark preset can not mute brightness.
const MUFFLER_CUTOFF_FLOOR=.7;

export function audioParams(input={}){
 const tuning=exhaustTuning({preset:input.exhaustPreset??input.preset,popIntensity:input.popIntensity,balance:input.balance});
 // v3.16.0 Tuning Workshop: cam profile & ignition timing shape sound character (Stock = identity).
 const cam=camProfile(input.camProfile);
 const tuningTiming=clamp(finite(input.timing,0),-20,20);
 const boostPct=clamp(finite(input.boostPct,0),-30,40);
 const tunePop=1+Math.max(0,-tuningTiming)*.055+cam.overlap*.75+Math.max(0,boostPct)*.003;
 const engine=input.engine||{id:'single',order:[1]};
 const rpm=clamp(finite(input.rpm,0),0,20000);
 const throttle=clamp(finite(input.throttle,0),0,1);
 const load=clamp(finite(input.load,throttle),0,1);
 const manifoldBar=clamp(finite(input.manifoldBar,1),.1,5);
 // v3.11 fix: power.combustion is false while fuel is cut (overrun / rev limiter), yet the engine
 // is still spinning. Treat a fuel-cut request at rpm>0 as a turning engine so the overrun rumble,
 // burbles and pops are actually produced instead of silencing the exhaust on lift-off.
 const fuelCutRequested=!!input.fuelCut&&rpm>0;
 const combustion=rpm>0&&(input.combustion!==false||fuelCutRequested);
 const fuelCut=fuelCutRequested&&combustion;
 const knock=clamp(finite(input.knock,0),0,1);
 const boost=clamp(finite(input.boost,0),0,6);
 const turboRPM=Math.max(0,finite(input.turboShaftRPM,0));
 const motorKW=finite(input.motorKW,0),regenKW=finite(input.regenKW,0),motorRPM=Math.max(0,finite(input.motorRPM,0));
 // v3.6 fault layers (0 = off): misfire irregular pops and boost-leak hiss.
 const misfire=clamp(finite(input.misfire,0),0,1),boostLeak=clamp(finite(input.boostLeak,0),0,1);
 const profile=toneProfile(engine);
 const firingHz=firingFrequency(rpm,engine),cycleHz=cycleFrequency(rpm,engine);
 const diesel=profile.diesel,twoStroke=profile.twoStroke,rotary=profile.rotary;
 const hybridArch=!!engine.hybrid||!!engine.vehicleProfile?.powerSplit||!!engine.ev||!!engine.vehicleProfile?.ev||/hybrid/i.test(engine.id||'');
 const n=engine?.order?.length||1;
 const running=combustion&&!fuelCut;
 // v3.11: vehicle/architecture exhaust personality + procedural room space + loudness boost.
 const character=exhaustCharacter(engine,input.vehicleId||'');
 const space=exhaustSpace({room:input.room,boost:input.volumeBoost});
 // v4.4.0 warm forced-induction voice: built-in turbo/supercharged engines + runtime turbo selection + spooled shaft.
 const turboAudio=!!input.turboOn||isForcedInductionEngine(engine)||(boost>.02&&turboRPM>0);
 // v4.5.0 muffler & 3-band EQ: bounded multipliers layered over the exhaust tuning. Defaults are
 // exact identities; forced-induction engines get a trimmed high shelf and a capped low-pass ceiling.
 const muffler=mufflerTuning(input.muffler||{preset:input.mufflerPreset,eqLow:input.mufflerEqLow,eqMid:input.mufflerEqMid,eqHigh:input.mufflerEqHigh,resonance:input.mufflerResonance},{forcedInduction:turboAudio});
 const eff={exhaustScale:tuning.exhaustScale*muffler.level,cutoffScale:clamp(tuning.cutoffScale*muffler.cutoffScale,MUFFLER_CUTOFF_FLOOR,1.9),popScale:tuning.popScale*muffler.pop,popRateScale:tuning.popRateScale*muffler.pop,drive:tuning.drive*muffler.drive};
 // Exhaust: muted during fuel cut (overrun/rev limiter) except for pop events.
 const exhaustGain=clamp((combustion?(fuelCut?.05:clamp(.32+.68*load,0,1)):0)*eff.exhaustScale,0,1.6);
 const cutoffBase=clamp((260+rpm*.34+load*2500+(diesel?120:0)+(twoStroke?300:0))*eff.cutoffScale*character.brightness*(1+(cam.highEnd-1)*.8),220,Math.min(11000,9000*Math.max(1,eff.cutoffScale)));
 const cutoffHz=turboAudio?clamp(cutoffBase*TURBO_AUDIO.cutoffScale,220,turboCutoffCeiling(eff.cutoffScale)):clamp(cutoffBase,220,11000);
 const knockGain=knock>.55?clamp((knock-.55)*.55,0,.24):0;
 const motorPower=Math.abs(motorKW)+Math.abs(regenKW)*.7;
 // v3.17.0 EV / standby sound: a hybrid whose combustion engine is off (EV drive or auto-stop)
 // used to be silent (audioActive false, 0 Hz whine at rest, gain ≤ 0.085). v3.18.0: the inverter
 // hum stays softly audible (>0) but is dialled down about 15–16 dB (0.028 standby, ≤0.10 at load)
 // after the user asked for the electric motor not to make a huge noise.
 const evMode=hybridArch&&!combustion;
 // v4.2.0 (user: "remove the electric motor noise, make very little noise"): another ~17 dB below
 // v3.18.0 (was .028 + .050·load, ceiling .10) — almost silent at low load, a faint whir at full load.
 const evHumGain=evMode?clamp((ELECTRIC_NOISE.evStandby+ELECTRIC_NOISE.evLoad*clamp(motorPower/55,0,1))*Math.max(.6,Math.min(1.5,tuning.mechScale)),0,ELECTRIC_NOISE.ceiling):0;
 const motorWhineHz=clamp(Math.max(motorRPM/60*6,hybridArch?92:0),0,6000);
 // v4.4.0: much lower, warmer whistle ceiling/slope (was 300 + rpm*.018, ceiling 6200 Hz → ~3 kHz piercing sine).
 const turboWhistleHz=clamp(TURBO_AUDIO.whistleBaseHz+turboRPM*TURBO_AUDIO.whistleRpmScale,TURBO_AUDIO.whistleBaseHz,TURBO_AUDIO.whistleMaxHz);
 const turboSpoolHz=clamp(TURBO_AUDIO.spoolHz+turboRPM*.0015,TURBO_AUDIO.spoolHz,TURBO_AUDIO.spoolMaxHz);
 const turboSpoolGain=running?clamp(clamp(boost/1.2,0,1.4)*clamp(turboRPM/90000,0,1)*TURBO_AUDIO.spoolGain*tuning.mechScale,0,TURBO_AUDIO.spoolGain*1.25*Math.max(1,tuning.mechScale)):0;
 const fireRumble=profile.rumble>0?clamp(profile.rumble*(.4+.6*load)*eff.exhaustScale*(character.rumble??1)*cam.idleLope,0,.55*Math.max(1,cam.idleLope)):0;
 // v3.10 tone layers: formant centres, load-driven punch/growl/intake, idle lope, valve tick.
 const bands=formantBands(engine,{rpm,load});
 const lope=idleLope(engine,{rpm,load,time:0});
 const loadCurve=clamp(.18+.82*Math.sqrt(load),0,1);
 // v3.17.0 phone-speaker presence: at low rpm/firing rate nearly all exhaust energy sits under
 // 100 Hz (inaudible on a phone). A dedicated mid band (presenceHz) carries the 200–800 Hz
 // "audible putt/growl" whenever firing is slow; it fades out as the engine revs.
 const presence=clamp(1-firingHz/140,0,1);
 const presenceHz=clamp(95+firingHz*4.5+rpm*.03+(diesel?0:15),115,650);
 const presenceGain=running?clamp(presence*presence*(.62+.14*loadCurve)*eff.exhaustScale*(character.growl??1),0,.8):0;
 // v3.11 rich layers: 60–220 Hz backpressure/low body, 800–3500 Hz metallic howl/rasp,
 // overrun rumble (keeps the exhaust alive when the throttle is released and fuel is cut)
 // and lower-rpm deceleration burbles.
 const lowBodyHz=clamp(58+firingHz*.22+rpm*.006+load*22+(diesel?14:0),60,220);
 const lowBodyGain=running?clamp((.12+.32*loadCurve)*eff.exhaustScale*(character.lowBody??1)*(turboAudio?TURBO_AUDIO.lowBodyBoost:1),0,.85):0;
 const howlHz=clamp(720+rpm*.20+load*850+(diesel?-180:0),800,2400);
 const howlGain=running?clamp((.06+.62*loadCurve*(.45+.55*clamp(rpm/6500,0,1)))*eff.exhaustScale*(character.howl??1)*(1+(cam.highEnd-1)*.7)*(turboAudio?TURBO_AUDIO.howlScale:1),0,1.0):0;
 const overrunActive=fuelCut&&combustion&&rpm>1150;
 const overrunFactor=clamp((rpm-1150)/1800,0,1);
 const overrunGain=overrunActive?clamp((.30+.50*overrunFactor)*eff.exhaustScale*(character.overrun??1),0,.9):0;
 const overrunHz=clamp(170+rpm*.022+(diesel?30:0),150,420);
 const burbleOn=overrunActive&&eff.popScale>0&&rpm>1300;
 const burbleRateHz=burbleOn?clamp(clamp((rpm-1300)/650,0,5.5)*(.45+.55*Math.min(1.5,eff.popScale))*(character.burble??1)*(1+cam.overlap*.5),0,7*(1+cam.overlap*.5)):0;
 const burbleGain=burbleOn?clamp((.10+.14*clamp((rpm-1300)/4000,0,1))*eff.popScale*(character.burble??1),0,.45):0;
 const reverbWet=+(space.wet*(combustion?1:0)*(running?1:.55)*(.6+.4*loadCurve)).toFixed(3);
 // v3.19.0: rotary wing + idle brap and the V12 high-order sheen (silent on every other architecture).
 const rotaryWingHz=clamp(firingHz*6,280,5200);
 const rotaryWingGain=rotary&&combustion?clamp((.05+.15*loadCurve*(.45+.55*clamp(rpm/8000,0,1)))*tuning.mechScale,0,.30):0;
 const rotaryBrapHz=clamp(firingHz*.5,4,40);
 const rotaryBrapGain=rotary&&combustion?clamp(.42*clamp(1-(rpm-700)/1800,0,1)*clamp(1-load*1.6,0,1),0,.45)*tuning.mechScale:0;
 // v4.1.0: Formula 1 engines (V10 and V6 turbo hybrid) add a bright high-order sheen on top of the firing harmonics.
 const f1=/^f1_/.test(engine.id||''),sheenN=n===12?24:f1?22:0,sheenRPM=n===12?8500:f1?18500:8500;
 const v12SheenHz=clamp(cycleHz*(sheenN||24),480,7200);
 const v12SheenGain=(n===12||f1)&&combustion?clamp((.03+(f1?.15:.10)*loadCurve*(.35+.65*clamp(rpm/sheenRPM,0,1)))*tuning.mechScale*(turboAudio?TURBO_AUDIO.sheenScale:1),0,.26):0;
 const sourceGain=Math.max(exhaustGain,overrunGain);
 return {
  engineId:engine.id||'engine',vehicleId:input.vehicleId||'',characterId:character.id,characterLabel:character.label,
  rpm,throttle,load,manifoldBar,combustion,fuelCut,running,
  firingHz:+firingHz.toFixed(3),cycleHz:+cycleHz.toFixed(3),
  cycleEnergy:+clamp((rpm/REFERENCE_RPM),0,8).toFixed(3),
  exhaustGain:+exhaustGain.toFixed(4),sourceGain:+sourceGain.toFixed(4),
  cutoffHz:+cutoffHz.toFixed(1),filterQ:+(diesel?1.5:twoStroke?1.2:.9).toFixed(2),
  drive:+((diesel?2.4:twoStroke?1.8:rotary?1.5:1.3)*eff.drive).toFixed(2),
  rumbleGain:+fireRumble.toFixed(4),
  // v3.10 exhaust formants & load dynamics (mobile mid-bass / mid-growl balance)
  midBassHz:bands.midBassHz,midBassQ:bands.midBassQ,growlHz:bands.growlHz,growlQ:bands.growlQ,intakeHz:bands.intakeHz,
  punchGain:+(running?clamp((.10+.54*loadCurve)*eff.exhaustScale*(character.midBass??1)*(turboAudio?TURBO_AUDIO.punchBoost:1),0,.95):0).toFixed(4),
  turboAudio:!!turboAudio,
  turboSpoolHz:+turboSpoolHz.toFixed(1),turboSpoolGain:+turboSpoolGain.toFixed(4),
  growlGain:+(running?clamp((.06+.30*loadCurve+Math.min(.10,rpm/90000))*eff.exhaustScale*(character.growl??1),0,.7):0).toFixed(4),
  // v3.17.0 phone presence band (200–800 Hz) active at low firing frequency.
  presenceGain:+presenceGain.toFixed(4),presenceHz:+presenceHz.toFixed(1),presenceQ:+(diesel?1.15:1.0).toFixed(2),
  // v3.11 rich bands: backpressure/low body, metallic howl/rasp, overrun rumble and burbles.
  lowBodyHz:+lowBodyHz.toFixed(1),lowBodyQ:1.7,lowBodyGain:+lowBodyGain.toFixed(4),
  howlHz:+howlHz.toFixed(1),howlQ:+(diesel?1.5:1.35).toFixed(2),howlGain:+howlGain.toFixed(4),
  overrunGain:+overrunGain.toFixed(4),overrunHz:+overrunHz.toFixed(1),
  burbleRateHz:+burbleRateHz.toFixed(2),burbleGain:+burbleGain.toFixed(3),
  reverbWet,roomId:space.room,volumeBoost:space.boost,
  intakeGain:+(running?clamp(load*(.04+.38*loadCurve*clamp((rpm-700)/5200,0,1)),0,.5)*tuning.mechScale:0).toFixed(4),
  lopeDepth:+(running?lope.depth*cam.idleLope:0).toFixed(4),lopeRateHz:lope.rateHz,
  mechTickHz:+clamp(900+rpm*.22,700,3400).toFixed(1),
  mechTickGain:+(running?clamp((.012+.03*load+Math.min(.02,rpm/200000))*tuning.mechScale,0,.08):0).toFixed(4),
  subCutHz:AUDIO_MIX.subCutHz,softClipDrive:+(1.2+.3*eff.drive).toFixed(2),
  engineFade:combustion&&!fuelCut?1:0,
  // Diesel combustion rattle: low-mid band noise gated by load.
  dieselClatterGain:+(diesel&&combustion?clamp((.1+.3*load)*tuning.mechScale,0,.6):0).toFixed(4),
  dieselClatterHz:+(86+n*6).toFixed(1),
  // Two-stroke expansion-chamber ring: a narrow resonant peak in the audible band.
  // v3.17.0: was 2×firingHz (25–50 Hz at idle) → sub-bass the phone speaker cannot play.
  twoStrokeGain:+(twoStroke&&combustion?clamp((.16+.24*load)*tuning.mechScale,0,.6):0).toFixed(4),
  twoStrokeHz:+clamp(600+firingHz*4,600,4500).toFixed(1),
  // Rotary buzz/rasp: moved up from 3×firingHz (~85 Hz idle) into the audible low-mid band.
  rotaryGain:+(rotary&&combustion?clamp((.14+.22*load)*tuning.mechScale,0,.55):0).toFixed(4),
  rotaryHz:+clamp(180+firingHz*6,200,5000).toFixed(1),
  // v3.19.0 rotary wing: 2×/3× firing-order multiple (6th order of the eccentric shaft) — the high buzzing 'wing'.
  rotaryWingHz:+rotaryWingHz.toFixed(1),rotaryWingGain:+rotaryWingGain.toFixed(4),
  // v3.19.0 rotary brap: half-order firing-rate flutter that roughens the idle (fades with revs/load).
  rotaryBrapHz:+rotaryBrapHz.toFixed(2),rotaryBrapGain:+rotaryBrapGain.toFixed(4),
  // v3.19.0 V12 sheen: sharp high-order partial at 24× cycle (2× firing) tracking rpm and load.
  v12SheenHz:+v12SheenHz.toFixed(1),v12SheenGain:+v12SheenGain.toFixed(4),
  // Knock: high-frequency ping band above a risk threshold.
  knockGain:+knockGain.toFixed(4),knockHz:+clamp(2600+firingHz*1.5,2200,6400).toFixed(1),
  // Rev-limiter / overrun fuel-cut pops.
  popRateHz:+(fuelCut&&rpm>2200?clamp(clamp((rpm-2000)/900,0,9)*eff.popRateScale*(character.popBoost??1)*tunePop,0,14):0).toFixed(2),
  popGain:+(fuelCut&&combustion?clamp((.12+.3*load)*eff.popScale*Math.min(1.3,character.popBoost??1)*tunePop,0,.8*Math.max(1,tunePop)):0).toFixed(3),
  // Misfire: irregular low-frequency pops; zero when healthy.
  misfirePopHz:+(running&&misfire>0?clamp(1.6+4.4*misfire,0,7):0).toFixed(2),
  misfirePopGain:+(running&&misfire>0?clamp((.12+.26*load)*misfire,0,.55):0).toFixed(3),
  // Boost leak: band-limited pressure hiss that follows load and boost.
  boostLeakHissHz:+clamp(2400+boost*900,1800,5200).toFixed(1),
  boostLeakHissGain:+(running&&boostLeak>0?clamp((.045+.12*load)*boostLeak*Math.min(1,.35+.65*boost),0,.16):0).toFixed(4),
  // Turbo whistle follows turbine speed; boost sets its level. v4.4.0 lowered ceiling/slope/gain
  // and layered a warm spool-air whoosh so boosted engines stay deep instead of shrill.
  turboWhistleHz:+turboWhistleHz.toFixed(1),
  turboWhistleGain:+(running?clamp(boost*TURBO_AUDIO.whistleBaseGain*(.35+.65*load)*tuning.mechScale,0,TURBO_AUDIO.whistleGainCeiling*Math.max(1,tuning.mechScale)):0).toFixed(4),
  // Hybrid inverter whine: motor electrical frequency × pole pairs (floored at 92 Hz EV ready hum).
  motorWhineHz:+motorWhineHz.toFixed(1),
  // Hybrid inverter / EV hum: v3.18.0 subtle background layer (≤0.10 in EV & standby, rising
  // gently with motor load); while combustion runs the motor whine is only a faint assist (≤0.016).
  motorWhineGain:+(clamp(Math.max(evHumGain,(combustion?1:0)*clamp(motorPower/70,0,1)*ELECTRIC_NOISE.combustionAssist)*tuning.mechScale,0,ELECTRIC_NOISE.ceiling)).toFixed(4),
  evHumGain:+evHumGain.toFixed(4),
  presence:+presence.toFixed(3),
  // v4.5.0 muffler preset, 3-band EQ (dB), resonance filter and safety-trim flags for the player/UI.
  mufflerPreset:muffler.preset,mufflerLevel:muffler.level,mufflerCutoffScale:muffler.cutoffScale,
  eqLowDb:muffler.lowDb,eqMidDb:muffler.midDb,eqHighDb:muffler.highDb,
  resonanceHz:muffler.resonanceHz,resonanceQ:muffler.resonanceQ,resonanceDb:muffler.resonanceDb,turboEqTrimmed:muffler.turboEqTrimmed,
  // v3.5 exhaust tuning state exported for the player and UI.
  exhaustPreset:tuning.preset,popIntensity:tuning.popIntensity,balance:tuning.balance,exhaustScale:eff.exhaustScale,mechScale:tuning.mechScale,popScale:eff.popScale,tuningDrive:eff.drive,noiseGain:+(running?clamp((.02+.11*load+Math.min(.06,rpm/150000))*tuning.mechScale,0,.5):0).toFixed(4),
  // Master level suggestion (before the user volume slider).
  intensity:+clamp(.45+.55*Math.sqrt(load),0,1)*(running?1:.55).toFixed(3),
 };
}
// v3.13.0 fix: map one solver snapshot + live config into EngineAudio.update()'s input.
// Pure so the power-split (Prius) telemetry path is unit-tested: series hybrids expose
// the motor on power.motorKW / power.motorRPM, while the power-split vehicle carries it
// on vehicle.motorAssistKW / vehicle.shaftRPM. The hook must pass the CURRENT spec
// (getSpec(c.engine)) — a mount-time spec silently muted the Prius inverter whine.
export function audioTelemetryInput(s,c,spec){
 const cur=spec||{},p=s?.power||{},v=s?.vehicle||{},t=s?.turbo||{},b=s?.bench||{},r=s?.rates||{};
 const psAudio=!!cur.vehicleProfile?.powerSplit;
 const motorKW=psAudio?(finite(v.motorAssistKW,0)+finite(v.regenKW,0)):finite(p.motorKW,0);
 const motorRPM=psAudio?Math.max(0,finite(v.shaftRPM,0)||finite(v.wheelRPM,0)*8):Math.max(0,finite(p.motorRPM,0));
 const throttle=clamp(finite(c?.throttle,0),0,1),idle=finite(cur.idleRPM,800);
 const load=(finite(p.rpm,0)>idle+400&&throttle<.02&&!p.combustion)?0:p.combustion?Math.max(throttle,Math.min(1,(finite(r.manifoldBar,1)-.35)*.55)):throttle;
 const turboOn=!!(TURBO_TYPES[c?.turboType]?.max>0);
 return {rpm:Math.max(1,finite(p.rpm,0)),throttle,load,manifoldBar:r.manifoldBar,combustion:!!p.combustion,fuelCut:!!p.fuelCut,knock:finite(b.knock,0),boost:finite(t.boost,0),turboShaftRPM:finite(t.shaftRPM,0),motorKW,motorRPM,regenKW:finite(v.regenKW,0),exhaustPreset:c?.exhaustPreset,popIntensity:c?.popIntensity,balance:c?.balance,room:c?.exhaustRoom,volumeBoost:c?.exhaustBoost,vehicleId:c?.vehicleId||'',misfire:finite(c?.faults?.misfire,0)/100,boostLeak:turboOn?finite(c?.faults?.boostLeak,0)/100:0,camProfile:c?.tune?.camProfile||'stock',timing:finite(c?.tune?.timing,0),boostPct:finite(c?.tune?.boostPct,0),turboOn,antiLag:!!c?.antiLag&&turboOn,redline:finite(cur.maxRPM,7000),muffler:c?.muffler||null};
}
