// v3.12.0 shim — uiPrefs.js was split into src/ui/{i18n/*,prefs.js,status.js} and src/audio/prefs.js (see ARCHITECTURE.md).
// Kept for one release so existing imports stay valid; new code should import the domain module directly.
export {LANGS,normalizeLang,detectLanguage,STRINGS,translate} from './ui/i18n/index.js';
export {TERMS,termInfo} from './ui/i18n/terms.js';
export {quickTips} from './ui/i18n/tips.js';
export {VIEW_MODES,STORAGE_KEYS,normalizeMode,readUiPrefs,writeUiPref,CLUSTER_STYLE_IDS,DEFAULT_CLUSTER_STYLE,CLUSTER_STORAGE_KEY,normalizeClusterStyle,nextClusterStyle,readClusterStyle,writeClusterStyle,HAPTICS_STORAGE_KEY,readHapticsEnabled,writeHapticsEnabled,HAPTICS_INTENSITY_KEY,readHapticsIntensity,writeHapticsIntensity,PEDAL_CALIBRATION_KEY,readPedalCalibration,writePedalCalibration} from './ui/prefs.js';
export {statusBadges,statusSummary,shouldStartAudioOnIgnition} from './ui/status.js';
export {EXHAUST_STORAGE_KEY,readExhaustTuning,writeExhaustTuning,EXHAUST_SPACE_STORAGE_KEY,readExhaustSpace,writeExhaustSpace,ANTI_LAG_STORAGE_KEY,readAntiLag,writeAntiLag,MUFFLER_STORAGE_KEY,readMufflerTuning,writeMufflerTuning,MUFFLER_USER_STORAGE_KEY,MAX_USER_MUFFLERS,sanitizeUserMufflers,readMufflerUserPresets,writeMufflerUserPresets} from './audio/prefs.js';
export {CLUSTER_STYLES,CLUSTER_STYLE_META} from './features/cluster/registry.js';
