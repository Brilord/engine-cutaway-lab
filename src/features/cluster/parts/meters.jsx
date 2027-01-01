// Module: features/cluster/parts — shared mini meters used by several cluster styles.
import React from 'react';
import {clamp01} from '../clusterMath.js';
export function Bar({label,value,unit,pct,color='#85cdb4',hot=false,className=''}){
 return <div className={'clBar '+className+(hot?' hot':'')}>
  <span><small>{label}</small><b>{value}<em>{unit}</em></b></span>
  <i><em style={{width:Math.round(clamp01(pct)*100)+'%',background:hot?'#ff7668':color}}/></i>
 </div>;
}
export function LedDots({leds,flash,compact=false}){
 return <div className={'f1Leds'+(flash?' flash':'')+(compact?' compactLeds':'')} aria-hidden="true">{leds.map((l,i)=><i key={i} className={(l.on?'on ':'')+l.zone}/>)}</div>;
}

