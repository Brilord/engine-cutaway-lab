import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {ComponentInspector} from '../../features/garage/ComponentInspector.jsx';
import {closeOnBackdropClick} from '../../ui/dialogUtils.js';

// v3.7.0: in Simple mode, tapping a part of the 3D engine opens this compact sheet
// with its name, plain-language description, live values and chips for other parts.
export function PartSheet({lab,dialog}){
 const {t}=useUi();
 return <dialog ref={dialog} className="workDialog partDialog" aria-label={t('part.title')} onClick={closeOnBackdropClick} onClose={()=>lab.setInspection(null)}>
  <div className="dialogHead"><div><h2>{t('part.title')}</h2><p>{t('part.sub')}</p></div><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('part.close')}>×</button></div>
  <ComponentInspector lab={lab}/>
 </dialog>;
}
