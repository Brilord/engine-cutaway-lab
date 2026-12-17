import {useRef,useEffect} from 'react';
export function useMomentaryPedal({value,onChange,onRelease,disabled}){
 const active=useRef(null);
 const release=()=>{active.current=null;onRelease();};
 useEffect(()=>{if(disabled&&active.current!==null)release();},[disabled]);
 const down=e=>{if(disabled||active.current!==null||e.button!==0)return;e.preventDefault();active.current={id:e.pointerId,y:e.clientY};try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}onChange(1);};
 const move=e=>{const a=active.current;if(!a||a.id!==e.pointerId)return;const h=Math.max(70,e.currentTarget.getBoundingClientRect().height);onChange(Math.max(0,Math.min(1,1-(e.clientY-a.y)/h)));};
 const end=e=>{if(active.current?.id===e.pointerId)release();};
 const keyDown=e=>{if(!disabled&&!e.repeat&&['Space','Enter'].includes(e.code)){e.preventDefault();onChange(1);}};
 const keyUp=e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();release();}};
 return {onPointerDown:down,onPointerMove:move,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end,onKeyDown:keyDown,onKeyUp:keyUp,onBlur:release};
}
