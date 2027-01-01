// Module: app/workspaces/RevControl — rev ceiling slider shared by Drive and Engineering workspaces.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
export function RevControl({lab}){const {t}=useUi();return <label className="benchRange">{t('drive.revCeiling')} <b>{Math.min(lab.targetRPM,lab.spec.maxRPM).toLocaleString()} RPM</b><input aria-label="Rev ceiling" type="range" min={lab.spec.idleRPM} max={lab.spec.maxRPM} step={lab.spec.maxRPM<2000?25:50} value={Math.min(lab.targetRPM,lab.spec.maxRPM)} onChange={e=>lab.setTargetRPM(+e.target.value)}/></label>;}
