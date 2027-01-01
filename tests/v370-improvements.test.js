import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {statusBadges,statusSummary,shouldStartAudioOnIgnition,quickTips,STRINGS,translate} from '../src/uiPrefs.js';
import {CATALOG,STOCK_VEHICLE_IDS,nextStockVehicleId,compactPowertrainName,vehicleChipName,engineChipName} from '../src/core/data/powertrainCatalog.js';
import {readSrc,readRoot} from './source-reader.js';

const calmState={spec:{coolingType:'liquid',fuel:'Gasoline'},bench:{coolant:90,thermal:{blockTemp:95},knock:.1},power:{combustion:true,fuelCut:false},turbo:{boost:0},vehicle:{brakeFade:0},boostLimit:1.5};
const src=p=>readSrc(p);

test('v3.7 quiet status: normal readings fold into one chip, only problems or active boost surface',()=>{
 const calm=statusSummary(statusBadges(calmState));
 assert.equal(calm.quiet,true);
 assert.equal(calm.visible.length,0);
 assert.equal(calm.problems.length,0);
 assert.equal(calm.all.length,5);
 const hot=statusSummary(statusBadges({...calmState,bench:{coolant:118,thermal:{blockTemp:125},knock:.1}}));
 assert.equal(hot.quiet,false);
 assert.deepEqual(hot.visible.map(b=>b.id),['temp']);
 assert.equal(hot.visible[0].sev,'warn');
 const boosting=statusSummary(statusBadges({...calmState,turbo:{boost:.9}}));
 assert.equal(boosting.quiet,false);
 assert.deepEqual(boosting.visible.map(b=>b.id),['boost']);
 assert.equal(boosting.visible[0].sev,'active');
 const both=statusSummary(statusBadges({...calmState,bench:{coolant:90,thermal:{blockTemp:95},knock:.9},turbo:{boost:.9}}));
 assert.deepEqual(both.visible.map(b=>b.id),['knock','boost']);
 assert.equal(both.problems.length,1);
 assert.equal(both.active.length,1);
 assert.equal(statusSummary().quiet,true);
 assert.equal(statusSummary([]).all.length,0);
});

test('v3.7 ignition starts engine sound unless the user has muted it',()=>{
 assert.equal(shouldStartAudioOnIgnition(),false);
 assert.equal(shouldStartAudioOnIgnition({ignition:false,sound:false,userMuted:false}),false);
 assert.equal(shouldStartAudioOnIgnition({ignition:true,sound:false,userMuted:false}),true);
 assert.equal(shouldStartAudioOnIgnition({ignition:true,sound:true,userMuted:false}),false);
 assert.equal(shouldStartAudioOnIgnition({ignition:true,sound:false,userMuted:true}),false);
});

test('v3.7 one-tap engine quick switch cycles every stock vehicle and wraps',()=>{
 assert.equal(STOCK_VEHICLE_IDS.length,11);
 for(const id of STOCK_VEHICLE_IDS)assert.ok(CATALOG.some(x=>x.key==='vehicle:'+id),'catalog has '+id);
 assert.equal(nextStockVehicleId(null),'elantra-n');
 assert.equal(nextStockVehicleId('unknown'),'elantra-n');
 assert.equal(nextStockVehicleId('elantra-n'),'m340i');
 assert.equal(nextStockVehicleId('chiron'),'prius-le');
 const last=STOCK_VEHICLE_IDS[STOCK_VEHICLE_IDS.length-1];
 assert.equal(nextStockVehicleId(last),STOCK_VEHICLE_IDS[0],'wrap around to first vehicle');
 const seen=new Set();let id=null;for(let i=0;i<11;i++){id=nextStockVehicleId(id);seen.add(id);}
 assert.equal(seen.size,11,'eleven taps visit all eleven vehicles');
});

test('v3.7 bottom engine chip labels stay short',()=>{
 assert.equal(vehicleChipName('gt3-992'),'911 GT3');
 assert.equal(vehicleChipName('elantra-n'),'Elantra N');
 assert.equal(vehicleChipName('chiron'),'Chiron');
 assert.equal(vehicleChipName('mustang-gt'),'Mustang GT');
 assert.equal(compactPowertrainName('Porsche 911 GT3'),'911 GT3');
 assert.equal(compactPowertrainName('2022 Porsche 911 GT3 · PDK (992)'),'911 GT3 · PDK (992)');
 assert.equal(engineChipName({id:'single',name:'Single cylinder'}),'Single cyl');
 assert.equal(engineChipName({id:'v8c',name:'V8 crossplane'}),'V8');
 assert.equal(engineChipName({id:'rotary',name:'Twin-rotor Wankel'}),'Rotary');
 assert.equal(engineChipName({id:'brand-new',name:'New engine'}),'New engine');
});

test('v3.7 UI strings are complete in Korean and English',()=>{
 const keys=['app.subtitle','status.quiet','status.quietAria','status.allAria','status.details','status.popTitle',
  'more.title','more.sub','more.close','more.mode.proSub','more.mode.simpleSub','more.helpSub','more.settingsSub','more.versionNote',
  'engine.chipAria','engine.next','engine.nextAria','gear.chipAria','gear.popoverAria',
  'lab.button','lab.aria','lab.title','lab.sub','lab.close','lab.tabsAria','lab.tab.cutaway','lab.tab.compare','lab.tab.drag','lab.tab.fault','lab.faultDot',
  'cutaway.note','part.title','part.sub','part.close','stage.hint.tap'];
 for(const k of keys){assert.ok(STRINGS.en[k]&&STRINGS.en[k].length>0,'en '+k);assert.ok(STRINGS.ko[k]&&STRINGS.ko[k].length>0,'ko '+k);}
 assert.ok(translate('en','app.subtitle').includes('V4.00'));assert.ok(translate('ko','app.subtitle').includes('V4.00'));
 assert.equal(translate('ko','lab.tab.fault'),'고장');
 assert.equal(translate('ko','lab.tab.cutaway'),'단면');
 assert.equal(translate('ko','status.quiet'),'정상');
 assert.equal(translate('ko','more.title'),'메뉴');
 assert.equal(translate('en','lab.tab.drag'),'Drag race');
 assert.ok(translate('en','engine.chipAria',{name:'911 GT3'}).includes('911 GT3'));
 assert.ok(translate('ko','engine.chipAria',{name:'911 GT3'}).includes('911 GT3'));
});

test('v3.7 quick guide teaches the three core controls',()=>{
 const en=quickTips('en'),ko=quickTips('ko');
 assert.equal(en.length,4);assert.equal(ko.length,4);
 assert.ok(en[0].toLowerCase().includes('chip'),'tip 1 points at the engine chip');
 assert.ok(en[1].toLowerCase().includes('start'),'tip 2 teaches Start + accelerator');
 assert.ok(en[2].includes('Sound'),'tip 3 explains sound with ignition');
 assert.ok(en[3].includes('Lab'),'tip 4 points at the Lab');
 assert.ok(ko[0].includes('차량'));assert.ok(ko[1].includes('시동'));assert.ok(ko[3].includes('실험'));
});

test('v3.7 header and bottom bar keep only the core controls',()=>{
 const wb=src('Workbench.jsx');
 const header=wb.slice(wb.indexOf('<header className="workHeader">'),wb.indexOf('</header>'));
 assert.ok(header.includes('moreButton'),'header has the More menu button');
 for(const legacy of ['compareButton','langToggle','switchEngineButton','helpButton','settingsButton','installButton','soundToggle','modeToggle'])assert.ok(!header.includes(legacy),'header no longer duplicates '+legacy);
 assert.ok(!wb.includes('compareButton'),'old Compare header button removed');
 assert.ok(!wb.includes('langToggle'),'language toggle lives only in the More menu');
 assert.ok(wb.includes('cockpitCore')&&wb.includes('engineChipMain')&&wb.includes('taskIgnition')&&wb.includes('soundToggle')&&wb.includes('labButton'),'core bar holds engine chip, ignition, sound and Lab');
 assert.ok(wb.includes('{!simple&&<div className="mobileModeButtons proModes">'),'workspace tabs appear only in Pro');
 assert.equal((wb.match(/<header/g)||[]).length,1,'single header');
});
test('v3.7 More menu is the one place for mode, guide, language, settings and install',()=>{
 const more=src('MoreDialog.jsx');
 for(const cls of ['modeToggle','helpButton','langToggle','settingsButton','installButton','moreButton'.replace('moreButton','moreVersion')])assert.ok(more.includes(cls),'More menu row '+cls);
 const wb=src('Workbench.jsx');
 assert.ok(wb.includes('<MoreDialog')&&wb.includes('<InstallDialog')&&wb.includes('<LabDialog')&&wb.includes('<PartSheet'),'dialogs are mounted at the top level');
 assert.ok(!wb.includes('HeaderToggles'),'duplicate header toggles removed');
});
test('v3.7 Simple mode folds badges, fault chip, cutaway tools and fuel metric away',()=>{
 const stage=src('EngineStage.jsx');
 assert.ok(stage.includes('<StatusBadges lab={lab}/>')&&stage.includes('<FaultBadge lab={lab} onOpen={onFault}/>'),'cluster foot uses quiet status + fault chip');
 assert.ok(stage.includes('{!simple&&<button className="fuelMetric"'),'fuel metric only in Pro');
 assert.ok(stage.includes('{!simple&&<div className="stageTools">'),'floating view tools only in Pro');
 assert.ok(stage.includes('{!simple&&lab.inspection&&<div className="partTag">'),'Part tag only in Pro; Simple opens the component sheet');
 assert.ok(stage.includes("sceneHint simpleHint"),'Simple keeps one small hint line');
 const fault=src('FaultDiagnostics.jsx');
 assert.ok(fault.includes('if(d.count===0&&!d.limpActive)return null;'),'fault chip hidden while healthy');
 const widgets=src('UiWidgets.jsx');
 assert.ok(widgets.includes('statusSummary(badges)')&&widgets.includes('statusQuiet')&&widgets.includes('statusPop'),'status strip uses the quiet summary');
 const lab=src('LabDialog.jsx');
 for(const id of ['ComparePanel','DragRacePanel','FaultPanel','ComponentInspector'])assert.ok(lab.includes(id),'Lab tab renders '+id);
 assert.ok(lab.includes("LAB_TABS=['cutaway','tuning','compare','drag','fault']"),'five Lab tabs');
});
test('v3.7 Showroom opens on stock vehicles and the Lab sits as a mobile bottom sheet',()=>{
 const showroom=src('Showroom.jsx');
 assert.ok(showroom.includes("setCategory('vehicles');if(results.current)results.current.scrollTop=0;},[session])"),'picker opens on vehicles');
 const css=['base.css','layout.css','picker.css','controls.css','panels.css','cockpit.css','clusters.css','clusters-styles.css','responsive.css'].map(n=>src('styles/'+n)).join('\n');
 assert.ok(css.includes('.statusQuiet'),'quiet status styles');
 assert.ok(css.includes('border-radius:16px 16px 0 0'),'bottom-sheet dialogs on phones');
 assert.ok(css.includes('.engineChipNext{flex:0 0 42px}'),'44px quick-switch target');
 assert.ok(css.includes('.workbench[data-mode=pro] .mobileModeButtons'),'Pro workspace tabs on phones');
});
