import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {Icon} from '../../features/engine/EngineControls.jsx';
import {ComparePanel} from '../../features/lab/CompareDialog.jsx';
import {DragRacePanel} from '../../features/lab/DragRace.jsx';
import {FaultPanel} from '../../features/lab/FaultDiagnostics.jsx';
import {ComponentInspector} from '../../features/garage/ComponentInspector.jsx';
import {closeOnBackdropClick} from '../../ui/dialogUtils.js';
import {TuningWorkshop} from '../../features/lab/TuningWorkshop.jsx';

export const LAB_TABS=['cutaway','tuning','compare','drag','fault'];

// v3.7.0: one integrated Lab sheet for the four "view & experiment" journeys —
// cutaway controls & parts, comparison, drag race and fault injection.
function CutawayPanel({lab}){
 const {t}=useUi();
 return <div className="cutawayPanel">
  <div className="consoleGrid">
   <label>{t('eng.playback')}<select aria-label="Visual playback" value={lab.speed} onChange={e=>lab.setSpeed(+e.target.value)}>
    {[[1,'eng.speed.real'],[.25,'eng.speed.4'],[.1,'eng.speed.10'],[.025,'eng.speed.40'],[.01,'eng.speed.100']].map(([v,k])=><option key={v} value={v}>{t(k)}</option>)}
   </select></label>
   <label>{t('eng.inspectCyl')}<select aria-label="Inspect cylinder" value={lab.focus} onChange={e=>lab.inspectPart({part:lab.engine.rotary?'rotor':'piston',cylinder:+e.target.value},true)}>
    {lab.states.map(c=><option key={c.number} value={c.number}>{lab.engine.rotary?'Rotor':'Cylinder'} {c.number}</option>)}
   </select></label>
  </div>
  <label className="benchRange">{t('eng.housing')} <b>{Math.round(lab.opacity*100)}%</b><input aria-label="Housing opacity" type="range" min="0" max=".8" step=".01" value={lab.opacity} onChange={e=>lab.setOpacity(+e.target.value)}/></label>
  <div className="consoleButtons cutawayButtons">
   <button type="button" aria-pressed={lab.paused} className={lab.paused?'selected':''} onClick={lab.togglePause}><Icon name={lab.paused?'play':'pause'}/><span>{lab.paused?t('cockpit.resume'):t('cockpit.pause')}</span></button>
   <button type="button" onClick={lab.step}>{t('eng.step')}</button>
   <button type="button" aria-pressed={lab.exploded} className={lab.exploded?'selected':''} onClick={()=>lab.setExploded(!lab.exploded)}>{lab.exploded?t('eng.assemble'):t('eng.explode')}</button>
   <button type="button" aria-pressed={lab.autoRotate} className={lab.autoRotate?'selected':''} onClick={()=>lab.setAutoRotate(!lab.autoRotate)}>{t('eng.orbit')}</button>
   <button type="button" onClick={()=>lab.scene.current?.resetCamera()}>{t('eng.resetCamera')}</button>
  </div>
  <p className="consoleNote">{t('cutaway.note')}</p>
  <ComponentInspector lab={lab}/>
 </div>;
}

export function LabDialog({lab,dialog,tab,onTab,session}){
 const {t}=useUi();
 return <dialog ref={dialog} className="workDialog labDialog" aria-label={t('lab.title')} onClick={closeOnBackdropClick}>
  <div className="dialogHead"><div><h2>{t('lab.title')}</h2><p>{t('lab.sub')}</p></div><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('lab.close')}>×</button></div>
  <div className="dialogTabs labTabs" role="tablist" aria-label={t('lab.tabsAria')}>
   {LAB_TABS.map(id=><button key={id} type="button" role="tab" aria-selected={tab===id} className={tab===id?'selected':''} onClick={()=>onTab(id)}>{t('lab.tab.'+id)}</button>)}
  </div>
  {tab==='cutaway'&&<CutawayPanel lab={lab}/>}
  {tab==='tuning'&&<TuningWorkshop lab={lab}/>}
  {tab==='compare'&&<ComparePanel lab={lab} session={session}/>}
  {tab==='drag'&&<DragRacePanel lab={lab} session={session}/>}
  {tab==='fault'&&<FaultPanel lab={lab}/>}
 </dialog>;
}
