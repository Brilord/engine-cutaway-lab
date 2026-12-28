// 모듈: ui/i18n — 책임: 언어 감지·정규화·문자열 조회(KO/EN). 의존: 없음. 공개: 이 파일. 테스트: tests/ui-ux.test.js
import {EN} from './en.js';
import {KO} from './ko.js';
export const LANGS=['en','ko'];
export const normalizeLang=value=>LANGS.includes(value)?value:'en';
export const detectLanguage=browserLanguage=>String(browserLanguage||'').toLowerCase().startsWith('ko')?'ko':'en';
export const STRINGS={en:EN,ko:KO};
export function translate(lang,key,params){
 const table=STRINGS[normalizeLang(lang)]||STRINGS.en;
 let str=table[key]??STRINGS.en[key]??key;
 if(params)str=str.replace(/\{(\w+)\}/g,(_,name)=>params[name]??'');
 return str;
}
