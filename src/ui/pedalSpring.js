// v4.2.0 spring-damper return physics for the tactile accelerator / clutch pedals (pure).
// A pressed pedal that is released eases back like a real return spring: an under-damped
// spring pulls position to 0 with velocity damping, so it snaps off quickly and settles
// smoothly without a linear jump. Direct finger dragging targets a position instantly.
export const PEDAL_SPRING=Object.freeze({
 stiffness:170,   // 1/s²  spring return rate
 damping:22,      // 1/s   viscous damping (near-critical: quick, no bounce)
 maxStepMs:40,    // integration cap so a stalled frame cannot overshoot
 deadZone:.004,   // stop when close enough to rest
 maxVelocity:18,  // 1/s   cap so the return never snaps discontinuously
});
// One integration step. state = {value, velocity}; target = where the spring pulls to.
export function springStep(state,dtMs,{target=0,stiffness=PEDAL_SPRING.stiffness,damping=PEDAL_SPRING.damping}={}){
 const v=Math.max(0,Math.min(1,Number(state?.value)||0)),vel=Number(state?.velocity)||0;
 const dt=Math.max(0,Math.min(PEDAL_SPRING.maxStepMs,Number(dtMs)||0))/1000;
 if(dt<=0)return {value:v,velocity:vel};
 const accel=-stiffness*(v-target)-damping*vel;
 let nextVel=Math.max(-PEDAL_SPRING.maxVelocity,Math.min(PEDAL_SPRING.maxVelocity,vel+accel*dt));
 let nextValue=v+nextVel*dt;
 if(nextValue<=0&&target<=0){nextValue=0;nextVel=0;}
 else if(nextValue>=1&&target>=1){nextValue=1;nextVel=0;}
 else nextValue=Math.max(0,Math.min(1,nextValue));
 if(Math.abs(nextValue-target)<PEDAL_SPRING.deadZone&&Math.abs(nextVel)<.08){return {value:target,velocity:0};}
 return {value:nextValue,velocity:nextVel};
}
// Integrate a whole release over duration ms with fixed 16 ms frames (deterministic for tests/UI).
export function simulateRelease(from,ms=600,frameMs=16,params={}){
 let st={value:Math.max(0,Math.min(1,Number(from)||0)),velocity:0};const trace=[st.value];
 for(let t=0;t<ms;t+=frameMs){st=springStep(st,frameMs,params);trace.push(st.value);}
 return {value:st.value,velocity:st.velocity,trace};
}
// Snap a dragged finger position (0..1) onto a spring state without carrying old momentum.
export function dragTarget(value){const v=Math.max(0,Math.min(1,Number(value)||0));return {value:v,velocity:0};}
