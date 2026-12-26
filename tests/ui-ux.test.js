import test from 'node:test';
import assert from 'node:assert/strict';
import {LANGS,VIEW_MODES,STORAGE_KEYS,normalizeMode,normalizeLang,detectLanguage,readUiPrefs,writeUiPref,STRINGS,TERMS,termInfo,translate,statusBadges,quickTips} from '../src/uiPrefs.js';

const memory=(initial={})=>{const data={...initial};return {data,getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,setItem:(k,v)=>{data[k]=String(v);}};};

test('Simple mode and browser language are the defaults',()=>{
 const prefs=readUiPrefs(memory(),'en-US');
 assert.deepEqual(prefs,{mode:'simple',lang:'en',tipsDismissed:false});
 assert.equal(readUiPrefs(memory(),'ko-KR').lang,'ko');
 assert.equal(readUiPrefs(memory(),'fr-FR').lang,'en');
 assert.equal(readUiPrefs(null,'ko-KR').lang,'ko');
 assert.deepEqual(VIEW_MODES,['simple','pro']);
 assert.deepEqual(LANGS,['en','ko']);
});

test('Stored preferences are respected and invalid values are sanitised',()=>{
 const store=memory({[STORAGE_KEYS.mode]:'pro',[STORAGE_KEYS.lang]:'ko',[STORAGE_KEYS.tips]:'dismissed'});
 assert.deepEqual(readUiPrefs(store,'en-US'),{mode:'pro',lang:'ko',tipsDismissed:true});
 const bad=memory({[STORAGE_KEYS.mode]:'turbo',[STORAGE_KEYS.lang]:'xx'});
 assert.deepEqual(readUiPrefs(bad,'ko-KR'),{mode:'simple',lang:'ko',tipsDismissed:false});
 const broken={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
 assert.deepEqual(readUiPrefs(broken,'en-US'),{mode:'simple',lang:'en',tipsDismissed:false});
 assert.doesNotThrow(()=>writeUiPref(broken,'mode','pro'));
 assert.equal(normalizeMode('pro'),'pro');
 assert.equal(normalizeMode(undefined),'simple');
 assert.equal(normalizeLang('ko'),'ko');
 assert.equal(normalizeLang('de'),'en');
 assert.equal(detectLanguage('KO_kr'),'ko');
});

test('writeUiPref persists mode, language and tips without touching other storage',()=>{
 const store=memory({other:'1'});
 writeUiPref(store,'mode','pro');writeUiPref(store,'lang','ko');writeUiPref(store,'tips','dismissed');writeUiPref(store,'unknown','x');
 assert.equal(store.data['other'],'1');
 assert.equal(store.data[STORAGE_KEYS.mode],'pro');
 assert.equal(store.data[STORAGE_KEYS.lang],'ko');
 assert.equal(store.data[STORAGE_KEYS.tips],'dismissed');
 assert.equal(readUiPrefs(store,'en-US').tipsDismissed,true);
 writeUiPref(store,'tips','shown');
 assert.equal(readUiPrefs(store,'en-US').tipsDismissed,false);
});

test('English and Korean dictionaries cover exactly the same keys',()=>{
 const en=Object.keys(STRINGS.en).sort(),ko=Object.keys(STRINGS.ko).sort();
 assert.deepEqual(ko,en);
 for(const key of en){assert.ok(STRINGS.en[key].length>0,'empty en '+key);assert.ok(STRINGS.ko[key].length>0,'empty ko '+key);}
 assert.equal(translate('en','mode.toPro'),'Pro mode');
 assert.equal(translate('ko','mode.toPro'),'전문가 보기');
 assert.equal(translate('ko','tips.title'),'빠른 시작');
});

test('translate interpolates parameters and falls back safely',()=>{
 assert.equal(translate('en','picker.selectVehicle',{name:'Chiron'}),'Select Chiron');
 assert.equal(translate('ko','picker.matches',{n:7}),'7개');
 assert.equal(translate('en','eng.stockInduction',{type:'single',limit:'1.20'}),'Stock induction · single · modeled boost limit 1.20 bar.');
 assert.equal(translate('en','missing.key'),'missing.key');
 const table=structuredClone(STRINGS);table.ko={...table.ko,'only.en':'ko'};STRINGS.ko['__missing_test__']=undefined;
 assert.equal(translate('ko','__missing_test__'),'__missing_test__');
 delete STRINGS.ko['__missing_test__'];
 assert.equal(translate('xx','mode.toPro'),'Pro mode');
});

test('Plain-language glossary explains the engineering jargon in both languages',()=>{
 for(const key of ['bsfc','manifold','afr','knock','fade','converter','misfire','bmep','fuelcut','boost','torque','redline','thermal']){
  assert.ok(TERMS[key],'term '+key);
  for(const lang of LANGS){const info=termInfo(lang,key);assert.ok(info.term.length>0);assert.ok(info.short.length>15,'short explanation for '+key+' '+lang);assert.equal(info.key,key);}
 }
 assert.ok(/BSFC/.test(termInfo('en','bsfc').term));
 assert.ok(termInfo('ko','fade').short.includes('브레이크'));
 assert.equal(termInfo('en','nope').key,'torque');
 assert.equal(termInfo('fr','knock').term,TERMS.knock.en[0]);
});

test('Quick tips are four one-line items in each language',()=>{
 for(const lang of LANGS){const tips=quickTips(lang);assert.equal(tips.length,4);for(const tip of tips)assert.ok(tip.length>8,'tip '+lang);}
 assert.ok(quickTips('ko')[0].includes('차량'));
 assert.ok(quickTips('en')[2].includes('Sound'));
});

test('Status badges summarise temperature, knock, fuel cut, brake fade and boost',()=>{
 const base={spec:{coolingType:'liquid',fuel:'Gasoline'},bench:{coolant:90,thermal:{blockTemp:95},knock:.1},power:{combustion:true,fuelCut:false},turbo:{boost:0},vehicle:{brakeFade:0,brakeTemp:80},boostLimit:1.5};
 const calm=statusBadges(base);
 assert.deepEqual(calm.map(b=>b.id),['temp','knock','fuelCut','brakeFade','boost']);
 assert.equal(calm[0].sev,'ok');assert.equal(calm[0].statusKey,'badge.temp.ok');assert.equal(calm[0].value,'90°C');
 assert.equal(calm[1].sev,'ok');assert.equal(calm[1].statusKey,'badge.knock.low');
 assert.equal(calm[2].sev,'ok');assert.equal(calm[2].statusKey,'badge.fuelCut.flow');
 assert.equal(calm[3].sev,'ok');assert.equal(calm[3].statusKey,'badge.fade.ok');
 assert.equal(calm[4].sev,'idle');assert.equal(calm[4].statusKey,'badge.boost.idle');
 for(const b of calm){assert.ok(b.pct>=0&&b.pct<=1);assert.ok(TERMS[b.term]);}
});

test('Status badges escalate to caution and danger at physical thresholds',()=>{
 const make=over=>statusBadges({spec:{coolingType:'liquid',fuel:'Gasoline'},bench:{coolant:90,thermal:{blockTemp:95},knock:.1},power:{combustion:true,fuelCut:false},turbo:{boost:0},vehicle:{brakeFade:0},boostLimit:1,...over});
 assert.equal(make({bench:{coolant:114,thermal:{blockTemp:120},knock:.1}})[0].sev,'warn');
 assert.equal(make({bench:{coolant:114,thermal:{blockTemp:120},knock:.1}})[0].statusKey,'badge.temp.hot');
 assert.equal(make({bench:{coolant:130,thermal:{blockTemp:140},knock:.1}})[0].sev,'danger');
 assert.equal(make({bench:{coolant:90,thermal:{blockTemp:95,shutdown:true},knock:.1}})[0].statusKey,'badge.temp.shutdown');
 const air=make({spec:{coolingType:'air',fuel:'Gasoline'},bench:{coolant:170,thermal:{blockTemp:171},knock:.1}});
 assert.equal(air[0].sev,'ok','air-cooled engine is fine at liquid-coolant temperatures');
 assert.equal(make({spec:{coolingType:'air',fuel:'Gasoline'},bench:{coolant:170,thermal:{blockTemp:185},knock:.1}})[0].sev,'warn');
 assert.equal(make({bench:{coolant:90,thermal:{blockTemp:95},knock:.6}})[1].sev,'warn');
 assert.equal(make({bench:{coolant:90,thermal:{blockTemp:95},knock:.9}})[1].sev,'danger');
 assert.equal(make({power:{combustion:false,fuelCut:true}})[2].sev,'warn');
 assert.equal(make({power:{combustion:false,fuelCut:true}})[2].statusKey,'badge.fuelCut.cut');
 assert.equal(make({vehicle:{brakeFade:.3}})[3].sev,'warn');
 assert.equal(make({vehicle:{brakeFade:.7}})[3].sev,'danger');
 assert.equal(make({turbo:{boost:.6}})[4].sev,'active');
 assert.equal(make({turbo:{boost:.6}})[4].statusKey,'badge.boost.spool');
 assert.equal(make({turbo:{boost:1.4}})[4].statusKey,'badge.boost.high');
});

test('Status badges handle diesel, rotary, missing and non-finite telemetry',()=>{
 const diesel=statusBadges({spec:{coolingType:'liquid',fuel:'Diesel'},bench:{coolant:90,knock:.9},power:{},turbo:{},vehicle:{},boostLimit:0});
 assert.equal(diesel[1].sev,'na');assert.equal(diesel[1].statusKey,'badge.knock.na');
 const rotary=statusBadges({spec:{coolingType:'liquid',fuel:'Gasoline',rotary:true},bench:{coolant:90,knock:.9},power:{},turbo:{},vehicle:{}});
 assert.equal(rotary[1].sev,'na');
 const bad=statusBadges({spec:{coolingType:'liquid'},bench:{coolant:NaN,knock:NaN},power:{},turbo:{boost:NaN},vehicle:{brakeFade:NaN},boostLimit:NaN});
 for(const b of bad){assert.ok(Number.isFinite(b.pct));assert.ok(b.pct>=0&&b.pct<=1);}
 assert.ok(bad.every(b=>typeof b.statusKey==='string'));
 const empty=statusBadges();
 assert.equal(empty.length,5);
});
