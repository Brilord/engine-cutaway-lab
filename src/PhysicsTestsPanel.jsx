import React,{useState,useRef,useEffect} from 'react';
import {TEST_MODELS,runModelReport} from './powertrainChecks.js';
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
export function PhysicsTestsPanel({engine}){
 const [reports,setReports]=useState([]),[progress,setProgress]=useState(null),[error,setError]=useState(''),job=useRef(0);
 useEffect(()=>()=>{job.current++;},[]);
 async function run(models){
  const id=++job.current;setReports([]);setError('');setProgress({done:0,total:models.length});
  await tick();
  try{for(let i=0;i<models.length&&id===job.current;i++){
   const report=runModelReport(models[i]);
   if(id!==job.current)return;
   setReports(old=>[...old,report]);setProgress({done:i+1,total:models.length});await tick();
  }}catch(e){if(id===job.current)setError(String(e.message||e));}
  finally{if(id===job.current)setProgress(null);}
 }
 const passed=reports.reduce((n,x)=>n+x.passed,0),total=reports.reduce((n,x)=>n+x.total,0),busy=!!progress;
 return <section className="physicsTestsPanel" aria-label="Physics tests">
 <div className="panelTitle"><span>PHYSICS TEST LAB</span><span>{TEST_MODELS.length} MODELS</span></div>
 <p className="consoleNote">Standard unmodified powertrain, independent cold-start scenario with acceleration, coast, brake, cooling and energy checks. Aircraft and marine engines run on a stationary shaft bench. Generic engines also receive a warm full-load dyno sweep against broad engineering plausibility envelopes. Real vehicles compare published figures, with fit targets distinguished from related-trim observations.</p>
 <div className="consoleButtons"><button disabled={busy} onClick={()=>run([engine])}>Test current model</button><button disabled={busy} className="selected" onClick={()=>run(TEST_MODELS)}>Test all models</button></div>
 {busy&&<><progress value={progress.done} max={progress.total} aria-label="Physics test progress"/><p role="status" className="consoleNote">Testing {progress.done}/{progress.total} models…</p><button className="wide" onClick={()=>{job.current++;setProgress(null);}}>Stop batch</button></>}
 {error&&<p role="alert">{error}</p>}
 {reports.length>0&&<><div className="consoleMetrics"><div><small>MODELS TESTED</small><b>{reports.length}</b></div><div><small>SYSTEM CHECKS</small><b data-testid="physics-passed">{passed}/{total}</b></div></div>
 <div className="testReports">{reports.map(r=><details key={r.id} className="testReport"><summary><span>{r.name}</span><b className={r.passed===r.total?'testPass':'testFail'}>{r.passed}/{r.total}</b></summary>
 <div className="consoleMetrics"><div><small>PEAK OUTPUT</small><b>{r.peakKW.toFixed(1)} kW</b></div><div><small>MAX RPM</small><b>{Math.round(r.peakRPM)}</b></div><div><small>{r.benchOnly?'TEST MODE':'PEAK SPEED'}</small><b>{r.benchOnly?'Shaft bench':(r.topSpeed??r.peakSpeed).toFixed(1)+' km/h'}</b></div><div><small>{r.coolingType==="air"?"PEAK METAL":"PEAK COOLANT"}</small><b>{r.peakCoolant.toFixed(1)}°C</b></div></div>
 <ul className="physicsCheckList">{r.checks.map(c=><li key={c.label}><span>{c.label}</span><b className={c.pass?'testPass':'testFail'}>{c.pass?'PASS':'FAIL'}</b></li>)}</ul>
 {r.dyno&&<><p className="consoleNote">Representative generic model · no exact OEM rating. {r.dyno.aspiration==="none"?"Naturally aspirated":r.dyno.aspiration+" induction, "+r.dyno.boost+" bar limit"}.</p><div className="consoleMetrics"><div><small>WARM DYNO PEAK</small><b>{r.dyno.peakKW.toFixed(1)} kW</b><small>{r.dyno.powerRPM} RPM · expected {r.dyno.envelope[0]}–{r.dyno.envelope[1]} kW</small></div><div><small>PEAK TORQUE</small><b>{r.dyno.peakNm.toFixed(0)} Nm</b><small>{r.dyno.torqueRPM} RPM · expected {r.dyno.envelope[2]}–{r.dyno.envelope[3]} Nm</small></div><div><small>BMEP</small><b>{r.dyno.bmep.toFixed(1)} bar</b></div><div><small>PEAK POWER EFFICIENCY</small><b>{(100*r.dyno.efficiency).toFixed(1)}%</b></div></div></>}
 {r.comparisons&&<><p className="consoleNote">Published comparison · errors are shown even when system checks pass.</p><div className="vehicleCompare">{r.comparisons.map((c,i)=><div key={i}><b>{c.url?<a href={c.url} target="_blank" rel="noreferrer">{c.label}</a>:c.label}</b><span>{c.actual==null?'N/R':c.actual.toFixed(1)} / {Number(c.target.toFixed(1))} {c.unit}</span><span className={c.error==null||Math.abs(c.error)>10?'testFail':''}>{c.error==null?'—':c.error.toFixed(1)+'%'}</span><small>{c.kind}</small></div>)}</div></>}
 </details>)}</div></>}
 </section>;
}
