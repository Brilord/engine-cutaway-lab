// 모듈: ui/status — 책임: 상태 배지·상태 요약·점화 시 오디오 시작 정책(순수 뷰 모델). 의존: 없음. 테스트: tests/v370-improvements.test.js
const clamp01=n=>Math.max(0,Math.min(1,Number.isFinite(+n)?+n:0));

// Turn live solver telemetry into five glanceable status badges.
// severity: ok | warn | danger | active | idle | na
export function statusBadges(state){
 const {spec={},bench={},power={},turbo={},vehicle={},boostLimit=0}=state||{};
 const ev=!!spec.evProfile;
 const thermal=bench.thermal||{},air=spec.coolingType==='air';
 const rawTemp=air?(thermal.blockTemp??bench.coolant):bench.coolant;
 const temp=Number.isFinite(rawTemp)?rawTemp:0;
 const warnT=air?180:110,dangerT=air?205:125,shutdown=!!thermal.shutdown;
 const tempSev=shutdown||temp>=dangerT?'danger':temp>=warnT?'warn':'ok';
 const tempStatus=shutdown?'badge.temp.shutdown':temp>=dangerT?'badge.temp.overheat':temp>=warnT?'badge.temp.hot':'badge.temp.ok';

 const knockNA=spec.fuel==='Diesel'||!!spec.rotary;
 const knock=knockNA?null:clamp01(bench.knock);
 const knockSev=knock==null?'na':knock>=.8?'danger':knock>=.55?'warn':'ok';
 const knockStatus=knock==null?'badge.knock.na':knock>=.8?'badge.knock.high':knock>=.55?'badge.knock.rising':'badge.knock.low';

 const fuelCut=!!power.fuelCut;
 const fuelSev=fuelCut?'warn':'ok';
 const fuelStatus=fuelCut?'badge.fuelCut.cut':'badge.fuelCut.flow';

 const fade=clamp01(vehicle.brakeFade);
 const fadeSev=fade>=.6?'danger':fade>=.25?'warn':'ok';
 const fadeStatus=fade>=.6?'badge.fade.hot':fade>=.25?'badge.fade.fading':'badge.fade.ok';

 const boost=Math.max(0,Number(turbo.boost)||0),limit=Math.max(.1,Number(boostLimit)||1),boostPct=clamp01(boost/limit);
 const boostSev=power.combustion&&boost>.05?'active':'idle';
 const boostStatus=boost<=.05?'badge.boost.idle':boostPct>=.85?'badge.boost.high':boostPct>=.3?'badge.boost.spool':'badge.boost.low';

 const tempBadge={id:'temp',term:'thermal',labelKey:'badge.temp',statusKey:tempStatus,sev:tempSev,value:Math.round(temp)+'°C',pct:clamp01(temp/(dangerT+15))};
 const fadeBadge={id:'brakeFade',term:'fade',labelKey:'badge.brakeFade',statusKey:fadeStatus,sev:fadeSev,value:Math.round(fade*100)+'%',pct:fade};
 // v4.0.0: pure EVs have no knock, fuel cut or boost — show temperature, battery charge and brakes instead.
 if(ev){const soc=clamp01((Number(power.soc??65))/100);const low=soc<.25;return [tempBadge,{id:'battery',term:'battery',labelKey:'badge.battery',statusKey:low?'badge.battery.low':'badge.battery.ok',sev:low?'warn':'ok',value:Math.round(soc*100)+'%',pct:soc},fadeBadge];}
 return [
  tempBadge,
  {id:'knock',term:'knock',labelKey:'badge.knock',statusKey:knockStatus,sev:knockSev,value:knock==null?'—':Math.round(knock*100)+'%',pct:knock??0},
  {id:'fuelCut',term:'fuelcut',labelKey:'badge.fuelCut',statusKey:fuelStatus,sev:fuelSev,value:fuelCut?'':'',pct:fuelCut?1:0},
  fadeBadge,
  {id:'boost',term:'boost',labelKey:'badge.boost',statusKey:boostStatus,sev:boostSev,value:boost.toFixed(2)+' bar',pct:boostPct},
 ];
}
// v3.7.0: the cluster footer stays quiet while everything is normal/active-nothing.
// Only warn/danger (and active boost) badges are surfaced; the rest fold into a popover.
export function statusSummary(badges=[]){
 const list=Array.isArray(badges)?badges.filter(Boolean):[];
 const isProblem=b=>b.sev==='warn'||b.sev==='danger';
 const isActive=b=>b.sev==='active';
 const problems=list.filter(isProblem),active=list.filter(isActive);
 const visible=list.filter(b=>isProblem(b)||isActive(b));
 return {quiet:visible.length===0,visible,problems,active,all:list};
}

// v3.7.0: pressing Start (ignition on) also starts engine audio unless the user has
// explicitly muted sound. One tap then gives both ignition and exhaust sound.
export function shouldStartAudioOnIgnition({ignition=false,sound=false,userMuted=false}={}){
 return !!ignition&&!sound&&!userMuted;
}
