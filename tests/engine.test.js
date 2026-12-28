import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES,cylinders,cylinderState,pistonHeight,pulsesPerSecond,R,L,TAU,CYCLE} from '../src/core/engine/engine.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
test('single at 3000 rpm matches 25 combustion pulses per second',()=>close(pulsesPerSecond(3000,1),25));
test('all layouts contain each cylinder once and fire uniformly over 720 degrees',()=>{for(const e of ENGINES){const cs=cylinders(e);assert.equal(new Set(e.order).size,cs.length);const phases=cs.map(c=>c.firing).sort((a,b)=>a-b);phases.forEach((phase,i)=>close(phase,CYCLE*i/cs.length));for(const c of cs){const st=cylinderState(c.firing,c);assert.equal(st.stroke,0);close(st.y,L+R);}}});
test('slider crank preserves the connecting rod length throughout a revolution',()=>{for(let i=0;i<360;i++){const t=i*Math.PI/180;const y=pistonHeight(t);close(Math.hypot(y-R*Math.cos(t),R*Math.sin(t)),L);}});
test('four strokes advance in order and repeat after 720 degrees',()=>{const c=cylinders(ENGINES[0])[0];for(let i=0;i<4;i++)assert.equal(cylinderState((i+.5)*Math.PI,c).stroke,i);close(cylinderState(.5,c).y,cylinderState(CYCLE+.5,c).y);});
test('V8 cylinder pairs share a crank pin direction; flat-plane has two directions, crossplane four',()=>{for(const id of ['v8c','v8f']){const e=ENGINES.find(e=>e.id===id),cs=cylinders(e);const angles=[];for(let i=0;i<cs.length;i+=2){const a=cs[i].angle-cs[i].firing,b=cs[i+1].angle-cs[i+1].firing;close(Math.cos(a),Math.cos(b));close(Math.sin(a),Math.sin(b));angles.push(Math.round((((a%TAU)+TAU)%TAU)*180/Math.PI)%360);}assert.equal(new Set(angles).size,id==='v8c'?4:2);}});
