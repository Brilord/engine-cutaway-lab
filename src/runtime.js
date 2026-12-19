// Fixed-step clock; rendering and browser timer jitter do not change integration size.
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
export function bindDrivingKeys({getConfig,accelerate,brake,releaseThrottle,releaseBrake,releaseAll}){
 const typing=e=>e.target?.closest?.('input,button,select,textarea,[contenteditable]');
 function down(e){
  if(e.repeat||typing(e)||document.querySelector('dialog[open]'))return;
  const c=getConfig();if(c.paused)return;
  if(e.code==='Space'||e.code==='ArrowUp'){e.preventDefault();if(c.ignition&&c.brake<.02)accelerate(1);}
  else if(e.code==='ArrowDown'||e.code==='KeyB'){e.preventDefault();brake(1);}
 }
 function up(e){if(['Space','ArrowUp'].includes(e.code))releaseThrottle();if(['ArrowDown','KeyB'].includes(e.code))releaseBrake();}
 window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',releaseAll);
 return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',releaseAll);};
}
