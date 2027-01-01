import React from 'react';
import {STROKES} from '../../core/engine/engine.js';
import {cylinderPressure} from '../../core/engine/combustion.js';
import {useUi,Term} from '../../ui/UiContext.jsx';
const PARTS={
 piston:{en:['Piston','Converts expanding combustion gas pressure into linear motion. The connecting rod transmits its force to the crank.'],ko:['피스톤','연소가스의 압력을 위아래 직선 운동으로 바꿔요. 커넥팅 로드가 그 힘을 크랭크로 전달해요.']},
 rod:{en:['Connecting rod','Transfers piston force to the rotating crankshaft; it oscillates as the crank turns.'],ko:['커넥팅 로드','피스톤의 힘을 회전하는 크랭크축으로 전달해요. 크랭크가 돌 때 함께 흔들려요.']},
 crank:{en:['Crankshaft','Converts reciprocating motion into shaft torque. The flywheel reduces speed fluctuation.'],ko:['크랭크축','왕복 운동을 회전 토크로 바꿔요. 플라이휠이 회전 속도 변화를 줄여요.']},
 valve:{en:['Valves','Control intake charge and exhaust flow in a four-stroke cylinder. The live model follows engine timing.'],ko:['밸브','4행정 실린더의 흡입·배기 흐름을 조절해요. 모델이 엔진 타이밍을 따라 움직여요.']},
 housing:{en:['Cylinder / housing','Contains the combustion chamber and guides the piston. The visible geometry is normalized, not OEM CAD.'],ko:['실린더·하우징','연소실을 이루고 피스톤을 안내해요. 보이는 모양은 단순화한 것이고 실제 CAD가 아니에요.']},
 chamber:{en:['Combustion chamber','Trapped charge is compressed, burned and expanded. Modeled pressure depends on crank angle.'],ko:['연소실','갇힌 혼합기를 압축하고 태워 팽창시켜요. 계산된 압력은 크랭크 각도에 따라 달라져요.']},
 rotor:{en:['Wankel rotor','Rotating chamber changes volume as the rotor moves around the eccentric shaft.'],ko:['왕켈 로터','로터가 편심축 주위를 돌며 회전 챔버의 부피를 바꿔요.']},
 turbo:{en:['Forced induction','Compressor raises intake pressure; exhaust-driven turbines or shaft-driven superchargers require energy.'],ko:['과급기','컴프레서가 흡기 압력을 높여요. 배기 터빈이나 축 구동 슈퍼차저는 에너지를 써요.']},
 cooling:{en:['Cooling circuit','Transfers model heat from metal into coolant and then to the environment. The displayed circuit is schematic.'],ko:['냉각 회로','금속의 열을 냉각수로 옮긴 뒤 바깥으로 내보내요. 표시된 회로는 개략도예요.']},
 flywheel:{en:['Flywheel','Stores rotational energy and smooths the changing torque of individual combustion events.'],ko:['플라이휠','회전 에너지를 저장하고, 폭발마다 바뀌는 토크를 매끄럽게 해줘요.']}
};
const partText=(lang,id)=>PARTS[id]?.[lang]||PARTS[id]?.en||PARTS.piston.en;
export function ComponentInspector({lab}){
 const {lang,t}=useUi();
 const s=lab.inspection||{part:lab.engine.rotary?'rotor':'piston',cylinder:lab.focus};
 const [name,description]=partText(lang,s.part);
 const c=lab.states.find(x=>x.number===s.cylinder),b=lab.bench;
 const list=lab.engine.rotary?['rotor','crank','cooling',...(lab.turboType!=='none'?['turbo']:[])]:['piston','rod','crank',...(!lab.engine.twoStroke?['valve']:[]),'housing','chamber','flywheel',...(lab.spec.coolingType==='liquid'?['cooling']:[]),...(lab.turboType!=='none'?['turbo']:[])];
 const metrics=[['SHAFT RPM',Math.round(lab.rpm).toLocaleString()],['CRANK TORQUE',lab.output.torque.toFixed(1)+' Nm'],['METAL TEMP',b.thermal.blockTemp.toFixed(0)+'°C'],['OIL PRESSURE',b.oilPressure.toFixed(1)+' bar']];
 if(c&&!lab.spec.rotary&&['piston','rod','crank','valve','housing','chamber'].includes(s.part)){metrics.push(['CYCLE',lab.power.combustion?t('stroke.'+STROKES[c.stroke].name.toLowerCase()):t('phase.off')],['CYL. PRESSURE',cylinderPressure(lab.spec,c.phase,b.cycle).toFixed(1)+' bar']);}
 if(s.part==='turbo')metrics.push(['BOOST',lab.turbo.boost.toFixed(2)+' bar'],['TURBINE',Math.round(lab.turbo.shaftRPM).toLocaleString()+' rpm']);if(s.part==='cooling')metrics.push(['COOLANT',b.coolant.toFixed(0)+'°C']);
 return <section className="componentInspector" aria-label="Component inspector"><div className="componentHeading"><span>{t('inspector.selected')}</span><h3>{name}{s.cylinder?' · '+(lab.engine.rotary?'rotor ':'cylinder ')+s.cylinder:''}</h3><p>{description}</p></div><div className="partChips">{list.map(part=><button key={part} className={s.part===part?'selected':''} aria-pressed={s.part===part} onClick={()=>lab.inspectPart({part,cylinder:['cooling','turbo','flywheel'].includes(part)?null:lab.focus},true)}>{partText(lang,part)[0]}</button>)}</div><div className="consoleMetrics">{metrics.map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div><p className="consoleNote">{t('inspector.note')}</p></section>;
}
export const componentName=(id,lang='en')=>partText(lang,id)[0]||'Component';
