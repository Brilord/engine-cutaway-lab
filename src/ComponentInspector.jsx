import React from 'react';
import {STROKES} from './engine.js';
import {cylinderPressure} from './combustion.js';
const PARTS={
 piston:['Piston','Converts expanding combustion gas pressure into linear motion. The connecting rod transmits its force to the crank.'],
 rod:['Connecting rod','Transfers piston force to the rotating crankshaft; it oscillates as the crank turns.'],
 crank:['Crankshaft','Converts reciprocating motion into shaft torque. The flywheel reduces speed fluctuation.'],
 valve:['Valves','Control intake charge and exhaust flow in a four-stroke cylinder. The live model follows engine timing.'],
 housing:['Cylinder / housing','Contains the combustion chamber and guides the piston. The visible geometry is normalized, not OEM CAD.'],
 chamber:['Combustion chamber','Trapped charge is compressed, burned and expanded. Modeled pressure depends on crank angle.'],
 rotor:['Wankel rotor','Rotating chamber changes volume as the rotor moves around the eccentric shaft.'],
 turbo:['Forced induction','Compressor raises intake pressure; exhaust-driven turbines or shaft-driven superchargers require energy.'],
 cooling:['Cooling circuit','Transfers model heat from metal into coolant and then to the environment. The displayed circuit is schematic.'],
 flywheel:['Flywheel','Stores rotational energy and smooths the changing torque of individual combustion events.']
};
export function ComponentInspector({lab}){
 const s=lab.inspection||{part:lab.engine.rotary?'rotor':'piston',cylinder:lab.focus};
 const [name,description]=PARTS[s.part]||PARTS.piston;
 const c=lab.states.find(x=>x.number===s.cylinder),b=lab.bench;
 const list=lab.engine.rotary?['rotor','crank','cooling',...(lab.turboType!=='none'?['turbo']:[])]:['piston','rod','crank',...(!lab.engine.twoStroke?['valve']:[]),'housing','chamber','flywheel',...(lab.spec.coolingType==='liquid'?['cooling']:[]),...(lab.turboType!=='none'?['turbo']:[])];
 const metrics=[['SHAFT RPM',Math.round(lab.rpm).toLocaleString()],['CRANK TORQUE',lab.output.torque.toFixed(1)+' Nm'],['METAL TEMP',b.thermal.blockTemp.toFixed(0)+'°C'],['OIL PRESSURE',b.oilPressure.toFixed(1)+' bar']];
 if(c&&!lab.spec.rotary&&['piston','rod','crank','valve','housing','chamber'].includes(s.part)){metrics.push(['CYCLE',lab.power.combustion?STROKES[c.stroke].name:'Inactive'],['CYL. PRESSURE',cylinderPressure(lab.spec,c.phase,b.cycle).toFixed(1)+' bar']);}
 if(s.part==='turbo')metrics.push(['BOOST',lab.turbo.boost.toFixed(2)+' bar'],['TURBINE',Math.round(lab.turbo.shaftRPM).toLocaleString()+' rpm']);
 return <section className="componentInspector" aria-label="Component inspector"><div className="componentHeading"><span>Selected component</span><h3>{name}{s.cylinder?' · '+(lab.engine.rotary?'rotor ':'cylinder ')+s.cylinder:''}</h3><p>{description}</p></div><div className="partChips">{list.map(part=><button key={part} className={s.part===part?'selected':''} aria-pressed={s.part===part} onClick={()=>lab.inspectPart({part,cylinder:['cooling','turbo','flywheel'].includes(part)?null:lab.focus},true)}>{PARTS[part][0]}</button>)}</div><div className="consoleMetrics">{metrics.map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div><p className="consoleNote">Tap a visible mechanical part in the 3D view, or select a component here. Values are model estimates.</p></section>;
}
export const componentName=id=>PARTS[id]?.[0]||'Component';
