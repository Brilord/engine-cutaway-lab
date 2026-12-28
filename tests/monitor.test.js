import test from 'node:test';import assert from 'node:assert/strict';import {addSample,plotPoints,SAMPLE_LIMIT} from '../src/core/sim/monitor.js';
test('monitor keeps a bounded sample history',()=>{let h=[];for(let i=0;i<90;i++)h=addSample(h,{rpm:i},{fuelLph:1,oxygenKgph:2},.5,i*.5);assert.equal(h.length,SAMPLE_LIMIT);assert.equal(h[0].rpm,30);assert.equal(h.at(-1).rpm,89);});
test('plot stays within bounds and handles no samples',()=>{assert.equal(plotPoints([],'rpm',0),'');const h=addSample([],{rpm:9000},{},1,1);assert.equal(plotPoints(h,'rpm',6000),'300.0,0.0');});
