import {useRef,useEffect} from 'react';
export function useMomentaryPedal({value,onChange,onRelease,disabled}){
 const active=useRef(null);
 // v3.11: keep the latest release callback so an unmount while pressed still releases the pedal
 // (a stuck throttle after switching screens/engines), and ignore non-primary pointers.
 const releaseRef=useRef(onRelease);releaseRef.current=onRelease;
 const changeRef=useRef(onChange);changeRef.current=onChange;
 const release=()=>{if(active.current===null)return;active.current=null;releaseRef.current?.();};
 useEffect(()=>{if(disabled&&active.current!==null)release();},[disabled]);
 useEffect(()=>()=>{if(active.current!==null){active.current=null;releaseRef.current?.();}},[]);
 const down=e=>{if(disabled||active.current!==null||e.button!==0||e.isPrimary===false)return;e.preventDefault();active.current={id:e.pointerId,y:e.clientY};try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}changeRef.current(1);};
 const move=e=>{const a=active.current;if(!a||a.id!==e.pointerId)return;if(Math.abs(e.clientY-a.y)<8)return;const rect=e.currentTarget.getBoundingClientRect();const top=rect?.top??0,h=Math.max(56,rect?.height||70);changeRef.current(Math.max(0,Math.min(1,(e.clientY-top)/h)));};
 const end=e=>{if(active.current?.id===e.pointerId)release();};
 const keyDown=e=>{if(!disabled&&!e.repeat&&['Space','Enter'].includes(e.code)){e.preventDefault();if(active.current===null){active.current={id:'key',y:0};changeRef.current(1);}}};
 const keyUp=e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();if(active.current?.id==='key')release();}};
 const blur=()=>{if(active.current!==null)release();};
 const contextMenu=e=>e.preventDefault();
 return {onPointerDown:down,onPointerMove:move,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end,onKeyDown:keyDown,onKeyUp:keyUp,onBlur:blur,onContextMenu:contextMenu};
}
