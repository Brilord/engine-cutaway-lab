// v4.3.0 Custom Engine Builder: cylinder layout, displacement, aspiration/boost, redline,
// compression, gears/final drive and fuel, with saved builds (create/rename/duplicate/delete),
// one-tap load into the live 3D cutaway + simulator and a side-by-side compare view.
import React,{useState,useMemo} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {CUSTOM_LAYOUTS,CUSTOM_FUELS,CUSTOM_ASPIRATIONS,CUSTOM_LIMITS,defaultCustomBuild,normalizeCustomBuild,boreStroke,engineFromBuild,estimatePerformance} from '../../core/engine/customBuild.js';
import {CustomBuilderCompare} from './CustomBuilderCompare.jsx';

function Num({label,value,min,max,step,onChange,testid}){
 return <label className="builderField">{label}<input type="number" aria-label={label} data-testid={testid} min={min} max={max} step={step} value={value} onChange={e=>onChange(+e.target.value)}/></label>;
}
export function CustomBuilder({lab}){
 const {t}=useUi();
 const initial=useMemo(()=>{const c=lab.customEngine?.customBuild;return c?{...c}:defaultCustomBuild();},[lab.customEngine?.customBuild?.id]);
 const [draft,setDraft]=useState(initial),[renaming,setRenaming]=useState(null),[renameValue,setRenameValue]=useState(''),[stockId,setStockId]=useState('i6');
 const patch=(k,v)=>setDraft(d=>({...d,[k]:v}));
 const build=normalizeCustomBuild(draft),engine=useMemo(()=>engineFromBuild(build),[JSON.stringify(build)]);
 const bs=boreStroke(build),perf=useMemo(()=>estimatePerformance(engine),[engine]);
 const saved=lab.customBuilds||[];
 const isLoaded=lab.customEngine?.customBuild?.id===build.id;
 const applyDraft=()=>{const b=lab.saveCustomBuild?normalizeCustomBuild(draft):null;if(b){setDraft(b);lab.loadCustomBuild(b);}else lab.loadCustomBuild(build);};
 const saveDraft=()=>{const b=lab.saveCustomBuild(draft);setDraft(b);};
 const loadSaved=b=>{setDraft({...b});lab.loadCustomBuild(b);};
 const startRename=b=>{setRenaming(b.id);setRenameValue(b.name);};
 const commitRename=()=>{if(renaming){lab.renameCustomBuild(renaming,renameValue);setRenaming(null);}};
 return <div className="customBuilder" data-testid="custom-builder">
  <div className="builderHead"><label className="benchRange">{t('builder.name')}<input type="text" aria-label={t('builder.name')} data-testid="builder-name" maxLength={42} value={draft.name} onChange={e=>patch('name',e.target.value)}/></label><button type="button" className="primary" data-testid="builder-save" onClick={saveDraft}>{t('builder.save')}</button><button type="button" className="primary" data-testid="builder-apply" onClick={applyDraft}>{isLoaded?t('builder.reload'):t('builder.load')}</button></div>
  <div className="consoleGrid builderGrid">
   <label>{t('builder.layout')}<select aria-label={t('builder.layout')} data-testid="builder-layout" value={build.layout} onChange={e=>patch('layout',e.target.value)}>{Object.values(CUSTOM_LAYOUTS).map(l=><option key={l.id} value={l.id}>{t(l.labelKey)}</option>)}</select></label>
   <label>{t('builder.fuel')}<select aria-label={t('builder.fuel')} data-testid="builder-fuel" value={build.fuel} onChange={e=>patch('fuel',e.target.value)}>{Object.entries(CUSTOM_FUELS).map(([id,f])=><option key={id} value={id}>{t(f.labelKey)}</option>)}</select></label>
   <label>{t('builder.aspiration')}<select aria-label={t('builder.aspiration')} data-testid="builder-aspiration" value={build.aspiration} onChange={e=>patch('aspiration',e.target.value)}>{Object.entries(CUSTOM_ASPIRATIONS).map(([id,a])=><option key={id} value={id}>{t(a.labelKey)}</option>)}</select></label>
   <Num label={t('builder.displacement')} testid="builder-displacement" value={build.displacementL} min={CUSTOM_LIMITS.displacementL[0]} max={CUSTOM_LIMITS.displacementL[1]} step=".1" onChange={v=>patch('displacementL',v)}/>
   <Num label={t('builder.redline')} testid="builder-redline" value={build.redline} min={CUSTOM_LIMITS.redline[0]} max={CUSTOM_LIMITS.redline[1]} step="100" onChange={v=>patch('redline',v)}/>
   <Num label={t('builder.compression')} testid="builder-compression" value={build.compression} min={CUSTOM_LIMITS.compression[0]} max={CUSTOM_LIMITS.compression[1]} step=".1" onChange={v=>patch('compression',v)}/>
   {build.aspiration!=='na'&&<Num label={t('builder.boost')} testid="builder-boost" value={build.boostBar} min={CUSTOM_LIMITS.boostBar[0]} max={CUSTOM_LIMITS.boostBar[1]} step=".05" onChange={v=>patch('boostBar',v)}/>}
   <Num label={t('builder.gears')} testid="builder-gears" value={build.gears} min={CUSTOM_LIMITS.gears[0]} max={CUSTOM_LIMITS.gears[1]} step="1" onChange={v=>patch('gears',v)}/>
   <Num label={t('builder.finalDrive')} testid="builder-finalDrive" value={build.finalDrive} min={CUSTOM_LIMITS.finalDrive[0]} max={CUSTOM_LIMITS.finalDrive[1]} step=".05" onChange={v=>patch('finalDrive',v)}/>
  </div>
  <div className="builderPreview" data-testid="builder-preview">
   <div><small>{t('spec.displacement')}</small><b>{bs.cc.toLocaleString()} cc</b></div>
   <div><small>{t('spec.boreStroke')}</small><b>{bs.bore} × {bs.stroke} mm</b></div>
   <div><small>{t('compare.peakPower')}</small><b>{perf.peakHP.toFixed(0)} hp · {perf.peakKW.toFixed(0)} kW</b></div>
   <div><small>{t('compare.peakTorque')}</small><b>{perf.peakTorque.toFixed(0)} Nm</b></div>
   <div><small>{t('builder.estAccel')}</small><b>{perf.zeroTo100==null?'—':perf.zeroTo100.toFixed(2)+' s'}</b></div>
   <div><small>{t('builder.estTop')}</small><b>{perf.topKmh.toFixed(0)} km/h</b></div>
  </div>
  <p className="consoleNote">{t('builder.note')}</p>
  <div className="builderSaved" data-testid="builder-saved">
   <div className="panelTitle"><span>{t('builder.saved')}</span><span>{saved.length}</span></div>
   {saved.length===0&&<p className="consoleNote">{t('builder.empty')}</p>}
   <ul className="builderList">{saved.map(b=><li key={b.id} data-testid={'builder-item-'+b.id}>
    {renaming===b.id?<><input type="text" aria-label={t('builder.rename')} value={renameValue} maxLength={42} onChange={e=>setRenameValue(e.target.value)}/><button type="button" onClick={commitRename}>{t('builder.renameSave')}</button></>:<b>{b.name}</b>}
    <small>{b.displacementL} L · {b.layout.toUpperCase()} · {b.fuel}</small>
    <div className="builderItemButtons"><button type="button" onClick={()=>loadSaved(b)} data-testid="builder-load">{t('builder.load')}</button><button type="button" onClick={()=>startRename(b)}>{t('builder.rename')}</button><button type="button" onClick={()=>lab.duplicateCustomBuild(b.id)}>{t('builder.duplicate')}</button><button type="button" onClick={()=>lab.deleteCustomBuild(b.id)}>{t('builder.delete')}</button></div>
   </li>)}</ul>
  </div>
  <CustomBuilderCompare build={build} stockId={stockId} setStockId={setStockId}/>
 </div>;
}
