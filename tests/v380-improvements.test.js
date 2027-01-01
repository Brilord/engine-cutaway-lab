import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STORAGE_KEYS,STRINGS,translate,writeUiPref} from '../src/uiPrefs.js';
import {
 CLUSTER_STYLE_IDS,CLUSTER_STYLES,CLUSTER_STORAGE_KEY,DEFAULT_CLUSTER_STYLE,normalizeClusterStyle,nextClusterStyle,
 readClusterStyle,writeClusterStyle,clamp01,rpmRatio,shiftLightState,segmentedRpmBar,ringProgress,polarPoint,arcPath,
 temperatureGauge,boostGauge,oilGauge,pedalLoad,gearTexts,formatRpm,formatSpeed,
} from '../src/clusterStyles.js';

const src=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const styles=()=>['base.css','layout.css','picker.css','controls.css','panels.css','cockpit.css','clusters.css','clusters-styles.css','responsive.css'].map(n=>src('styles/'+n)).join('\n');
const memory=(initial={})=>{const data={...initial};return {data,getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,setItem:(k,v)=>{data[k]=String(v);}};};

test('v3.8 catalogue has eight distinct instrument cluster styles',()=>{
 assert.equal(CLUSTER_STYLE_IDS.length,8);
 assert.equal(new Set(CLUSTER_STYLE_IDS).size,8);
 assert.deepEqual(CLUSTER_STYLE_IDS,['classic','digital-bar','f1-shift','sport-gt','jdm-amber','cyber-neon','minimal','track']);
 assert.equal(CLUSTER_STYLES.length,8);
 assert.equal(DEFAULT_CLUSTER_STYLE,'classic');
 assert.equal(STORAGE_KEYS.cluster,CLUSTER_STORAGE_KEY);
 for(const id of CLUSTER_STYLE_IDS){
  const meta=CLUSTER_STYLES.find(s=>s.id===id);
  assert.ok(meta,'catalogue entry '+id);
  for(const lang of ['en','ko']){
   assert.ok(STRINGS[lang][meta.nameKey]&&STRINGS[lang][meta.nameKey].length>2,lang+' name '+id);
   assert.ok(STRINGS[lang][meta.shortKey]&&STRINGS[lang][meta.shortKey].length>1,lang+' short '+id);
   assert.ok(STRINGS[lang][meta.descKey]&&STRINGS[lang][meta.descKey].length>15,lang+' description '+id);
  }
 }
 assert.equal(translate('ko','cluster.style.f1-shift'),'F1 시프트 라이트');
 assert.equal(translate('en','cluster.style.track'),'Track Telemetry');
 assert.ok(translate('en','cluster.style.sport-gt.desc').toLowerCase().includes('porsche'));
 assert.ok(translate('ko','cluster.style.jdm-amber.desc').includes('JDM'));
 assert.ok(translate('en','app.subtitle').includes('V3.19'));
 assert.ok(translate('ko','app.subtitle').includes('V3.19'));
});

test('v3.8 cluster style selection validates, persists and cycles both ways',()=>{
 assert.equal(normalizeClusterStyle('digital-bar'),'digital-bar');
 assert.equal(normalizeClusterStyle('nope'),'classic');
 assert.equal(normalizeClusterStyle(null),'classic');
 assert.equal(nextClusterStyle('classic'),'digital-bar');
 assert.equal(nextClusterStyle('classic',-1),'track');
 assert.equal(nextClusterStyle('track'),'classic');
 for(let i=0;i<8;i++)assert.equal(nextClusterStyle('classic',i),CLUSTER_STYLE_IDS[i]);
 const store=memory();
 assert.equal(readClusterStyle(store),'classic');
 assert.equal(writeClusterStyle(store,'cyber-neon'),'cyber-neon');
 assert.equal(store.data[STORAGE_KEYS.cluster],'cyber-neon');
 assert.equal(readClusterStyle(store),'cyber-neon');
 assert.equal(writeClusterStyle(store,'bogus'),'classic');
 assert.equal(store.data[STORAGE_KEYS.cluster],'classic');
 writeUiPref(store,'cluster','jdm-amber');assert.equal(readClusterStyle(store),'jdm-amber');
 writeUiPref(store,'cluster','not-a-style');assert.equal(readClusterStyle(store),'classic');
 const broken={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
 assert.equal(readClusterStyle(broken),'classic');
 assert.doesNotThrow(()=>writeClusterStyle(broken,'minimal'));
 assert.equal(readClusterStyle(null),'classic');
});

test('v3.8 gauge math helpers drive the live bars, rings and arches',()=>{
 assert.equal(clamp01(.5),.5);assert.equal(clamp01(-1),0);assert.equal(clamp01(2),1);assert.equal(clamp01(NaN),0);
 assert.equal(rpmRatio(4500,9000),.5);assert.equal(rpmRatio(99999,9000),1);assert.equal(rpmRatio(100,0),0);
 assert.equal(formatRpm(6066.6),'6,067');assert.equal(formatRpm(-3),'0');assert.equal(formatSpeed(52.34),'52.3');assert.equal(formatSpeed(NaN),'0.0');
 // shift lights: green → amber → red → flash at the limiter
 const low=shiftLightState(900,9000,15);assert.equal(low.zone,'off');assert.equal(low.lit,1);assert.equal(low.flash,false);
 const green=shiftLightState(3600,9000,15);assert.equal(green.zone,'green');assert.equal(green.leds[0].zone,'green');
 const amber=shiftLightState(6000,9000,15);assert.equal(amber.zone,'amber');assert.equal(amber.leds[10].zone,'amber');
 const red=shiftLightState(8000,9000,15);assert.equal(red.zone,'red');assert.equal(red.leds[14].zone,'red');
 const flash=shiftLightState(8950,9000,15);assert.equal(flash.zone,'flash');assert.equal(flash.flash,true);assert.equal(flash.lit,14);
 assert.equal(shiftLightState(9000,9000,15).lit,15);
 assert.equal(shiftLightState(4500,9000,15).leds.length,15);
 // segmented RPM bar
 const half=segmentedRpmBar(4500,9000,28);assert.equal(half.lit,14);assert.equal(half.segments.length,28);
 assert.equal(half.segments[0].on,true);assert.equal(half.segments[14].on,false);
 assert.equal(half.segments[half.redStart].zone,'red');assert.equal(half.segments[0].zone,'cool');
 assert.equal(segmentedRpmBar(0,9000,28).lit,0);assert.equal(segmentedRpmBar(9000,9000,28).lit,28);
 // rings, arcs and polar geometry
 const ring=ringProgress(.25,100);assert.ok(Math.abs(ring.circumference-2*Math.PI*100)<1e-9);
 assert.ok(Math.abs(ring.dash+ring.gap-ring.circumference)<1e-9);assert.ok(Math.abs(ring.dash-.25*ring.circumference)<1e-9);
 const zero=ringProgress(-1,100);assert.equal(zero.dash,0);
 const [x0,y0]=polarPoint(100,100,50,0);assert.deepEqual([x0,y0],[100,50]);
 const [x1,y1]=polarPoint(100,100,50,90);assert.ok(Math.abs(x1-150)<1e-9&&Math.abs(y1-100)<1e-9);
 assert.ok(arcPath(100,100,50,-135,135).startsWith('M'));
 // temperature, boost, oil and pedal helpers clamp safely
 const hot=temperatureGauge(118,110);assert.equal(hot.hot,true);assert.equal(temperatureGauge(90,110).hot,false);assert.ok(hot.pct<=1);
 assert.equal(temperatureGauge(NaN,110).temp,0);
 assert.equal(boostGauge(.8,1.0).pct,.8);assert.equal(boostGauge(.5,1).pct,.5);assert.equal(boostGauge(5,1).pct,1);
 assert.equal(boostGauge(-1,1).pct,0);assert.equal(oilGauge(7).pct,1);assert.equal(oilGauge(2).pct,2/7);
 assert.deepEqual(pedalLoad(1.4,-.5),{throttle:1,brake:0});
 // gear texts: drive, manual, reverse, hybrid, stationary bench and shifting
 assert.deepEqual(gearTexts({selector:'D',gear:4}),{vehicle:'D4',cluster:'D4',suffix:'GEAR',secondary:'D4 · GEAR'});
 assert.equal(gearTexts({selector:'D',gear:4,hybrid:true}).vehicle,'D4');
 assert.equal(gearTexts({selector:'M',gear:2}).vehicle,'M2');
 assert.equal(gearTexts({selector:'M',gear:2}).suffix,'MANUAL');
 assert.equal(gearTexts({selector:'R',gear:1}).secondary,'R · REVERSE');
 assert.equal(gearTexts({selector:'D',gear:3,shiftTime:.2}).suffix,'SHIFT');
 assert.equal(gearTexts({selector:'D',gear:1,stationary:true}).cluster,'N');
 assert.equal(gearTexts({selector:'D',gear:1,hybrid:true}).cluster,'D1');
});

test('v3.8 every cluster style renders the shared live test IDs and the picker lists all eight',()=>{
 const cluster=src('InstrumentCluster.jsx'),controls=src('ClusterControls.jsx'),stage=src('EngineStage.jsx'),ctx=src('UiContext.jsx'),css=styles();
 // classic keeps the original analog dials and shared test IDs
 for(const token of ['Gauge','SpeedGauge','data-testid="cluster-gear"','simpleReadout','miniMeters','data-cluster-style="classic"'])assert.ok(cluster.includes(token),'classic cluster keeps '+token);
 // every non-classic full/compact view renders the four shared data-testids
 for(const token of ['data-testid="analog-rpm"','data-testid="vehicle-speed"','data-testid="vehicle-gear"','data-testid="cluster-gear"'])assert.ok(cluster.includes(token),'cluster test id '+token);
 for(const id of CLUSTER_STYLE_IDS.filter(x=>x!=='classic')){
  assert.ok(cluster.includes("'"+id+"'")||cluster.includes(id+':'),'cluster component covers '+id);
  assert.ok(controls.includes("if(id==='"+id+"')")||controls.includes("'"+id+"'"),'preview covers '+id);
  assert.ok(css.includes('data-cluster-style="'+id+'"'),'CSS styles '+id);
 }
 // the picker maps the catalogue (8 visual options with swatch previews) and persists via UiContext
 assert.ok(controls.includes('CLUSTER_STYLES.map')&&controls.includes('<ClusterPreview')&&controls.includes('clusterOption'));
 assert.ok(controls.includes('setClusterStyle(id)')&&controls.includes('clusterStyleNext')&&controls.includes('cycleClusterStyle(1)'));
 assert.ok(ctx.includes('readClusterStyle')&&ctx.includes('writeClusterStyle')&&ctx.includes('cycleClusterStyle'));
 assert.ok(stage.includes('<InstrumentCluster lab={lab} style={clusterStyle}/>')&&stage.includes('<ClusterStyleChip')&&stage.includes('<ClusterPickerDialog'));
 // phone-Simple gets a compact view instead of hiding the chosen cluster; compact vehicle-gear stays accessible but not duplicated
 assert.ok(css.includes('data-cluster-view="compact"')&&css.includes('clusterStyleChip'));
 assert.ok(cluster.includes('const compact=simple&&phone')&&cluster.includes('COMPACT[normalized]'));
 assert.ok(css.includes('clip:rect(0 0 0 0)'));
});

test('v3.8 package version is bumped to 3.10.0',()=>{
 const pkg=JSON.parse(src('../package.json'));
 assert.equal(pkg.version,'3.19.0');
});
