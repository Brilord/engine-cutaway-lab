// Module: features/lab/MufflerEqPanel — v4.5.0 muffler tuning & 3-band sound EQ (Lab → Tuning).
// Muffler presets (Stock / Sport / Titanium / Straight-pipe), low/mid/high EQ sliders (dB), chamber
// resonance, pop & bang strength and locally saved user presets. Values are clamped inside audio/model/muffler.
import React,{useState} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {MUFFLER_PRESET_IDS,MUFFLER_LIMITS} from '../../core/data/mufflerSpecs.js';

const db=(v)=>{const n=Number(v)||0;return (n>0?'+':n<0?'−':'')+Math.abs(n).toFixed(1)+' dB';};
export function MufflerEqPanel({lab}){
  const {t}=useUi();
  const m=lab.muffler||{preset:'stock',eqLow:0,eqMid:0,eqHigh:0,resonance:0};
  const presets=lab.mufflerUserPresets||[];
  const [name,setName]=useState('');
  const [saved,setSaved]=useState('');
  const save=()=>{const n=name.trim()|| (t('muffler.preset.'+m.preset)+' EQ');if(lab.saveMufflerUserPreset?.(n)){setSaved(n);setName('');}};
  const eq=(key,label)=> <label className="benchRange">{label} <b>{db(m[key])}</b>
    <input aria-label={label} data-testid={'muffler-'+key} type="range" min={MUFFLER_LIMITS.eqDbMin} max={MUFFLER_LIMITS.eqDbMax} step=".5" value={m[key]??0} onChange={e=>lab.setMufflerField(key,+e.target.value)}/>
  </label>;
  return <section className="tuningCard mufflerEq" data-testid="muffler-eq" data-muffler-preset={m.preset}>
    <div className="tuningCardHead"><h4>{t('muffler.title')}</h4><b>{t('muffler.preset.'+m.preset)}</b></div>
    <div className="tuningSeg mufflerPresets" role="group" aria-label={t('muffler.presetLabel')}>
      {MUFFLER_PRESET_IDS.map(id=><button key={id} type="button" className={m.preset===id?'selected':''} aria-pressed={m.preset===id} data-testid={'muffler-preset-'+id} onClick={()=>lab.setMufflerPreset(id)}>{t('muffler.preset.'+id)}</button>)}
    </div>
    <div className="mufflerBand">{eq('eqLow',t('muffler.eqLow'))}{eq('eqMid',t('muffler.eqMid'))}{eq('eqHigh',t('muffler.eqHigh'))}</div>
    <label className="benchRange">{t('muffler.resonance')} <b>{Math.round((m.resonance||0)*100)}%</b>
      <input aria-label={t('muffler.resonance')} data-testid="muffler-resonance" type="range" min="0" max="1" step=".05" value={m.resonance??0} onChange={e=>lab.setMufflerField('resonance',+e.target.value)}/>
    </label>
    <label className="benchRange">{t('muffler.popStrength')} <b>{Math.round((lab.popIntensity??0)*100)}%</b>
      <input aria-label={t('muffler.popStrength')} data-testid="muffler-pop" type="range" min="0" max="1" step=".05" value={lab.popIntensity??0} onChange={e=>lab.setPopIntensity(+e.target.value)}/>
    </label>
    <p className="consoleNote">{t('muffler.presetNote.'+m.preset)} {t('muffler.note')}</p>
    <div className="mufflerUser" data-testid="muffler-user">
      <small>{t('muffler.user')}</small>
      <div className="mufflerSaveRow">
        <input aria-label={t('muffler.saveName')} data-testid="muffler-name" type="text" maxLength={28} placeholder={t('muffler.saveName')} value={name} onChange={e=>setName(e.target.value)}/>
        <button type="button" data-testid="muffler-save" onClick={save}>{t('muffler.save')}</button>
      </div>
      {saved&&<p className="consoleNote" data-testid="muffler-saved">{t('muffler.saved',{name:saved})}</p>}
      {presets.length>0?<ul className="mufflerList">{presets.map(p=><li key={p.name} data-testid="muffler-user-item"><span><b>{p.name}</b><small>{t('muffler.preset.'+p.preset)} · {db(p.eqLow)} / {db(p.eqMid)} / {db(p.eqHigh)} · {t('muffler.resonance')} {Math.round((p.resonance||0)*100)}%</small></span><button type="button" onClick={()=>lab.applyMufflerUserPreset?.(p.name)}>{t('muffler.apply')}</button><button type="button" onClick={()=>lab.deleteMufflerUserPreset?.(p.name)}>{t('muffler.delete')}</button></li>)}</ul>:<p className="consoleNote">{t('muffler.noUser')}</p>}
    </div>
  </section>;
}
export default MufflerEqPanel;
