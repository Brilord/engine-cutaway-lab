// v4.2.0 shareable PNG stats card renderer (Canvas 2D). drawStatsCard(ctx, model) is pure
// against any 2D-context-like object (unit-tested with a mock), and renderStatsCardCanvas()
// creates the real canvas in the browser for preview / PNG download.
export const CARD_SIZE=Object.freeze({w:1200,h:675});
const fmt=(v,d=1)=>Number.isFinite(+v)?(+v).toFixed(d):'—';
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function panel(ctx,x,y,w,h,fill,stroke){rr(ctx,x,y,w,h,14);ctx.fillStyle=fill;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle=stroke;ctx.stroke();}
function polyline(ctx,pts,x,y,w,h,color,width=3){if(!pts||pts.length<2)return;ctx.beginPath();pts.forEach(([px,py],i)=>{const X=x+px*w,Y=y+h-py*h;i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);});ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();}
function chartBox(ctx,{x,y,w,h,title,unit,series,accessor,color,maxValue,secondary}){ 
 panel(ctx,x,y,w,h,'#101826','#243349');
 ctx.fillStyle='#8ea4bf';ctx.font='600 13px ui-monospace,monospace';ctx.fillText(title,x+14,y+22);
 ctx.fillStyle='#e8eef7';ctx.font='700 15px ui-monospace,monospace';ctx.fillText(fmt(maxValue,0)+' '+unit,x+w-92,y+22);
 const gx=x+16,gy=y+36,gw=w-32,gh=h-52;
 ctx.strokeStyle='#1e2b3d';ctx.lineWidth=1;for(let i=0;i<=3;i++){const yy=gy+gh*i/3;ctx.beginPath();ctx.moveTo(gx,yy);ctx.lineTo(gx+gw,yy);ctx.stroke();}
 const n=series.length,span=Math.max(.01,series[n-1]?.t-series[0]?.t||1),t0=series[0]?.t||0,mx=Math.max(1,maxValue);
 const pts=series.map(s=>[(s.t-t0)/span,Math.min(1,(accessor(s)||0)/mx)]);
 polyline(ctx,pts,gx,gy,gw,gh,color,3);
 if(secondary){const pts2=series.map(s=>[(s.t-t0)/span,Math.min(1,(secondary.accessor(s)||0)/Math.max(1,secondary.maxValue))]);
  ctx.setLineDash([6,5]);polyline(ctx,pts2,gx,gy,gw,gh,secondary.color,2);ctx.setLineDash([]);}
 ctx.fillStyle='#7f93ad';ctx.font='500 12px ui-monospace,monospace';ctx.fillText('0 s',gx,gy+gh+15);const durTxt=fmt(span,1)+' s';ctx.fillText(durTxt,gx+gw-34,gy+gh+15);
}
export function drawStatsCard(ctx,model,W=CARD_SIZE.w,H=CARD_SIZE.h){
 const m=model||{},series=Array.isArray(m.series)?m.series:[],lap=m.lap&&Number.isFinite(+m.lap.lapTime)?m.lap:null;
 const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#0b1220');g.addColorStop(.55,'#111c2e');g.addColorStop(1,'#1a1524');
 ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 // accent top stripe
 const ag=ctx.createLinearGradient(0,0,W,0);ag.addColorStop(0,'#ff9a4d');ag.addColorStop(.5,'#ffd36e');ag.addColorStop(1,'#4dd0ff');
 ctx.fillStyle=ag;ctx.fillRect(0,0,W,5);
 // header
 ctx.fillStyle='#7f95b3';ctx.font='700 15px ui-monospace,monospace';ctx.fillText('ENGINE CUTAWAY LAB · RUN STATS CARD',44,52);
 ctx.fillStyle='#f4f8ff';ctx.font='800 42px system-ui,Segoe UI,sans-serif';ctx.fillText(String(m.engineName||'Engine').slice(0,42),44,102);
 ctx.fillStyle='#9fb4cf';ctx.font='600 17px system-ui,Segoe UI,sans-serif';
 ctx.fillText([m.vehicleName,m.transmissionName].filter(Boolean).join(' · ')||'Cutaway engine simulation',44,130);
 // right badge — v4.5.0 shows the finished time-attack lap time (and NEW BEST) when a lap was completed
 panel(ctx,W-238,36,194,58,'#162235','#314867');
 const lapTxt=lap?(Number(lap.lapTime)>=60?Math.floor(lap.lapTime/60)+':'+(lap.lapTime%60).toFixed(2).padStart(5,'0'):fmt(lap.lapTime,2)+' s'):null;
 ctx.fillStyle=lap?(lap.isNewBest?'#ffd36e':'#ffbe85'):'#ffbe85';ctx.font='800 '+(lapTxt&&lapTxt.length>7?19:26)+'px ui-monospace,monospace';ctx.fillText(lapTxt||fmt(m.duration,1)+' s',W-220,73);
 ctx.fillStyle='#8ea4bf';ctx.font='600 12px ui-monospace,monospace';ctx.fillText(lap?(lap.isNewBest?'TIME ATTACK · NEW BEST':'TIME ATTACK · LAP'):m.frames+' samples · replay',W-220,91);
 // stat tiles (6)
 const tiles=[
  {label:'PEAK POWER',value:fmt(m.peakHP,0)+' hp',sub:fmt(m.peakKW,1)+' kW',c:'#ff9a5a'},
  {label:'PEAK TORQUE',value:fmt(m.peakTorque,0)+' Nm',sub:'@ '+Math.round(m.maxRPM||0)+' max rpm',c:'#ffd36e'},
  {label:'TOP SPEED',value:fmt(m.topSpeedKmh,1),sub:'km/h',c:'#4dd0ff'},
  {label:'0–100 km/h',value:m.zeroTo100!=null?fmt(m.zeroTo100,2)+' s':'—',sub:m.zeroTo100!=null?'timed':'not reached',c:'#8ef0b4'},
  {label:'FUEL USED',value:fmt(m.fuelUsedL,3)+' L',sub:m.kmPerL!=null?fmt(m.kmPerL,2)+' km/L':'',c:'#c7a0ff'},
  {label:m.parallel?'ERS DEPLOYED':'TRIP',value:m.parallel&&m.ersDeployedWh!=null?fmt(m.ersDeployedWh/1000,1)+' kWh':fmt(m.distanceKm,2)+' km',sub:m.parallel?'MGU-K · DRS active':m.hybrid?'hybrid':'distance',c:'#ffa0c8'},
 ];
 const tw=(W-88-5*14)/6;
 tiles.forEach((t,i)=>{const x=44+i*(tw+14),y=154;
  panel(ctx,x,y,tw,108,'#111a29','#253449');
  ctx.fillStyle='#8095b0';ctx.font='700 11px ui-monospace,monospace';ctx.fillText(t.label,x+14,y+24);
  ctx.fillStyle=t.c;ctx.font='800 27px ui-monospace,monospace';ctx.fillText(t.value,x+14,y+62);
  ctx.fillStyle='#8296b2';ctx.font='600 12px ui-monospace,monospace';ctx.fillText(t.sub,x+14,y+86);
 });
 // charts
 const maxSpeed=Math.max(1,...series.map(s=>s.speed||0)),maxRpm=Math.max(1,...series.map(s=>s.rpm||0));
 const maxKw=Math.max(1,...series.map(s=>s.kw||0)),maxTq=Math.max(1,...series.map(s=>s.torque||0));
 const cw=(W-88-2*14)/3,cy=282,ch=300;
 chartBox(ctx,{x:44,y:cy,w:cw,h:ch,title:'SPEED',unit:'km/h',series,accessor:s=>s.speed,color:'#4dd0ff',maxValue:maxSpeed});
 chartBox(ctx,{x:44+cw+14,y:cy,w:cw,h:ch,title:'ENGINE RPM',unit:'rpm',series,accessor:s=>s.rpm,color:'#ffd36e',maxValue:maxRpm});
 chartBox(ctx,{x:44+2*(cw+14),y:cy,w:cw,h:ch,title:'POWER / TORQUE',unit:'kW·Nm',series,accessor:s=>s.kw,color:'#ff9a5a',maxValue:maxKw,secondary:{accessor:s=>s.torque,maxValue:maxTq,color:'#8ef0b4'}});
 // v4.5.0 time-attack sector strip: S1/S2/S3 sector times, delta to the previous best and the track name
 if(lap){
  const secs=Array.isArray(lap.sectorTimes)?lap.sectorTimes:[],deltas=Array.isArray(lap.sectorDeltas)?lap.sectorDeltas:[];
  const sx=44,sy=H-84,sw=(W-88-3*10)/4,sh=30;
  for(let i=0;i<3;i++){const x=sx+i*(sw+10);panel(ctx,x,sy,sw,sh,'#111a29','#253449');
   ctx.fillStyle='#8095b0';ctx.font='700 10px ui-monospace,monospace';ctx.fillText('S'+(i+1)+' SECTOR',x+10,sy+12);
   ctx.fillStyle='#e8eef7';ctx.font='700 13px ui-monospace,monospace';ctx.fillText(secs[i]!=null?fmt(secs[i],2)+' s':'—',x+10,sy+25);
   if(deltas[i]!=null){ctx.textAlign='right';ctx.fillStyle=deltas[i]<=0?'#8ef0b4':'#ff8a6c';ctx.fillText((deltas[i]>0?'+':deltas[i]<0?'−':'±')+Math.abs(deltas[i]).toFixed(2),x+sw-10,sy+25);ctx.textAlign='left';}}
  const bx=sx+3*(sw+10);panel(ctx,bx,sy,sw,sh,'#131c2c','#31405a');
  ctx.fillStyle='#8095b0';ctx.font='700 10px ui-monospace,monospace';ctx.fillText(String(lap.track||'flat').toUpperCase(),bx+10,sy+12);
  ctx.fillStyle=lap.isNewBest?'#ffd36e':'#4dd0ff';ctx.font='700 13px ui-monospace,monospace';ctx.fillText(lap.isNewBest?'NEW BEST LAP':(lap.deltaToBest!=null?(lap.deltaToBest>0?'+':'−')+Math.abs(lap.deltaToBest).toFixed(2)+' s vs best':fmt(lap.lapTime,2)+' s lap'),bx+10,sy+25);
 }
 // footer legend + note
 ctx.fillStyle='#ff9a5a';ctx.fillRect(44,H-42,14,4);ctx.fillStyle='#8ea4bf';ctx.font='600 12px ui-monospace,monospace';ctx.fillText('Power (kW)',64,H-36);
 ctx.fillStyle='#8ef0b4';ctx.fillRect(170,H-42,14,4);ctx.fillStyle='#8ea4bf';ctx.fillText('Torque (Nm, dashed)',190,H-36);
 ctx.textAlign='right';ctx.fillText('Educational simulation · recorded telemetry',W-44,H-36);ctx.textAlign='left';
 return {width:W,height:H,tiles:tiles.length};
}
// Browser helper: render the card to a real <canvas>. Uses the DOM only when called.
export function renderStatsCardCanvas(model){
 const {w,h}=CARD_SIZE;
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');
 drawStatsCard(ctx,model,w,h);
 return canvas;
}
export function statsCardDataUrl(model){
 try{return renderStatsCardCanvas(model).toDataURL('image/png');}catch{return null;}
}
