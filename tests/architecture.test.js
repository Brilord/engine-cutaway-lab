import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const modules=['physicsMath.js','engineOperatingProfiles.js','cooling.js','vehicleProfiles.js','vehicleCalibration.js','stockFuel.js','combustion.js','traction.js','hybridPresets.js','transmission.js','transmissionPresets.js','longitudinal.js','vehicle.js','engineDynamics.js','hybrid.js','power.js','engine.js','consumption.js','turbo.js','bench.js','simulation.js','faults.js','compare.js','powertrainCatalog.js','drag.js','vehicleBenchmark.js'];
const graph=new Map();
for(const name of modules){
 const source=readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
 const deps=[...source.matchAll(/from\s+['"](.+?)['"]/g)].map(m=>m[1].replace(/^\.\//,''));
 graph.set(name,deps);
}
test('physics modules depend only on physics, not React, DOM, audio or rendering',()=>{
 for(const [name,deps] of graph){for(const dep of deps)assert.ok(graph.has(dep),name+' depends on '+dep);}
});
test('physics dependency graph is acyclic',()=>{
 const done=new Set(),active=new Set();
 function visit(name){if(done.has(name))return;assert.ok(!active.has(name),'circular dependency at '+name);active.add(name);for(const dep of graph.get(name)||[])visit(dep);active.delete(name);done.add(name);}
 for(const name of graph.keys())visit(name);
});
test('entry point remains a thin composition layer',()=>{const source=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');assert.ok(source.length<2500);assert.ok(!source.includes('setInterval'));assert.ok(!source.includes('advancePower'));});
