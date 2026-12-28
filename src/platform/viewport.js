// 모듈: platform/viewport — 책임: visualViewport 기준 --visible-viewport-height 발행(모바일 주소창/키보드 대응). 의존: react 훅.
import {useEffect} from 'react';
// visualViewport accounts for dynamic browser chrome, keyboard and embedded WebViews.
// CSS owns sizing; this adapter only publishes the available height.
export function useCockpitViewport(){
 useEffect(()=>{
  const root=document.documentElement,viewport=window.visualViewport;
  const android=window.Capacitor?.getPlatform?.()==='android';
  if(android)root.style.setProperty('--native-bottom-clearance','24px');
  function update(){
   const height=viewport&&Math.abs(viewport.scale-1)<.01?Math.min(window.innerHeight,viewport.height):window.innerHeight;
   const value=Math.max(0,Math.floor(height))+'px';
   // Update before the next render; a delayed animation frame can leave the
   // old portrait height active after a landscape resize.
   if(root.style.getPropertyValue('--visible-viewport-height')!==value)root.style.setProperty('--visible-viewport-height',value);
  }
  update();window.addEventListener('resize',update);viewport?.addEventListener('resize',update);
  return()=>{window.removeEventListener('resize',update);viewport?.removeEventListener('resize',update);root.style.removeProperty('--visible-viewport-height');root.style.removeProperty('--native-bottom-clearance');};
 },[]);
}
