// v3.12.0 shim — clusterStyles.js was split into src/features/cluster/{registry.js,clusterMath.js} and src/ui/prefs.js (see ARCHITECTURE.md).
// Kept for one release so existing imports stay valid; new code should import the domain module directly.
export {CLUSTER_STYLE_IDS,DEFAULT_CLUSTER_STYLE,CLUSTER_STORAGE_KEY,normalizeClusterStyle,nextClusterStyle,readClusterStyle,writeClusterStyle} from './ui/prefs.js';
export {CLUSTER_STYLES,CLUSTER_STYLE_META} from './features/cluster/registry.js';
export * from './features/cluster/clusterMath.js';
