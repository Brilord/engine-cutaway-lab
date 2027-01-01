// Module: audio/player/graph/masterChain — mix → 36 Hz high-pass → soft clip → glue compressor → master → out.
import {smooth,clamp} from '../util.js';
import {makeDriveCurve} from '../roomImpulse.js';
import {masterGain} from '../../model/index.js';
export const masterChain={
 buildMasterChain(){
  const ctx=this.ctx;
  // ---- Master chain: mix → 36 Hz high-pass → soft clip → glue compressor → master → out
  this.mix=ctx.createGain();this.mix.gain.value=1;
  this.subHP=ctx.createBiquadFilter();this.subHP.type='highpass';this.subHP.frequency.value=36;this.subHP.Q.value=.7;
  this.driveIn=ctx.createGain();this.driveIn.gain.value=1;
  this.drive=ctx.createWaveShaper();this.drive.curve=makeDriveCurve(1.35);this.drive.oversample='4x';
  this.limiter=ctx.createDynamicsCompressor();this.limiter.threshold.value=-16;this.limiter.knee.value=12;this.limiter.ratio.value=9;this.limiter.attack.value=.004;this.limiter.release.value=.16;
  this.master=ctx.createGain();this.master.gain.value=0;
  this.makeup=ctx.createGain();this.makeup.gain.value=2.05; // v3.11 loudness makeup: louder on phone speakers inside the same safe ceiling
  this.mix.connect(this.subHP).connect(this.driveIn).connect(this.drive).connect(this.limiter).connect(this.makeup).connect(this.master).connect(ctx.destination);
 },
 updateMaster(p,ctx){
  smooth(this.driveIn.gain,Math.min(2.4,p.tuningDrive??1)*(1+.22*((p.volumeBoost??1)-1)),ctx,.12);
  smooth(this.subHP.frequency,p.subCutHz,ctx,.15);
 },
 applyMaster(){if(this.master&&this.ctx)smooth(this.master.gain,this.currentGain*clamp(this.boost,1,2),this.ctx,.08);},
 setVolume(v){if(!this.master||!this.ctx)return;this.wantSound=Number.isFinite(v)&&v>.0001;this.currentGain=masterGain(v,1);this.applyMaster();},
};
