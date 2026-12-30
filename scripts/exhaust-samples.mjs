// v3.11.0 exhaust comparison samples (no recordings — pure model render).
// Usage: node scripts/exhaust-samples.mjs <output-dir>
// Renders each stock vehicle through the real physics sweep (idle → WOT → lift-off →
// re-accel → brake/stop) with the same parameter frames the live audio graph consumes,
// writes 22.05 kHz 16-bit mono WAV files plus a JSON summary of continuity metrics.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {sweepExhaustScenario,renderExhaustOffline,buildBankTables,signalStats,windowRms,bandShares} from '../src/audioOffline.js';
import {findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {exhaustCharacter} from '../src/audioModel.js';

const out=resolve(process.argv[2]||'exhaust-samples');mkdirSync(out,{recursive:true});
const SR=22050;
const TIMELINE=[
 {seconds:.8,throttle:0,label:'idle'},
 {seconds:2.2,throttle:1,label:'wot'},
 {seconds:1.6,throttle:0,label:'liftoff'},
 {seconds:1.3,throttle:1,label:'reaccel'},
 {seconds:1.7,throttle:0,brake:.8,label:'brake'},
 {seconds:.6,throttle:0,label:'idle2'},
];
const STOCK=['elantra-n','m340i','mustang-gt','gt3-992','chiron','g70-33t','prius-le'];
function wav(samples,rate){
 const n=samples.length,buf=Buffer.alloc(44+n*2);
 buf.write('RIFF',0);buf.writeUInt32LE(36+n*2,4);buf.write('WAVE',8);buf.write('fmt ',12);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*2,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++){const v=Math.max(-1,Math.min(1,samples[i]));buf.writeInt16LE(Math.round(v*32767),44+i*2);}
 return buf;
}
const summary=[];
for(const id of STOCK){
 const v=findVehicle(id),eng=vehicleEngine(v);
 const sc=sweepExhaustScenario({vehicleId:id,timeline:TIMELINE,sampleDt:.01,volume:.55,space:{room:'street',boost:1}});
 const wavData=renderExhaustOffline({frames:sc.frames,sampleDt:.01,tables:buildBankTables(eng,id),engine:eng,vehicleId:id,sampleRate:SR,volume:.55,drive:1.35});
 const name=id.replace(/(^|-)([a-z0-9])/g,(m,a,c)=>a?c.toUpperCase():c);
 const file=join(out,`${name}.wav`);
 writeFileSync(file,wav(wavData,SR));
 const win=windowRms(wavData,SR,50);
 const wot=win.filter(w=>w.t>=2.0&&w.t<2.95),lift=win.filter(w=>w.t>=3.06&&w.t<4.5);
 const bands=bandShares(wavData.subarray(Math.floor(2.2*SR),Math.floor(2.9*SR)),SR);
 const rec={id,character:exhaustCharacter(eng,id).id,file,bytes:Buffer.byteLength(wav(wavData,SR)),stats:signalStats(wavData),wotRms:+Math.max(...wot.map(w=>w.rms)).toFixed(4),liftMinRms:+Math.min(...lift.map(w=>w.rms)).toFixed(4),liftRatio:+(Math.min(...lift.map(w=>w.rms))/Math.max(...wot.map(w=>w.rms))).toFixed(2),bands};
 summary.push(rec);console.log(JSON.stringify(rec));
}
writeFileSync(join(out,'summary.json'),JSON.stringify({version:'3.18.0',sampleRate:SR,timeline:TIMELINE,vehicles:summary},null,2));
