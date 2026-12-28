// 모듈: features/cluster/registry — 책임: 계기판 스타일 메타(이름·설명 키). 의존: ui/prefs(스타일 ID). 테스트: tests/v380-improvements.test.js
import {CLUSTER_STYLE_IDS,DEFAULT_CLUSTER_STYLE,CLUSTER_STORAGE_KEY,normalizeClusterStyle,nextClusterStyle,readClusterStyle,writeClusterStyle} from '../../ui/prefs.js';
export {CLUSTER_STYLE_IDS,DEFAULT_CLUSTER_STYLE,CLUSTER_STORAGE_KEY,normalizeClusterStyle,nextClusterStyle,readClusterStyle,writeClusterStyle};

export const CLUSTER_STYLES=CLUSTER_STYLE_IDS.map(id=>({
 id,
 nameKey:'cluster.style.'+id,
 shortKey:'cluster.style.'+id+'.short',
 descKey:'cluster.style.'+id+'.desc',
}));
export const CLUSTER_STYLE_META=Object.fromEntries(CLUSTER_STYLES.map(s=>[s.id,s]));
