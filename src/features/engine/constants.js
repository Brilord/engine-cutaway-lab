// Module: features/engine/constants — number formatting, phase labels and engine-console tabs.
export const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:1});
export const PHASE={stalled:'STALLED',off:'OFF',cranking:'CRANKING',running:'RUNNING',stopping:'STOPPING',standby:'AUTO STOP / READY',ev:'EV DRIVE'};
export const TABS=[['engine','Engines','layers'],['power','Power','gauge'],['view','View','view'],['cycle','Cycle','cycle'],['monitor','Monitor','monitor']];
