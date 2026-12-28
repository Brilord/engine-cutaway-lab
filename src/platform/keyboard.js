// 모듈: platform/keyboard — 책임: 주행 키보드 바인딩(Space/ArrowUp 가속, ArrowDown/B 제동). 의존: DOM. 테스트: smoke
export function bindDrivingKeys({getConfig,accelerate,brake,releaseThrottle,releaseBrake,releaseAll}){
 const typing=e=>e.target?.closest?.('input,button,select,textarea,[contenteditable]');
 function down(e){
  if(e.repeat||typing(e)||document.querySelector('dialog[open]'))return;
  const c=getConfig();if(c.paused)return;
  if(e.code==='Space'||e.code==='ArrowUp'){e.preventDefault();if(c.ignition&&c.brake<.02)accelerate(1);}
  else if(e.code==='ArrowDown'||e.code==='KeyB'){e.preventDefault();brake(1);}
 }
 function up(e){if(['Space','ArrowUp'].includes(e.code))releaseThrottle();if(['ArrowDown','KeyB'].includes(e.code))releaseBrake();}
 window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',releaseAll);
 return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',releaseAll);};
}

