import React from 'react';
import {createRoot} from 'react-dom/client';
import './styles/index.css';
import {useCockpitViewport} from './platform/viewport.js';
import {registerOffline} from './platform/install.js';
import {AppRecovery} from './platform/AppRecovery.jsx';
import {useEngineLab} from './app/controller/useEngineLab.js';
import {Workbench} from './app/Workbench.jsx';
import {UiProvider} from './ui/UiContext.jsx';
function EngineLab(){useCockpitViewport();return <Workbench lab={useEngineLab()}/>;}
registerOffline();
createRoot(document.getElementById('root')).render(<AppRecovery><UiProvider><EngineLab/></UiProvider></AppRecovery>);
