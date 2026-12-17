import {useEffect} from 'react';
// visualViewport accounts for dynamic browser chrome, keyboard and embedded WebViews.
// CSS owns sizing; this adapter only publishes the available height.
export function useCockpitViewport(){
 useEffect(()=>{
  const root=document.documentElement,viewport=window.visualViewport;
  const android=window.Capacitor?.getPlatform?.()==='android';
  if(android)root.style.setProperty('--native-bottom-clearance','24px');
  let frame=0;
  function update(){
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    const height=viewport&&Math.abs(viewport.scale-1)<.01?Math.min(window.innerHeight,viewport.height):window.innerHeight;
    root.style.setProperty('--visible-viewport-height',Math.max(0,Math.floor(height))+'px');
   });
  }
  update();window.addEventListener('resize',update);viewport?.addEventListener('resize',update);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',update);viewport?.removeEventListener('resize',update);root.style.removeProperty('--visible-viewport-height');root.style.removeProperty('--native-bottom-clearance');};
 },[]);
}
