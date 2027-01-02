// v4.5.0 EV / hybrid battery pack thermal model + DC fast-charge simulation (pure).
// Lumped-capacity cell temperature: I²R-style heat proportional to battery power (higher loss
// while charging), passive convective cooling and an active coolant circuit above a threshold.
// Inputs are kW / °C / s; outputs are the next thermal state. No DOM, no RNG.
import {clamp} from '../math/physicsMath.js';

export const BATTERY_THERMAL=Object.freeze({
  ambientC:25, kJPerKPerKWh:8, minHeatCapacityKJ:20,
  dischargeHeatFrac:.028, chargeHeatFrac:.048, standbyHeatKW:.03,
  passiveKWPerK:.085, activeFromC:33, activeGainPerK:.55, activeFloorKW:.25,
  maxActiveShareKWh:.05, minActiveKW:.4, maxActiveKW:5,
  levelCoolBelow:36, levelWarmFrom:46, levelHotFrom:58, levelCriticalFrom:72,
  minTempC:-20, maxTempC:120,
});
const fin=(v,f=0)=>{const n=Number(v);return Number.isFinite(n)?n:f;};

export const batteryLevel=(tempC)=>{
  const t=fin(tempC,25);
  return t>=BATTERY_THERMAL.levelCriticalFrom?'critical':t>=BATTERY_THERMAL.levelHotFrom?'hot':t>=BATTERY_THERMAL.levelWarmFrom?'warm':t<BATTERY_THERMAL.levelCoolBelow?'cool':'normal';
};
export function batteryHeatCapacityKJ(batteryKWh){return Math.max(BATTERY_THERMAL.minHeatCapacityKJ,fin(batteryKWh,1.5)*BATTERY_THERMAL.kJPerKPerKWh);}
export function batteryThermalConfig(profile={}){
  const kWh=Math.max(.1,fin(profile?.batteryKWh,1.5));
  const maxActive=clamp(kWh*BATTERY_THERMAL.maxActiveShareKWh,BATTERY_THERMAL.minActiveKW,BATTERY_THERMAL.maxActiveKW);
  return {kWh,heatCapacityKJ:batteryHeatCapacityKJ(kWh),fastChargeKW:Math.max(0,fin(profile?.fastChargeKW,0)),maxActiveCoolingKW:maxActive};
}
// Initial thermal state for the selected powertrain (hybrid or pure EV). Non-hybrid engines: null.
export function initialBatteryThermal(engine,ambientC=BATTERY_THERMAL.ambientC){
  const ev=!!engine?.ev||!!engine?.vehicleProfile?.ev,hy=!!engine?.hybrid;
  if(!ev&&!hy)return null;
  const a=fin(ambientC,25);
  return {tempC:a,ambientC:a,heatKW:0,coolingKW:0,activeCooling:false,charging:false,chargeKW:0,level:batteryLevel(a)};
}
// DC fast-charge power available at a state of charge (tapered above 55 %, zero at 100 %).
export function fastChargePower(profile,soc){
  const cfg=batteryThermalConfig(profile),max=cfg.fastChargeKW,so=clamp(fin(soc,0),0,100);
  if(!(max>0)||so>=100)return 0;
  if(so<=55)return max;
  if(so<90)return max*(1-.8*(so-55)/35);
  return max*.2*(100-so)/10;
}
// Advance the pack thermal state by dt seconds. batteryKW: signed electrical battery power
// (positive = discharge, negative = charging from regen/engine); chargeKW: extra fast-charge input (kW, positive).
export function stepBatteryThermal(state,{batteryKW=0,chargeKW=0,ambientC,soc=null,coolingEnabled=true,dt=0,profile=null}={}){
  if(!state)return state;
  const cfg=profile?batteryThermalConfig(profile):null;
  const cap=cfg?cfg.heatCapacityKJ:batteryHeatCapacityKJ(1.5);
  const amb=Number.isFinite(+ambientC)?+ambientC:fin(state.ambientC,BATTERY_THERMAL.ambientC);
  const h=clamp(fin(dt,0),0,1);
  const bat=fin(batteryKW,0),chg=Math.max(0,fin(chargeKW,0));
  const dischargeKW=Math.max(0,bat), chargeInKW=chg+Math.max(0,-bat);
  const flow=dischargeKW+chargeInKW;
  const heatKW=flow>1e-6?dischargeKW*BATTERY_THERMAL.dischargeHeatFrac+chargeInKW*BATTERY_THERMAL.chargeHeatFrac+BATTERY_THERMAL.standbyHeatKW:0;
  const temp0=fin(state.tempC,amb),above=Math.max(0,temp0-amb);
  const maxActive=cfg?cfg.maxActiveCoolingKW:1;
  const canActive=!!coolingEnabled&&temp0>=BATTERY_THERMAL.activeFromC&&above>0;
  const activeKW=canActive?Math.min(maxActive,BATTERY_THERMAL.activeFloorKW+Math.max(0,temp0-BATTERY_THERMAL.activeFromC)*BATTERY_THERMAL.activeGainPerK):0;
  const passiveKW=above*BATTERY_THERMAL.passiveKWPerK;
  const coolingKW=Math.min(above*1.5+ (flow>0?0:0), passiveKW+activeKW);
  const nextTemp=clamp(temp0+(heatKW-coolingKW)*h/cap,BATTERY_THERMAL.minTempC,BATTERY_THERMAL.maxTempC);
  const charging=chargeInKW>0.05;
  return {tempC:+nextTemp.toFixed(4),ambientC:amb,heatKW:+heatKW.toFixed(3),coolingKW:+coolingKW.toFixed(3),activeCooling:activeKW>0&&above>0,
    charging,chargeKW:+chargeInKW.toFixed(2),soc:soc==null?null:clamp(fin(soc,0),0,100),level:batteryLevel(nextTemp)};
}
// View model for the HUD and 3D cutaway: level label key, heat balance and thermal bar share.
export function batteryThermalView(state){
  const s=state||{tempC:BATTERY_THERMAL.ambientC,heatKW:0,coolingKW:0,charging:false,chargeKW:0};
  const tempC=fin(s.tempC,25),level=s.level||batteryLevel(tempC);
  return {tempC:+tempC.toFixed(1),heatKW:fin(s.heatKW),coolingKW:fin(s.coolingKW),charging:!!s.charging,chargeKW:fin(s.chargeKW),
    activeCooling:!!s.activeCooling,level,levelKey:'battery.thermal.'+level,
    gauge:+clamp((tempC-BATTERY_THERMAL.ambientC)/(BATTERY_THERMAL.levelCriticalFrom-BATTERY_THERMAL.ambientC),0,1).toFixed(3),
    netKW:+(fin(s.heatKW)-fin(s.coolingKW)).toFixed(3)};
}
