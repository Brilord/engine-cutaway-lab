import React,{memo} from 'react';
import face from './assets/analog-gauge-face.webp';
import {vehicleSpec} from './core/drivetrain/vehicle.js';
import {speedAtRPM,gearCount} from './core/drivetrain/transmission.js';
import {displaySpeed} from './clusterStyles.js';
const C=100,START=-135,SWEEP=270;
const angle=(v,max)=>START+Math.max(0,Math.min(1,v/max))*SWEEP;
const point=(degrees,r)=>{const a=degrees*Math.PI/180;return [C+Math.sin(a)*r,C-Math.cos(a)*r];};
const arc=(from,to,r)=>{const a=point(from,r),b=point(to,r);return `M${a[0]} ${a[1]} A${r} ${r} 0 ${to-from>180?1:0} 1 ${b[0]} ${b[1]}`;};
export function rpmScale(maxRPM){
 const interval=maxRPM<=1800?200:maxRPM<=3500?500:1000;
 return {interval,max:Math.ceil(maxRPM/interval)*interval};
}
const DialMarks=memo(function DialMarks({max,step,divisions=5,redFrom=null,redLimit=null,format}){
 const count=Math.round(max/step)*divisions;
 return <g className="dialMarks">
 <path d={arc(START,START+SWEEP,84)} fill="none" stroke="#a5aab2" strokeOpacity=".22" strokeWidth=".7"/>
 {redFrom!==null&&<path d={arc(angle(redFrom,max),START+SWEEP,84)} fill="none" stroke="#e05b50" strokeWidth="3.4"/>}
 {redLimit!==null&&<path d={arc(angle(redLimit,max)-.6,angle(redLimit,max)+.6,84)} fill="none" stroke="#ffded2" strokeWidth="5"/>}
 {Array.from({length:count+1},(_,i)=>{const major=i%divisions===0,theta=START+SWEEP*i/count,value=max*i/count,[x,y]=point(theta,major?72:78),[x2,y2]=point(theta,82),[lx,ly]=point(theta,59);const warning=redFrom!==null&&value>=redFrom;return <g key={i}><line x1={x} y1={y} x2={x2} y2={y2} stroke={warning?'#f07868':major?'#f1f2f0':'#8d939a'} strokeWidth={major?2:1} strokeLinecap="round"/>{major&&<text x={lx} y={ly+4.5} textAnchor="middle" fontSize="13" fontWeight="600" fill={warning?'#fa9788':'#f1f2f0'}>{format(value)}</text>}</g>;})}
 </g>;
});
const rpmLabel=n=>Number((n/1000).toFixed(1));
const speedLabel=n=>n;
function Needle({value,max}){
 const degrees=angle(value,max);
 return <g className="analogNeedle" style={{transform:`rotate(${degrees}deg)`,transformOrigin:'100px 100px'}}>
 <path d="M97 116 L98.5 33 L100 21 L101.5 33 L103 116 Z" fill="#08090b" opacity=".65" transform="translate(1.5 2)"/>
 <path d="M97.1 112 L98.7 35 L100 21 L101.3 35 L102.9 112 Z" fill="#ff5b50"/>
 <path d="M100 23 L100 104" stroke="#ffc8b8" strokeWidth=".7" opacity=".9"/>
 </g>;
}
function Dial({className='',label,max,step,divisions=5,redFrom,redLimit,format,value,unit,readout,secondary,warning=false,readoutTestId,secondaryTestId}){
 return <div className={'gauge analogDial '+className} role="img" aria-label={label}>
 <img src={face} className="analogFace" alt="" draggable="false"/>
 <svg viewBox="0 0 200 200" className="analogOverlay" aria-hidden="true">
  <DialMarks max={max} step={step} divisions={divisions} redFrom={redFrom??null} redLimit={redLimit??null} format={format}/>
  <text x="100" y="73" textAnchor="middle" className="dialUnit">{unit}</text>
  <Needle value={value} max={max}/>
  <circle cx="100" cy="100" r="7.3" fill="#07090c" stroke="#70757b" strokeWidth="1.3"/><circle cx="100" cy="100" r="3.4" fill="#26292e"/>
  <rect x="57" y="125" width="86" height="31" rx="4" fill="#090c10" stroke="#3c4148" strokeWidth=".8"/>
  <text x="100" y="145.5" className="dialNumber" textAnchor="middle" data-testid={readoutTestId}>{readout}</text>
  <text x="100" y="169.5" textAnchor="middle" className={'dialSecondary '+(warning?'dialWarning':'')} data-testid={secondaryTestId}>{secondary}</text>
 </svg>
 </div>;
}
export function Gauge({rpm,maxRPM=9000,coolant=25,temperatureLabel="COOLANT",warningTemperature=110}){
 const s=rpmScale(maxRPM),n=Math.round(rpm);
 return <Dial label={`Tachometer: ${n} RPM, ${temperatureLabel.toLowerCase()} ${Math.round(coolant)} degrees Celsius`} max={s.max} step={s.interval} divisions={s.interval===200?4:5} redFrom={maxRPM*.9} redLimit={maxRPM} format={rpmLabel} value={rpm} unit="RPM × 1000" readout={n.toLocaleString('en-US')} readoutTestId="analog-rpm" secondary={Math.round(coolant)+'°C '+temperatureLabel} warning={coolant>=warningTemperature}/>;
}
export function SpeedGauge({vehicle,selector,hybrid,spec,aeroMode="top"}){
 const kmh=displaySpeed(vehicle),profile=spec.vehicleProfile;
 const v=vehicleSpec(spec,!!spec.hybridProfile,0,aeroMode);
 const theoretical=v.transmission.bench?160:speedAtRPM(v.hybrid?v.motorMaxRPM:spec.maxRPM,gearCount(v),v);
 const limit=Math.max(kmh,v.topKmh??theoretical,80);
 const step=limit>=320?60:limit<=160?20:40,max=Math.ceil(limit/step)*step;
 const gear=selector==='D'?(hybrid?'D':'D'+vehicle.gear):selector==='M'?(hybrid?'M':'M'+vehicle.gear):selector;
 return <Dial label={`Speedometer: ${kmh.toFixed(1)} kilometers per hour, gear ${gear}`} className="speedDial" max={max} step={step} format={speedLabel} value={kmh} unit="km/h" readout={kmh.toFixed(1)} readoutTestId="vehicle-speed" secondary={gear+(vehicle.shiftTime>0?' · SHIFT':selector==='M'?' · MANUAL':selector==='R'?' · REVERSE':hybrid?' · E-DRIVE':' · GEAR')} secondaryTestId="vehicle-gear"/>;
}
