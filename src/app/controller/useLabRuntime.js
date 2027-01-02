// Module: app/controller/useLabRuntime — scene + audio + simulation clock + keyboard lifecycle (mounted once).
import {useEffect} from 'react';
import {CYCLE} from '../../core/engine/engine.js';
import {getSpec} from '../../core/sim/consumption.js';
import {stepSimulation} from '../../core/sim/simulation.js';
import {EngineScene} from '../../render/EngineScene.js';
import {EngineAudio} from '../../audio/player/index.js';
import {audioActive,audioTelemetryInput} from '../../audio/model/index.js';
import {addSample} from '../../core/sim/monitor.js';
import {startSimulationClock} from '../../platform/clock.js';
import {bindDrivingKeys} from '../../platform/keyboard.js';
import {idlePedal} from '../../ui/accelPedal.js';
import {applySceneUpdate} from './sceneUpdate.js';
import {recordReplayFrame,makeReplayFrame} from '../../core/sim/replay.js';
import {hapticEvents,dispatchHapticEvent,isPaddleShift} from '../../platform/hapticTriggers.js';

export function useLabRuntime({mount,scene,audio,latest,simulation,historyRef,publishAt,sampleAt,fallbackAngle,pressing,pedalRef,hapticsRef,setAngle,setError,setInspection,setFocus,setSnapshot,setHistory,setBrake,releasePedals,releaseThrottle,releaseBrake,advancePedal,pressAccelerator,releaseAccelerator,replayRef,onReplayRecord,onTimeAttackSample,onGraphics}){
 let lastReplayPublish=0,prevVehicle=null,prevEngineKey='',lastGrindSeq=0;
 useEffect(()=>{
  try{scene.current=new EngineScene(mount.current,setAngle,setError,part=>{setInspection(part);if(part.cylinder)setFocus(part.cylinder);});if(onGraphics)scene.current.onGraphics=onGraphics;}catch(e){console.error(e);setError('3D rendering unavailable. Engine telemetry is still functional.');}
  audio.current=new EngineAudio();
  const stopClock=startSimulationClock({
   getConfig:()=>latest.current,getState:()=>simulation.current,setState:s=>{simulation.current=s;},step:stepSimulation,
   onSuspend:()=>{releasePedals();audio.current?.setVolume(0);},
   onTick:(s,c,dt,now)=>{
    advancePedal(dt*1000);
    // v4.3.0 gear-shift & traction/wheel-slip haptics (respects the haptics toggle inside the controller).
    if(!c.replayActive&&!c.paused){
     // v4.4.0: reset the shift baseline when the powertrain changes, and skip a grind already fired by the H-gate UI.
     const engineKey=(c.engine?.vehicleProfile?.id||c.engine?.id||'')+'|'+(c.engine?.customBuild?.id||'');
     if(engineKey!==prevEngineKey){prevEngineKey=engineKey;prevVehicle=null;}
     const grindHandled=(Number(c.grindSeq)||0)!==lastGrindSeq;lastGrindSeq=Number(c.grindSeq)||0;
     if(prevVehicle&&hapticsRef.current){
      const selectorNow=c.selector||'D',specNow=getSpec(c.engine),paddle=isPaddleShift(c.engine,c.hPattern!==false,selectorNow);
      const rpmShare=specNow.maxRPM>0?s.power.rpm/specNow.maxRPM:0;
      const config={selector:selectorNow,paddle,moto:selectorNow==='M'&&/^bike_/.test(c.engine?.id||''),hPattern:!!c.hPattern,clutch:c.clutch,clutchAssist:c.clutchAssist!==false,throttle:c.throttle,brake:c.brake,rpmShare,tractionControl:c.tune?.tractionControl!==false};
      for(const ev of hapticEvents(prevVehicle,s.vehicle,config)){if(grindHandled&&ev.type==='grind')continue;dispatchHapticEvent(hapticsRef.current,ev);}
     }
     prevVehicle=s.vehicle;
    }else prevVehicle=null;
    if(now-publishAt.current>=80){publishAt.current=now;if(!c.replayActive)setSnapshot(s);}
    if(now-sampleAt.current>=500&&!c.replayActive){sampleAt.current=now;historyRef.current=addSample(historyRef.current,s.power,{...s.rates,hp:s.output.hp,boost:s.turbo.boost,torque:s.output.torque,coolant:s.bench.coolant,blockTemp:s.bench.thermal?.blockTemp,radiatorOutlet:s.bench.thermal?.radiatorOutlet,heatKW:s.bench.thermal?.heatKW,rejectedKW:s.bench.thermal?.rejectedKW,pumpLpm:s.bench.thermal?.pumpLpm,fan:s.bench.thermal?.fan,oilPressure:s.bench.oilPressure,speed:s.vehicle.speed*3.6,gear:c.selector==='D'||c.selector==='M'||c.selector==='R'?s.vehicle.gear:0,wheelKW:s.vehicle.wheelKW,regenKW:s.vehicle.regenKW,slip:s.vehicle.slip,pressure:s.bench.pressure,bsfc:s.bench.bsfc,bmep:s.bench.bmep},c.throttle,s.meter.seconds);setHistory(historyRef.current);}
    // v4.2.0 run replay: record a 20 Hz frame during live runs (never while replaying or paused).
    if(replayRef?.current&&!c.replayActive&&!c.paused){recordReplayFrame(replayRef.current,makeReplayFrame(s,c,s.meter.seconds));if(now-lastReplayPublish>=1000){lastReplayPublish=now;onReplayRecord?.();}}
    // v4.5.0 time attack: the same live (not replaying, not paused) 20 Hz cadence feeds the lap timer.
    if(!c.replayActive&&!c.paused)onTimeAttackSample?.(s,c);
    if(!c.replayActive)applySceneUpdate(scene.current,s,c);
    if(!scene.current){fallbackAngle.current=(fallbackAngle.current+s.power.rpm/60*Math.PI*2*dt*c.speed)%CYCLE;setAngle(fallbackAngle.current);}
    // v3.13.0 fix: this clock callback was created once on mount, so the outer `spec` was the
    // mount-time engine. Re-derive the current spec (power-split Prius motor whine + idle threshold)
    // and map telemetry through the pure audioTelemetryInput() helper.
    const curSpec=getSpec(c.engine);
    audio.current?.update(audioTelemetryInput(s,c,curSpec));
    // v3.11 fix: never collapse the master volume on lift-off. The exhaust model already shapes
    // idle/overrun/load levels; the old 0.30 floor cut ~10 dB the instant the pedal was released.
    const electricFactor=Math.min(1,Math.max(s.power.motorKW||0,s.vehicle.regenKW||0,s.vehicle.motorAssistKW||0)/25);
    const drivePresence=Math.max(c.throttle,electricFactor,s.power.combustion?0.55:0);
    const volumeFactor=.78+.22*Math.sqrt(Math.max(0,Math.min(1,drivePresence)));
    audio.current?.setVolume(c.sound&&audioActive({ignition:c.ignition,power:s.power,engine:c.engine,vehicle:s.vehicle})?c.volume*volumeFactor:0);
   }
  });
  const stopKeys=bindDrivingKeys({getConfig:()=>latest.current,accelerate:v=>{if(v>0)pressAccelerator();},brake:v=>{releaseThrottle();latest.current.brake=v;setBrake(v);},releaseThrottle:releaseAccelerator,releaseBrake,releaseAll:releasePedals});
  return()=>{stopClock();stopKeys();pressing.current=false;hapticsRef.current?.cancel();pedalRef.current=idlePedal(0);scene.current?.dispose();scene.current=null;audio.current?.dispose();audio.current=null;};
 },[releasePedals,releaseThrottle,releaseBrake]);
}
