// Module: features/lab/CalibrationSettings — v4.5.0 settings-panel controls:
//  - HapticsCalibration: vibration intensity 0–100 % and a test vibration button.
//  - PedalCalibrationSettings: accelerator dead zone, sensitivity and response curve with a live preview.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {PEDAL_CURVE_IDS,PEDAL_CALIBRATION_LIMITS,PEDAL_CALIBRATION_DEFAULTS,pedalCurvePreview,pedalExponent} from '../../ui/pedalCalibration.js';
export function HapticsCalibration({lab}){
  const {t}=useUi();
  const pct=Math.round((Number(lab.hapticsIntensity??1))*100);
  return <div className="calibrationCard hapticCal" data-testid="haptics-calibration">
    <div className="calHead"><b>{t('settings.haptics.title')}</b><span>{pct}%</span></div>
    <label className="benchRange">{t('settings.hapticsIntensity')} <b>{pct}%</b>
      <input aria-label={t('settings.hapticsIntensity')} data-testid="haptic-intensity" type="range" min="0" max="1" step=".05" value={lab.hapticsIntensity??1} disabled={!lab.hapticsOn} onChange={e=>lab.setHapticsIntensity(+e.target.value)}/>
    </label>
    <div className="balanceEnds"><span>{t('settings.haptics.soft')}</span><span>{t('settings.haptics.strong')}</span></div>
    <button type="button" className="wide hapticTest" data-testid="haptic-test" onClick={()=>lab.testHaptics?.()} disabled={!lab.hapticsOn}>{t('settings.hapticsTest')}</button>
    <p className="consoleNote">{t('settings.haptics.calNote')}</p>
  </div>;
}
export function PedalCalibrationSettings({lab}){
  const {t}=useUi();
  const cal=lab.pedalCalibration||PEDAL_CALIBRATION_DEFAULTS;
  const preview=pedalCurvePreview(cal,11),exp=pedalExponent(cal.curve,cal.sensitivity);
  const deadPct=Math.round((cal.deadzone||0)*100),sensPct=Math.round((cal.sensitivity??.5)*100);
  return <div className="calibrationCard pedalCal" data-testid="pedal-calibration">
    <div className="calHead"><b>{t('settings.pedal.title')}</b><span>{t('settings.pedal.curve.'+cal.curve)} · {exp.toFixed(2)}×</span></div>
    <label className="benchRange">{t('settings.pedal.deadzone')} <b>{deadPct}%</b>
      <input aria-label={t('settings.pedal.deadzone')} data-testid="pedal-deadzone" type="range" min={PEDAL_CALIBRATION_LIMITS.deadzoneMin} max={PEDAL_CALIBRATION_LIMITS.deadzoneMax} step=".01" value={cal.deadzone??0} onChange={e=>lab.setPedalCalibration({deadzone:+e.target.value})}/>
    </label>
    <label className="benchRange">{t('settings.pedal.sensitivity')} <b>{sensPct}%</b>
      <input aria-label={t('settings.pedal.sensitivity')} data-testid="pedal-sensitivity" type="range" min={PEDAL_CALIBRATION_LIMITS.sensitivityMin} max={PEDAL_CALIBRATION_LIMITS.sensitivityMax} step=".05" value={cal.sensitivity??.5} onChange={e=>lab.setPedalCalibration({sensitivity:+e.target.value})}/>
    </label>
    <div className="balanceEnds"><span>{t('settings.pedal.soft')}</span><span>{t('settings.pedal.sharp')}</span></div>
    <label className="label">{t('settings.pedal.curve')}<select aria-label={t('settings.pedal.curve')} data-testid="pedal-curve" value={cal.curve} onChange={e=>lab.setPedalCalibration({curve:e.target.value})}>
      {PEDAL_CURVE_IDS.map(id=><option key={id} value={id}>{t('settings.pedal.curve.'+id)}</option>)}
    </select></label>
    <div className="pedalPreview" aria-label={t('settings.pedal.preview')} role="img">
      <svg viewBox="0 0 110 46" preserveAspectRatio="none" aria-hidden="true">
        <path d="M2 44 L108 2" stroke="#2b4256" strokeWidth="1" fill="none" strokeDasharray="3 3"/>
        <polyline points={preview.map((y,i)=>`${(2+106*i/(preview.length-1)).toFixed(1)},${(44-42*y).toFixed(1)}`).join(' ')} stroke="#52d4ff" strokeWidth="2" fill="none" strokeLinejoin="round"/>
      </svg>
      <small>{t('settings.pedal.preview')}</small>
    </div>
    <button type="button" className="wide pedalReset" data-testid="pedal-reset" onClick={()=>lab.setPedalCalibration(PEDAL_CALIBRATION_DEFAULTS)}>{t('settings.pedal.reset')}</button>
    <p className="consoleNote">{t('settings.pedal.note')}</p>
  </div>;
}
