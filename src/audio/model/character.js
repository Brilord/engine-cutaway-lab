// 모듈: audio/model/character — 책임: 배기 튜닝 프리셋·기종 캐릭터·공간/부스트 설정(순수). 의존: core, audio/model/firing.
import {clamp} from '../../core/math/physicsMath.js';
import {finite} from './firing.js';

// Exhaust tuning presets (v3.5.0): pure parameter layers over the physics model.
// level: exhaust/rumble loudness, cutoff: brightness, pop: pop & bang map, drive: saturation.
export const EXHAUST_PRESETS={
 stock:{level:1,cutoff:1,pop:1,drive:1,noise:1},
 sport:{level:1.18,cutoff:1.16,pop:1.5,drive:1.15,noise:1.1},
 track:{level:1.42,cutoff:1.34,pop:2.2,drive:1.3,noise:1.25},
};
export const EXHAUST_TUNING_DEFAULTS=Object.freeze({preset:'stock',popIntensity:.35,balance:.5});
// Returns bounded multipliers only; unknown presets fall back to stock and non-finite input is sanitised.
export function exhaustTuning(input={}){
 const preset=EXHAUST_PRESETS[input.preset]?input.preset:'stock',base=EXHAUST_PRESETS[preset];
 const popIntensity=clamp(finite(input.popIntensity,EXHAUST_TUNING_DEFAULTS.popIntensity),0,1);
 const balance=clamp(finite(input.balance,EXHAUST_TUNING_DEFAULTS.balance),0,1);
 const exhaustScale=base.level*(.7+.6*balance);
 const mechScale=(1.3-.6*balance)*base.noise;
 const cutoffScale=base.cutoff*(.9+.2*balance);
 const popScale=popIntensity<=0?0:base.pop*popIntensity;
 const popRateScale=popIntensity<=0?0:.5+.5*base.pop*popIntensity;
 const drive=base.drive*(1+.25*(popIntensity-EXHAUST_TUNING_DEFAULTS.popIntensity));
 return {preset,popIntensity:+popIntensity.toFixed(3),balance:+balance.toFixed(3),exhaustScale:+exhaustScale.toFixed(4),mechScale:+mechScale.toFixed(4),cutoffScale:+cutoffScale.toFixed(4),popScale:+popScale.toFixed(4),popRateScale:+popRateScale.toFixed(4),drive:+drive.toFixed(3)};
}
// ===== v3.11.0 rich exhaust engine: pulse asymmetry, tailpipe reflection, per-cylinder lope, =====
// vehicle-specific exhaust character, overrun rumble/burbles, procedural room space and loudness boost.
// Character multipliers: 1.0 is the neutral architecture baseline; >1 emphasises that band/behaviour.
const CHARACTER_BASE={label:{en:'Exhaust · balanced',ko:'배기 · 밸런스'},lowBody:1,midBass:1,growl:1,howl:1,brightness:1,popBoost:1,overrun:1,burble:1,crackle:1,reflection:.2,rumble:1,lowThrob:.08,attack:1,quirky:.03};
const CHAR_DEFS={
 'elantra-n':{label:{en:'I4 turbo · crackle & bang',ko:'I4 터보 · 크래클 팝앤뱅'},lowBody:.98,midBass:1.02,growl:1.18,howl:1.24,brightness:1.10,popBoost:1.55,overrun:1.18,burble:1.45,crackle:1.6,reflection:.18,lowThrob:.10,attack:1.12,quirky:.065},
 'm340i':{label:{en:'I6 turbo · smooth metallic howl',ko:'I6 터보 · 매끄러운 메탈릭 하울'},lowBody:.94,midBass:1.04,growl:1.14,howl:1.36,brightness:1.06,popBoost:.72,overrun:1.0,burble:.68,crackle:.7,reflection:.26,lowThrob:.06,attack:1.0,quirky:.025},
 'mustang-gt':{label:{en:'V8 crossplane · deep rumble & burble',ko:'V8 크로스플레인 · 묵직한 럼블·버블링'},lowBody:1.46,midBass:1.30,growl:1.12,howl:.86,brightness:.92,popBoost:.96,overrun:1.3,burble:1.5,crackle:1.05,reflection:.22,lowThrob:.22,attack:1.05,quirky:.04},
 'chiron':{label:{en:'W16 quad-turbo · colossal low + wastegate',ko:'W16 쿼드터보 · 묵직한 저음·웨스트게이트'},lowBody:1.62,midBass:1.22,growl:1.02,howl:.84,brightness:.86,popBoost:.8,overrun:1.12,burble:.95,crackle:.85,reflection:.30,lowThrob:.26,attack:1.15,quirky:.02},
 'gt3-992':{label:{en:'Flat-6 NA · 9,000 rpm scream',ko:'플랫6 NA · 9,000 rpm 스크림'},lowBody:.86,midBass:.94,growl:1.16,howl:1.62,brightness:1.28,popBoost:.8,overrun:1.24,burble:.86,crackle:.8,reflection:.16,lowThrob:.05,attack:.88,quirky:.03},
 'g70-33t':{label:{en:'V6 twin-turbo · mid-heavy growl',ko:'V6 트윈터보 · 중역 그로울'},lowBody:1.12,midBass:1.16,growl:1.08,howl:1.0,brightness:.98,popBoost:.86,overrun:1.0,burble:.92,crackle:.95,reflection:.24,lowThrob:.14,attack:1.05,quirky:.03},
 'prius-le':{label:{en:'Hybrid · quiet stock',ko:'하이브리드 · 조용한 순정'},lowBody:.68,midBass:.78,growl:.64,howl:.58,brightness:.84,popBoost:0,overrun:.55,burble:.2,crackle:.15,reflection:.1,lowThrob:.03,attack:1.1,quirky:.015},
 'i4':{label:{en:'I4 · even-fire growl',ko:'I4 · 균등 점화 그로울'},lowBody:.96,midBass:1.02,growl:1.02,howl:1.04,brightness:1.02,reflection:.18,lowThrob:.09,quirky:.045},
 'i6':{label:{en:'I6 · smooth howl',ko:'I6 · 부드러운 하울'},lowBody:.94,midBass:1.04,growl:1.12,howl:1.26,brightness:1.08,reflection:.24,lowThrob:.06,quirky:.025},
 'v8c':{label:{en:'V8 crossplane · rumble',ko:'V8 크로스플레인 · 럼블'},lowBody:1.4,midBass:1.26,growl:1.10,howl:.9,brightness:.94,reflection:.22,lowThrob:.2,quirky:.04},
 'v8f':{label:{en:'V8 flat-plane · sharp howl',ko:'V8 플랫플레인 · 날카로운 하울'},lowBody:.95,midBass:1.02,growl:1.18,howl:1.42,brightness:1.18,reflection:.16,lowThrob:.07,quirky:.02},
 'v6':{label:{en:'V6 · broad growl',ko:'V6 · 넓은 그로울'},lowBody:1.1,midBass:1.12,growl:1.04,howl:.98,brightness:.98,reflection:.22,lowThrob:.14,quirky:.03},
 'boxer6':{label:{en:'Flat-6 · high-rev scream',ko:'플랫6 · 고회전 스크림'},lowBody:.88,midBass:.95,growl:1.16,howl:1.55,brightness:1.24,reflection:.16,lowThrob:.06,quirky:.03},
 'flat6':{label:{en:'Boxer Flat-6 · burble & 9,000 rpm scream',ko:'박서 플랫6 · 버블 & 9,000 rpm 스크림'},lowBody:1.02,midBass:1.08,growl:1.2,howl:1.58,brightness:1.24,popBoost:.95,overrun:1.32,burble:1.42,crackle:1.0,reflection:.17,lowThrob:.17,attack:.9,quirky:.055},
 'boxer4':{label:{en:'Flat-4 · burble',ko:'플랫4 · 버블'},lowBody:1.05,midBass:1.02,growl:1.06,howl:1.0,brightness:1.0,reflection:.18,lowThrob:.12,quirky:.05},
 'w16':{label:{en:'W16 · colossal low',ko:'W16 · 거대한 저음'},lowBody:1.55,midBass:1.2,growl:1.02,howl:.84,brightness:.88,reflection:.3,lowThrob:.24,quirky:.02},
 'diesel':{label:{en:'Diesel · heavy clatter',ko:'디젤 · 묵직한 클랫터'},lowBody:1.25,midBass:1.08,growl:.92,howl:.75,brightness:.88,reflection:.16,lowThrob:.18,quirky:.02},
 'rotary':{label:{en:'Rotary · buzzing rasp',ko:'로터리 · 링잉 라스프'},lowBody:.9,midBass:1.0,growl:1.2,howl:1.3,brightness:1.15,reflection:.14,lowThrob:.07,quirky:.015},
 // v3.19.0: high-rev naturally aspirated V12 (6th/12th-order harmonic sheen) and the turbo twin-rotor FD3X character.
 'v12':{label:{en:'V12 NA · high-rev harmonic sheen',ko:'V12 NA · 고회전 하모닉 쉰'},lowBody:.98,midBass:1.04,growl:1.24,howl:1.55,brightness:1.25,popBoost:.78,overrun:1.18,burble:.8,crackle:.78,reflection:.2,lowThrob:.07,attack:.92,quirky:.02},
 'ferrari-812':{label:{en:'V12 NA · 8,500 rpm harmonic howl',ko:'V12 NA · 8,500 rpm 하모닉 하울'},lowBody:.96,midBass:1.02,growl:1.22,howl:1.68,brightness:1.3,popBoost:.85,overrun:1.2,burble:.85,crackle:.9,reflection:.19,lowThrob:.06,attack:.86,quirky:.018},
 'rx7-fd':{label:{en:'13B twin-rotor turbo · wing & brap',ko:'13B 트윈로터 터보 · 윙·브라프'},lowBody:.92,midBass:1.02,growl:1.26,howl:1.38,brightness:1.18,popBoost:1.3,overrun:1.15,burble:1.3,crackle:1.35,reflection:.15,lowThrob:.09,attack:1.02,quirky:.05},
 'twoStroke':{label:{en:'Two-stroke · tinny ring',ko:'2행정 · 얇은 링'},lowBody:.8,midBass:.92,growl:1.12,howl:1.2,brightness:1.15,reflection:.12,lowThrob:.05,quirky:.02},
 'hybrid':{label:{en:'Hybrid · quiet stock',ko:'하이브리드 · 조용한 순정'},lowBody:.68,midBass:.78,growl:.64,howl:.58,brightness:.84,popBoost:0,overrun:.55,burble:.2,crackle:.15,reflection:.1,lowThrob:.03,attack:1.1,quirky:.015},
 // v4.1.0 motorsport characters: 2000s F1 V10 scream, F1 V6 turbo hybrid, liter superbike I4, V-twin thump, CP3 triple howl.
 'f1_v10':{label:{en:'F1 V10 · 19,000 rpm scream',ko:'F1 V10 · 19,000 rpm 스크림'},lowBody:.84,midBass:.9,growl:1.18,howl:1.92,brightness:1.34,popBoost:.55,overrun:1.3,burble:.7,crackle:.8,reflection:.12,lowThrob:.04,attack:.72,quirky:.018},
 'f1_v6t':{label:{en:'F1 V6 turbo hybrid · turbo whistle & scream',ko:'F1 V6 터보 하이브리드 · 터보 휘슬·스크림'},lowBody:.9,midBass:.94,growl:1.12,howl:1.72,brightness:1.28,popBoost:.5,overrun:1.15,burble:.55,crackle:.7,reflection:.14,lowThrob:.05,attack:.78,quirky:.02},
 'bike_i4':{label:{en:'Superbike I4 · 14,500 rpm wail',ko:'슈퍼바이크 I4 · 14,500 rpm 웨일'},lowBody:.88,midBass:.98,growl:1.2,howl:1.72,brightness:1.3,popBoost:1.15,overrun:1.2,burble:1.0,crackle:1.05,reflection:.12,lowThrob:.05,attack:.82,quirky:.03},
 'bike_vtwin':{label:{en:'V-twin · 90° thump',ko:'V트윈 · 90° 썸프'},lowBody:1.38,midBass:1.28,growl:1.14,howl:.76,brightness:.9,popBoost:1.2,overrun:1.3,burble:1.5,crackle:1.3,reflection:.14,lowThrob:.28,attack:1.15,quirky:.07},
 'bike_i3':{label:{en:'Inline-3 CP3 · 240° howl',ko:'인라인3 CP3 · 240° 하울'},lowBody:1.02,midBass:1.06,growl:1.14,howl:1.42,brightness:1.14,popBoost:1.1,overrun:1.15,burble:1.05,crackle:1.05,reflection:.15,lowThrob:.1,attack:.95,quirky:.045},
 // v4.4.0 new engine characters: twin-turbo V12 (deep low-mid swell), supercharged V8 (muscle surge),
 // odd-fire inline-5 turbo (distinctive 5-cylinder warble) and narrow-angle VR6 (tight smooth growl).
 'v12_tt':{label:{en:'Twin-turbo V12 · deep low-mid swell',ko:'트윈터보 V12 · 묵직한 저중역 스웰'},lowBody:1.38,midBass:1.18,growl:1.02,howl:.62,brightness:.84,popBoost:.9,overrun:1.14,burble:.95,crackle:.82,reflection:.27,lowThrob:.23,attack:1.08,quirky:.02},
 'v8_sc':{label:{en:'Supercharged V8 · deep surge & blower whine',ko:'슈퍼차저 V8 · 묵직한 저역·블로워 휘슬'},lowBody:1.44,midBass:1.32,growl:1.04,howl:.8,brightness:.86,popBoost:1.0,overrun:1.3,burble:1.45,crackle:1.05,reflection:.24,lowThrob:.24,attack:1.08,quirky:.04},
 'i5_turbo':{label:{en:'I5 turbo · odd-fire warble',ko:'I5 터보 · 홀수 점화 워블'},lowBody:.9,midBass:1.22,growl:1.16,howl:.98,brightness:.98,popBoost:1.12,overrun:1.22,burble:1.35,crackle:1.15,reflection:.2,lowThrob:.15,attack:1.02,quirky:.075},
 'vr6_32':{label:{en:'VR6 · tight narrow-angle growl',ko:'VR6 · 좁은 각 스무스 그로울'},lowBody:1.1,midBass:1.1,growl:1.14,howl:1.02,brightness:.98,popBoost:1.05,overrun:1.15,burble:1.1,crackle:1.05,reflection:.2,lowThrob:.1,attack:1.0,quirky:.035},
};
function architectureCharacterId(engine){
 const id=engine?.id||'single';
 if(CHAR_DEFS[id])return id;
 if(/diesel|truck13|marine100/i.test(id))return 'diesel';
 if(engine?.rotary)return 'rotary';
 if(engine?.twoStroke)return 'twoStroke';
 if(/boxer6/i.test(id))return 'boxer6';
 if(/boxer4/i.test(id))return 'boxer4';
 if(/hybrid/i.test(id))return 'hybrid';
 const n=engine?.order?.length||1;
 if(n>=8&&id.startsWith('w'))return 'w16';
 if(n>=12)return 'v12';
 if(n===8)return 'v8c';
 if(n===6&&/^v/i.test(id))return 'v6';
 if(n===6)return 'i6';
 if(n===4)return 'i4';
 return 'generic';
}
// Resolve the exhaust personality for a stock vehicle or, when no vehicle is given,
// from the engine architecture (I4/I6/V8/boxer/W16/diesel/rotary...). Pure and deterministic.
export function exhaustCharacter(engine,vehicleId){
 const key=vehicleId&&CHAR_DEFS[vehicleId]?vehicleId:architectureCharacterId(engine);
 const def=CHAR_DEFS[key]||CHARACTER_BASE;
 return {...CHARACTER_BASE,...def,id:key};
}
// Procedural room / tailpipe ambience presets (v3.11): dry by default is "street" (subtle open-air).
export const EXHAUST_ROOMS={
 off:{id:'off',wet:0,preDelay:.004,decay:.18,dampHz:6000,flutter:0},
 street:{id:'street',wet:.12,preDelay:.006,decay:.34,dampHz:4200,flutter:0},
 tunnel:{id:'tunnel',wet:.30,preDelay:.018,decay:1.15,dampHz:3000,flutter:.55},
 dyno:{id:'dyno',wet:.19,preDelay:.008,decay:.58,dampHz:2400,flutter:.15},
};
export const EXHAUST_SPACE_DEFAULTS=Object.freeze({room:'street',boost:1});
// Normalise the space settings (room preset + master volume boost 1.0–2.0).
export function exhaustSpace(input={}){
 const room=EXHAUST_ROOMS[input.room]?input.room:EXHAUST_SPACE_DEFAULTS.room;
 const boost=clamp(finite(input.boost,EXHAUST_SPACE_DEFAULTS.boost),1,2);
 const r=EXHAUST_ROOMS[room];
 return {room,boost:+boost.toFixed(2),wet:+r.wet.toFixed(3),preDelay:r.preDelay,decay:r.decay,dampHz:r.dampHz,flutter:r.flutter};
}
