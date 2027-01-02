import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,CATALOG_BY_KEY,searchCatalog,recentPowertrainKeys} from '../src/core/data/powertrainCatalog.js';
test('picker includes every stock vehicle and all 31 generic engines exactly once',()=>{
 assert.equal(CATALOG.length,47);assert.equal(CATALOG_BY_KEY.size,47);
 assert.equal(searchCatalog('','engines').length,36);assert.equal(searchCatalog('','vehicles').length,11);
 const families=['Inline / single','V / W','Boxer','Hybrid','Rotary','Two-stroke','Heavy duty','Radial'];
 assert.equal(families.flatMap(f=>searchCatalog('','engines',f)).length,36);
});
test('search accepts names, numeric shorthand, layouts and fuel across both types',()=>{
 for(const [query,key] of [['chiron','vehicle:chiron'],['V8','engine:v8c'],['v 8','engine:v8f'],['flat 6','engine:boxer6'],['inline 4','engine:i4'],['diesel','engine:diesel6'],['radial','engine:radial9'],['wankel','engine:rotary'],['M340i','vehicle:m340i'],['GT3','vehicle:gt3-992'],['G70','vehicle:g70-33t'],['tesla','vehicle:tesla-m3p'],['plaid','vehicle:tesla-ms-plaid'],['electric','vehicle:tesla-m3p']]){
  assert.ok(searchCatalog(query).some(x=>x.key===key),query+' should find '+key);
 }
 assert.equal(searchCatalog('no-such-engine').length,0);
 assert.equal(searchCatalog('chiron','engines').length,0);
});
test('recent selections are unique, validated, capped and tolerate corrupt storage',()=>{
 assert.deepEqual(recentPowertrainKeys(null),[]);
 assert.deepEqual(recentPowertrainKeys(['missing','engine:i4','engine:i4','vehicle:chiron','engine:radial9','engine:w16','engine:v12']),['engine:i4','vehicle:chiron','engine:radial9','engine:w16']);
});
