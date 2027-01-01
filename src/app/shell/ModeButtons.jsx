// Module: app/shell/ModeButtons — workspace mode rail buttons.
import React from 'react';
import {Icon} from '../../features/shared/Icon.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {WORKSPACES} from '../constants.js';
export function ModeButtons({active,onSelect,compact=false}){const {t}=useUi();return WORKSPACES.map(([key,titleKey,icon])=><button type="button" key={key} className={active===key?'selected':''} onClick={()=>onSelect(key)} aria-label={t(titleKey)} aria-pressed={active===key}><Icon name={icon}/><span>{compact&&key==='engine'?t('ws.engine.compact'):t(titleKey)}</span></button>);}
