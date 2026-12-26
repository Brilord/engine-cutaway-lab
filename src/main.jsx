import React from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
import './workbench.css';
import {useCockpitViewport} from './useCockpitViewport.js';
import {registerOffline} from './InstallControl.jsx';
import {AppRecovery} from './AppRecovery.jsx';
import {useEngineLab} from './useEngineLab.js';
import {Workbench} from './Workbench.jsx';
import {UiProvider} from './UiContext.jsx';
function EngineLab(){useCockpitViewport();return <Workbench lab={useEngineLab()}/>;}
registerOffline();
createRoot(document.getElementById('root')).render(<AppRecovery><UiProvider><EngineLab/></UiProvider></AppRecovery>);
