// 모듈: ui/i18n/terms — 책임: 용어집(TERMS)과 용어 설명 조회. 의존: ui/i18n/index. 테스트: tests/ui-ux.test.js
import {normalizeLang} from './index.js';

// Plain-language glossary. Each entry: [term shown, one-sentence explanation].
export const TERMS={
 bsfc:{en:['BSFC','Brake-specific fuel consumption: grams of fuel burned per kWh of useful work. Lower is more efficient.'],ko:['BSFC(비출력 연료소비율)','일한 에너지 1 kWh를 얻는 데 쓴 연료량(g). 낮을수록 효율적이에요.']},
 manifold:{en:['Manifold pressure','Air pressure inside the intake manifold (absolute). Boost raises it above 1 bar.'],ko:['매니폴드 압력(흡기압)','흡기관 안의 절대 공기 압력. 부스트가 걸리면 1 bar보다 높아져요.']},
 afr:{en:['AFR (air-fuel ratio)','Parts of air mixed with one part of fuel. About 14.7:1 is chemically ideal for gasoline.'],ko:['AFR(공연비)','공기와 연료의 비율. 가솔린은 14.7:1이 이론적으로 가장 완전한 연소예요.']},
 knock:{en:['Knock','Fuel ignites early by itself (detonation) and can damage the engine. Heat, lean mixture and boost raise the risk.'],ko:['노킹','불꽃점화 전에 연료가 저절로 터지는 현상. 열·희박 혼합기·부스트가 높을수록 위험이 커져요.']},
 fade:{en:['Brake fade','Overheated brakes lose grip: the pedal feels the same but the car stops slower.'],ko:['브레이크 페이드','브레이크가 뜨거워져 힘이 약해지는 현상. 페달은 같아도 차가 덜 멈춰요.']},
 converter:{en:['Torque converter','Fluid coupling between engine and gearbox. It multiplies torque at low speed and slips until it locks.'],ko:['토크 컨버터','엔진과 변속기를 잇는 유체 커플링. 저속에서 토크를 키우고 락업 전에는 미끄러져요.']},
 misfire:{en:['Misfire','A cylinder fails to burn its charge, so power drops and unburned fuel leaves in the exhaust.'],ko:['실화(Misfire)','실린더에 불이 붙지 않아 힘이 줄고, 탄 연료가 그대로 배기로 나가는 현상.']},
 bmep:{en:['BMEP','Brake mean effective pressure: the engine’s average push expressed as a pressure for one cycle.'],ko:['BMEP(평균유효압력)','엔진이 한 사이클에 미는 힘을 압력으로 바꾼 값. 클수록 힘차게 밀어요.']},
 fuelcut:{en:['Fuel cut','The ECU briefly stops injecting fuel at the rev limit or while coasting with the throttle closed.'],ko:['연료 차단','회전 한계에 닿거나 가속 페달을 떼고 타력으로 달릴 때 ECU가 연료를 잠깐 끊는 것.']},
 boost:{en:['Boost','Extra intake pressure pushed in by a turbo or supercharger, so more air and fuel can burn.'],ko:['부스트','터보·슈퍼차저가 공기를 더 밀어 넣어 만드는 추가 흡기 압력.']},
 torque:{en:['Torque','Turning force at the crankshaft in newton-metres (Nm). Power is torque × rpm.'],ko:['토크','크랭크축이 돌리는 힘(Nm). 마력은 토크 × 회전수예요.']},
 redline:{en:['Rev limit','The highest safe engine speed. Above it the limiter cuts fuel to protect the engine.'],ko:['회전 한계(레드라인)','엔진이 안전하게 돌 수 있는 최고 회전수. 넘으면 연료를 끊어 보호해요.']},
 thermal:{en:['Temperature','How hot the engine is. Overheating cuts power and can trigger protection.'],ko:['온도','엔진이 얼마나 뜨거운지. 과열되면 출력이 줄고 보호 기능이 걸려요.']},
 boostleak:{en:['Boost leak','Pressurised intake air escapes before the cylinders, so the turbo cannot reach its target boost.'],ko:['부스트 리크','과급된 흡기 공기가 실린더 전에 빠져나가 터보가 목표 부스트에 못 미치는 현상.']},
 limp:{en:['Limp mode','When the engine is too hot, the ECU cuts power to protect it.'],ko:['림프 모드','엔진이 너무 뜨거울 때 보호를 위해 ECU가 출력을 줄이는 상태.']},
 battery:{en:['Battery charge','How much energy is left in the high-voltage battery. A low charge cuts motor power and regen stops at the top guard.'],ko:['배터리 충전량','고전압 배터리에 남은 에너지. 낮으면 모터 출력이 줄고, 회생 충전은 상한에서 멈춰요.']},
};

export function termInfo(lang,key){
 const resolved=TERMS[key]?key:'torque',entry=TERMS[resolved],l=normalizeLang(lang);
 const t=entry[l]||entry.en;
 return {key:resolved,term:t[0],short:t[1]};
}
