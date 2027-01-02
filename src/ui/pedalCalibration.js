// 모듈: ui/pedalCalibration — 책임: 가속 페달 캘리브레이션(데드존·민감도·응답 곡선) 순수 모델. 의존: 없음. 테스트: tests/v4500-*
// The calibrated throttle maps the pedal travel 0..1 to the applied throttle 0..1:
//  - dead zone: travel up to `deadzone` gives nothing; the rest is rescaled so full travel still reaches 1
//  - curve: Linear (x), Comfort (x^1.45, gentle tip-in), Sport (x^0.72, eager throttle)
//  - sensitivity 0..1 multiplies the curve exponent by (1.5 - s): 1.5× softer at 0, 0.5× sharper at 1.
// Defaults (deadzone 0, sensitivity 0.5, linear) are the exact identity so the v3.15/v4.2 ramp is unchanged.
const clamp01=n=>{const v=Number(n);return Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;};

export const PEDAL_CURVE_IDS=Object.freeze(['linear','comfort','sport']);
export const PEDAL_CURVE_EXPONENTS=Object.freeze({linear:1,comfort:1.45,sport:.72});
export const PEDAL_CALIBRATION_LIMITS=Object.freeze({deadzoneMin:0,deadzoneMax:.25,sensitivityMin:0,sensitivityMax:1});
export const PEDAL_CALIBRATION_DEFAULTS=Object.freeze({deadzone:0,sensitivity:.5,curve:'linear'});

export function normalizePedalCalibration(input={}){
  const curve=PEDAL_CURVE_IDS.includes(input?.curve)?input.curve:PEDAL_CALIBRATION_DEFAULTS.curve;
  const dz=Number.isFinite(+input?.deadzone)?Math.max(PEDAL_CALIBRATION_LIMITS.deadzoneMin,Math.min(PEDAL_CALIBRATION_LIMITS.deadzoneMax,+input.deadzone)):PEDAL_CALIBRATION_DEFAULTS.deadzone;
  const se=Number.isFinite(+input?.sensitivity)?Math.max(PEDAL_CALIBRATION_LIMITS.sensitivityMin,Math.min(PEDAL_CALIBRATION_LIMITS.sensitivityMax,+input.sensitivity)):PEDAL_CALIBRATION_DEFAULTS.sensitivity;
  return {deadzone:+dz.toFixed(3),sensitivity:+se.toFixed(3),curve};
}
// Effective response exponent for a curve and sensitivity setting.
export function pedalExponent(curve='linear',sensitivity=.5){
  const base=PEDAL_CURVE_EXPONENTS[curve]||1,s=clamp01(sensitivity);
  return +(base*(1.5-s)).toFixed(4);
}
// Raw pedal travel (0..1) → applied throttle (0..1) under the calibration.
export function applyPedalCalibration(raw,calibration){
  const cal=normalizePedalCalibration(calibration||{});
  const x=clamp01(raw);
  if(x<=cal.deadzone)return 0;
  const travel=cal.deadzone>=1?1:(x-cal.deadzone)/(1-cal.deadzone);
  const exp=pedalExponent(cal.curve,cal.sensitivity);
  if(exp===1)return travel;
  return clamp01(Math.pow(travel,exp));
}
// Inverse (applied throttle → pedal travel needed): used by tests and the settings curve preview.
export function pedalTravelForThrottle(throttle,calibration){
  const cal=normalizePedalCalibration(calibration||{});
  const y=clamp01(throttle);if(y<=0)return cal.deadzone;
  const exp=pedalExponent(cal.curve,cal.sensitivity);
  const travel=exp===1?y:Math.pow(y,1/exp);
  return clamp01(cal.deadzone+travel*(1-cal.deadzone));
}
// Small preview curve (11 points, travel 0..1 → throttle) for the settings panel.
export function pedalCurvePreview(calibration,points=11){
  const out=[];for(let i=0;i<points;i++){const t=i/Math.max(1,points-1);out.push(+applyPedalCalibration(t,calibration).toFixed(3));}
  return out;
}
