// 모듈: ui/i18n/tips — 책임: 첫 화면 빠른 팁 4개. 의존: ui/i18n/index. 테스트: tests/v370-improvements.test.js
import {translate} from './index.js';

export function quickTips(lang){
 return [1,2,3,4].map(i=>translate(lang,'tips.'+i));
}
