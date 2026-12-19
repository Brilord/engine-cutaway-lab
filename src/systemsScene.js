import * as THREE from 'three';
const TAU=Math.PI*2;
const mesh=(p,g,m,x=0,y=0,z=0)=>{const a=new THREE.Mesh(g,m);a.position.set(x,y,z);p.add(a);return a;};
const mat=(c)=>new THREE.MeshStandardMaterial({color:c,metalness:.55,roughness:.32});
function pipe(p,points,r,m){const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));mesh(p,new THREE.TubeGeometry(curve,36,r,8,false),m);return curve;}
function flow(p,curve,color){const g=new THREE.Group();p.add(g);const m=new THREE.MeshBasicMaterial({color});const dots=Array.from({length:6},()=>mesh(g,new THREE.SphereGeometry(.04,8,6),m));return {curve,dots,material:m,phase:0};}
export function buildSystems(root,span,engine){
 const group=new THREE.Group();root.add(group);const steel=mat(0x8495a4),dark=mat(0x303b48),copper=mat(0xba8850),blue=mat(0x32728d),oil=mat(0x887033),hot=mat(0x9a553b);
 const x=-Math.max(.7,span/2+.85);
 const rad=mesh(group,new THREE.BoxGeometry(.22,1.2,1.15),dark,x,1,-.35);
 for(let i=0;i<10;i++)mesh(group,new THREE.BoxGeometry(.26,.025,1.1),steel,x,.49+i*.11,-.35);
 const fan=new THREE.Group();group.add(fan);fan.position.set(x-.18,1,-.35);for(let i=0;i<5;i++){let a=i*TAU/5;const b=mesh(fan,new THREE.BoxGeometry(.08,.45,.12),steel,0,.25*Math.cos(a),.25*Math.sin(a));b.rotation.x=a+.25;}
 const pump=mesh(group,new THREE.CylinderGeometry(.22,.22,.20,24),steel,x,.05,.15);pump.rotation.z=Math.PI/2;
 const hotCoolant=mat(0x9c5944),coldCoolant=mat(0x32728d);
 const returnPipe=pipe(group,[[0,1.1,-.82],[x+.4,1.65,-.8],[x,1.55,-.35]],.07,hotCoolant);
 const supplyPipe=pipe(group,[[x,.45,-.35],[x,.05,.15],[x+.4,.1,-.82],[0,.15,-.82],[0,1.1,-.82]],.07,coldCoolant);
 const lubricant=pipe(group,[[x,.05,.15],[x+.2,-.56,.4],[0,-.65,.4],[Math.max(.45,span/2),-.48,.4],[Math.max(.45,span/2),.3,.4]],.045,oil);
 const intake=pipe(group,[[x,1.8,.55],[x+.55,2.65,.45],[0,2.72,.44],[Math.max(.45,span/2),2.62,.4]],.065,blue);
 const exhaust=pipe(group,[[Math.max(.45,span/2),2.1,-.5],[0,1.95,-.65],[x,1.75,-.9]],.065,hot);
 const cams=[];
 if(!engine.rotary&&!engine.twoStroke&&!engine.radial&&!engine.bankAngle){for(const z of [-.22,.22]){const shaft=new THREE.Group();group.add(shaft);shaft.position.set(0,2.88,z);const m=mesh(shaft,new THREE.CylinderGeometry(.065,.065,span+1.0,20),steel);m.rotation.z=Math.PI/2;for(let i=0;i<engine.order.length;i++){const l=mesh(shaft,new THREE.BoxGeometry(.13,.26,.16),copper,(i-(engine.order.length-1)/2)*1.02,0,0);l.rotation.x=i*TAU/engine.order.length;}cams.push(shaft);}const chain=mesh(group,new THREE.TorusGeometry(.48,.045,8,36),copper,x+.1,2.4,0);chain.rotation.y=Math.PI/2;}
 return {group,fan,cams,hotCoolant,coldCoolant,flows:[flow(group,returnPipe,0xff875e),flow(group,supplyPipe,0x55ceff),flow(group,lubricant,0xffc65a),flow(group,intake,0x67dcff),flow(group,exhaust,0xff9258)],t:0};
}
const coldFlow=new THREE.Color(0x55ceff),hotFlow=new THREE.Color(0xff754f);
export function updateSystems(s,state,angle,dt){
 if(!state)return;
 s.group.visible=state.tune.systems&&(!state.spec?.coolingType||state.spec.coolingType==="liquid");
 if(!s.group.visible)return;
 const t=state.bench.thermal,fan=t?.fan??state.tune.cooling,liters=Math.max(.2,state.spec?.liters||1);
 s.t+=dt;s.fan.rotation.x+=dt*24*fan;
 s.cams.forEach(c=>c.rotation.x=angle/2+state.tune.valveTiming*Math.PI/180);
 const running=state.rpm>0,flowRate=Math.min(1.5,(t?.radiatorLpm||0)/(liters*38));
 const tempColor=(m,temp)=>m.color.copy(coldFlow).lerp(hotFlow,Math.max(0,Math.min(1,(temp-35)/80)));
 tempColor(s.hotCoolant,state.bench.coolant);tempColor(s.coldCoolant,t?.radiatorOutlet??state.bench.coolant);
 tempColor(s.flows[0].material,state.bench.coolant);tempColor(s.flows[1].material,t?.radiatorOutlet??state.bench.coolant);
 for(let j=0;j<s.flows.length;j++){
  const f=s.flows[j],cooling=j<2,active=cooling?flowRate>.005:running&&(j!==2||state.bench.oilPressure>0);
  f.phase=(f.phase+dt*(cooling?flowRate*.55:.2+j*.08))%1;
  f.dots.forEach((d,i)=>{d.visible=active;d.position.copy(f.curve.getPoint((f.phase+i/f.dots.length)%1));});
 }
}

export function buildRotary(root){const rotors=[];const steel=mat(0xbac9d5),glass=new THREE.MeshStandardMaterial({color:0x7fa9c0,transparent:true,opacity:.22,side:THREE.DoubleSide,depthWrite:false});
 for(let i=0;i<2;i++){const g=new THREE.Group();root.add(g);g.position.x=(i-.5)*1.35;const contour=new THREE.Shape();for(let j=0;j<=100;j++){const a=j/100*TAU,y=1.0*Math.cos(a)+.18*Math.cos(3*a),z=1.0*Math.sin(a)+.18*Math.sin(3*a);j===0?contour.moveTo(y,z):contour.lineTo(y,z);}const housing=mesh(g,new THREE.ExtrudeGeometry(contour,{depth:.55,bevelEnabled:false}),glass,0,1.2,0);housing.rotation.y=Math.PI/2;
 const sh=new THREE.Shape();for(let j=0;j<=3;j++){const a=j/3*TAU;const x=.82*Math.cos(a),y=.82*Math.sin(a);if(j===0)sh.moveTo(x,y);else sh.lineTo(x,y);}const rotor=new THREE.Group();g.add(rotor);const body=mesh(rotor,new THREE.ExtrudeGeometry(sh,{depth:.42,bevelEnabled:true,bevelSize:.09,bevelThickness:.05,bevelSegments:2}),steel);body.rotation.y=Math.PI/2;rotors.push(rotor);}
 return rotors;}
export function updateRotary(rotors,angle){rotors.forEach((r,i)=>{const a=angle+i*Math.PI;r.position.set(.05,1.2+.18*Math.cos(a),.18*Math.sin(a));r.rotation.x=a/3;});}
