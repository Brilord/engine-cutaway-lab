// v4.3.0 Custom Engine Builder state hook: saved builds (create/rename/duplicate/delete) and the
// live custom engine object loaded into the 3D cutaway + solver. Storage stays in ui/customBuildStore.
import {useState,useCallback} from 'react';
import {getStorage} from '../../platform/storage.js';
import {readCustomBuilds,writeCustomBuilds,addCustomBuild,renameCustomBuild,duplicateCustomBuild,deleteCustomBuild} from '../../ui/customBuildStore.js';
import {normalizeCustomBuild,engineFromBuild} from '../../core/engine/customBuild.js';

export function useCustomBuilds(){
 const [builds,setBuilds]=useState(()=>readCustomBuilds(getStorage()));
 const [customEngine,setCustomEngine]=useState(null);
 const persist=useCallback(list=>{const saved=writeCustomBuilds(getStorage(),list);setBuilds(saved);return saved;},[]);
 const saveBuild=useCallback(input=>{const b=normalizeCustomBuild(input);persist(addCustomBuild(builds,b));return b;},[builds,persist]);
 const renameBuild=useCallback((id,name)=>{persist(renameCustomBuild(builds,id,name));},[builds,persist]);
 const duplicateBuild=useCallback(id=>{persist(duplicateCustomBuild(builds,id));},[builds,persist]);
 const deleteBuild=useCallback(id=>{persist(deleteCustomBuild(builds,id));if(customEngine?.customBuild?.id===id)setCustomEngine(null);},[builds,persist,customEngine]);
 const loadBuild=useCallback(input=>{const b=normalizeCustomBuild(input);const engine=engineFromBuild(b);setCustomEngine(engine);return engine;},[]);
 return {customBuilds:builds,customEngine,setCustomEngine,loadBuild,saveBuild,renameBuild,duplicateBuild,deleteBuild};
}
