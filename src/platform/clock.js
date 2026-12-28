// 모듈: platform/clock — 책임: 고정 스텝 시뮬레이션 시계(렌더/타이머 지터와 적분 분리). 의존: DOM 타이머. 테스트: tests/physics-audit.test.js
export const FIXED_STEP=.01;
export function advanceClock(carry,elapsed,step=FIXED_STEP){
 const total=Math.max(0,carry)+Math.max(0,Math.min(.25,elapsed));
 const ticks=Math.floor((total+1e-10)/step);
 return {ticks,carry:Math.max(0,total-ticks*step)};
}
export function startSimulationClock({getConfig,getState,setState,onTick,onSuspend,step}){
 let last=performance.now(),carry=0;
 const timer=setInterval(()=>{
  const now=performance.now(),elapsed=(now-last)/1000;last=now;
  const c=getConfig();
  if(document.hidden||c.paused){carry=0;return;}
  const clock=advanceClock(carry,elapsed);carry=clock.carry;
  if(clock.ticks===0)return;
  let s=getState();for(let i=0;i<clock.ticks;i++)s=step(s,c,FIXED_STEP);
  setState(s);onTick(s,c,clock.ticks*FIXED_STEP,now);
 },25);
 function visibility(){last=performance.now();carry=0;if(document.hidden)onSuspend();}
 document.addEventListener('visibilitychange',visibility);
 return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);};
}
