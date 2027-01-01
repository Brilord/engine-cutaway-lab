// Module: features/cluster/InstrumentCluster — style switcher for the eight live instrument cluster styles.
// v3.8.0: one of eight live instrument cluster styles. Classic keeps the original
// twin-dial markup (and CSS); the other seven have a full layout and a compact
// phone-Simple layout so switching styles is visible on every screen size.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {usePhoneLayout} from '../../ui/hooks/usePhoneLayout.js';
import {CLUSTER_STYLE_IDS,nextClusterStyle,normalizeClusterStyle} from './registry.js';
import {makeTelemetry} from './telemetry.js';
import {ClassicCluster} from './styles/ClassicCluster.jsx';
import {DigitalBarCluster,DigitalBarCompact} from './styles/DigitalBarCluster.jsx';
import {F1ShiftCluster,F1ShiftCompact} from './styles/F1ShiftCluster.jsx';
import {SportGTCluster,SportGTCompact} from './styles/SportGTCluster.jsx';
import {JdmAmberCluster,JdmAmberCompact} from './styles/JdmAmberCluster.jsx';
import {CyberNeonCluster,CyberNeonCompact} from './styles/CyberNeonCluster.jsx';
import {MinimalCluster,MinimalCompact} from './styles/MinimalCluster.jsx';
import {TrackCluster,TrackCompact} from './styles/TrackCluster.jsx';

const FULL={ 'digital-bar':DigitalBarCluster,'f1-shift':F1ShiftCluster,'sport-gt':SportGTCluster,'jdm-amber':JdmAmberCluster,'cyber-neon':CyberNeonCluster,'minimal':MinimalCluster,track:TrackCluster };
const COMPACT={ 'digital-bar':DigitalBarCompact,'f1-shift':F1ShiftCompact,'sport-gt':SportGTCompact,'jdm-amber':JdmAmberCompact,'cyber-neon':CyberNeonCompact,minimal:MinimalCompact,track:TrackCompact };

export function InstrumentCluster({lab,style}){
 const {t,simple}=useUi(),phone=usePhoneLayout();
 const normalized=normalizeClusterStyle(style);
 if(normalized==='classic')return <ClassicCluster lab={lab}/>;
 const m=makeTelemetry(lab);
 const compact=simple&&phone;
 const View=compact?COMPACT[normalized]:FULL[normalized];
 return <View m={m} t={t}/>;
}

// Re-exported for the cluster picker's next-button fallback.
export {CLUSTER_STYLE_IDS,nextClusterStyle};
