import React from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
import './cockpit.css';
import {useCockpitViewport} from './useCockpitViewport.js';
import {InstallControl,registerOffline} from './InstallControl.jsx';
import {AppRecovery} from './AppRecovery.jsx';
import {useEngineLab} from './useEngineLab.js';
import {EngineStage} from './EngineStage.jsx';
import {DesktopPanels} from './DesktopPanels.jsx';
import {MobileConsole} from './MobileConsole.jsx';
import {CyclePanel,Taskbar} from './Navigation.jsx';
function EngineLab(){useCockpitViewport();const lab=useEngineLab();return <main className="engineApp" data-tab={lab.tab}><header><div className="brand"><span className="mark">◉</span><div><div className="eyebrow">MECHANICAL SYSTEMS / 001</div><h1>Engine Cutaway <em>Lab</em></h1></div></div><div className="headerActions"><span className="headerTag">V2.8 · THERMAL & INSTRUMENT LAB</span><InstallControl/></div></header><div className="layout"><EngineStage lab={lab}/><DesktopPanels lab={lab}/><MobileConsole lab={lab}/></div><CyclePanel lab={lab}/><footer>ENGINE CUTAWAY LAB <span>EDUCATIONAL SIMULATION · NOT ENGINEERING CAD</span></footer><Taskbar lab={lab}/></main>;}
registerOffline();
createRoot(document.getElementById('root')).render(<AppRecovery><EngineLab/></AppRecovery>);
