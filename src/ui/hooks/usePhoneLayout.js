// Module: ui/hooks/usePhoneLayout — matches phone layouts (narrow or coarse-pointer short screens) for compact clusters.
import {useEffect,useState} from 'react';
export function usePhoneLayout(){
 const query='(max-width:900px), (pointer:coarse) and (max-height:600px)';
 const read=()=>typeof window!=='undefined'&&!!window.matchMedia&&window.matchMedia(query).matches;
 const [phone,setPhone]=useState(read);
 useEffect(()=>{
  if(typeof window==='undefined'||!window.matchMedia)return;
  const mq=window.matchMedia(query),update=()=>setPhone(mq.matches);
  update();mq.addEventListener?.('change',update);
  return()=>mq.removeEventListener?.('change',update);
 },[]);
 return phone;
}

// v3.8.0: one of eight live instrument cluster styles. Classic keeps the original
// twin-dial markup (and CSS); the other seven have a full layout and a compact
