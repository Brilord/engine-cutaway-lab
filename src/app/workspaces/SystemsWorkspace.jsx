// Module: app/workspaces/SystemsWorkspace — thermal heat-map overlay and cooling systems bench page.
import React from 'react';
import {Icon} from '../../features/shared/Icon.jsx';
import {BenchPanel} from '../../features/dyno/BenchPanel.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {benchProps} from '../constants.js';
export function SystemsWorkspace({lab}){const {t}=useUi();return <><button className={'thermalToggle '+(lab.heatMap?'selected':'')} onClick={()=>lab.setHeatMap(!lab.heatMap)} aria-pressed={lab.heatMap}><Icon name="thermo"/><span>{t('stage.heat.overlay')}</span><b>{lab.heatMap?'ON':'OFF'}</b></button><p className="consoleNote">{t('systems.note')}</p><BenchPanel {...benchProps(lab)} initialPage="systems" pages={['systems']}/></>;}
