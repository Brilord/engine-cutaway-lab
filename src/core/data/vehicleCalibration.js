// Versioned reduced-order parameters, not OEM maps. The primary acceleration
// and braking fixtures are fit targets; extra acceleration checkpoints and
// related-trim highway observations are comparison data, not validation claims.
const mtMethod='https://www.motortrend.com/about-us/how-motortrend-tests-cars';
const elantra='https://www.motortrend.com/reviews/2025-hyundai-elantra-n-dct-first-test-review';
const mustang='https://www.motortrend.com/features/2024-ford-mustang-gt-dark-horse-ecoboost-s650-0-60-mph-quarter-mile-acceleration';
const bugatti='https://bugatti-newsroom.imgix.net/6670487131d99cf64fc74076/211122_BU_Chiron%20ENG-1.pdf';
const priusCD='https://www.caranddriver.com/toyota/prius-2024';
const priusMT='https://www.motortrend.com/reviews/2023-toyota-prius-xle-first-test-review';
const bmwCD='https://www.caranddriver.com/reviews/a43316298/2023-bmw-m340i-xdrive-by-the-numbers/';
const mpg=(city,highway,combined,url)=>({label:'EPA city / highway / combined',value:[city,highway,combined].join(' / ')+' mpg US',url});
const wltp=(value,url)=>({label:'WLTP combined',value:value+' L/100 km',url});
const brake=(speed,meters,basis,url,proxy=false)=>({speed,meters,basis,url,proxy});
const mph=x=>x*1.609344;
const rx7CD='https://www.caranddriver.com/reviews/comparison-test/a32405949/comparison-test-1993-toyota-supra-vs-the-best-sports-cars-of-the-early-1990s/';
const c812='https://www.caranddriver.com/reviews/a22792556/2018-ferrari-812-superfast-by-the-numbers/';
export const CALIBRATION={
 'elantra-n':{launchRPM:3200,stallRPM:3000,fullBoostRPM:2450,shiftSeconds:.09,shiftTransfer:.7,grip:1.18,frontWeight:.64,brakeMu:1.12,rolloutM:.3048,preboost:.85,
  accelerationBasis:'Warm, preloaded launch and MotorTrend 1-ft rollout; test car had 286 hp overboost, model retains 276 hp rating.',methodUrl:mtMethod,
  brake:brake(mph(60),105*.3048,'MotorTrend 2025 DCT, 60–0 mph',elantra),
  checks:[{distance:402.336,seconds:13.3,trapKmh:mph(106.7),label:'¼ mile',url:elantra}],
  economy:mpg(20,27,23,elantra),cruise:{speed:mph(75),mpg:37,basis:'2023 DCT (related year; different rating)',url:'https://www.caranddriver.com/reviews/a44272251/2023-hyundai-elantra-n-by-the-numbers/'},fuel:{idleLph:.75,efficiency:.34}},
 'm340i':{downforceArea:1.05,launchRPM:1800,stallRPM:2300,fullBoostRPM:2500,shiftSeconds:.22,shiftTransfer:.25,grip:1.03,brakeMu:1.01,rolloutM:0,preboost:0,
  accelerationBasis:'Warm preloaded launch, standing-start timing; launch RPM estimated.',
  brake:brake(mph(70),157*.3048,'Car and Driver 2023 US xDrive on 19-inch tires (related year/market)',bmwCD,true),
  brakeChecks:[brake(mph(100),310*.3048,'Car and Driver 2023 US xDrive (related year/market)',bmwCD,true)],
  checks:[{speed:mph(60),seconds:3.7,label:'0–60 mph',url:bmwCD,proxy:true,rollout:true},{speed:mph(100),seconds:9.5,label:'0–100 mph',url:bmwCD,proxy:true,rollout:true},{distance:402.336,seconds:12.2,trapKmh:mph(112),label:'¼ mile',url:bmwCD,proxy:true,rollout:true},{speed:mph(130),seconds:17,label:'0–130 mph',url:bmwCD,proxy:true,rollout:true}],economy:wltp('7.8–8.5','https://www.press.bmwgroup.com/global/article/attachment/T0442333EN/620072#page=14'),
  cruise:{speed:mph(75),mpg:33,basis:'2023 US xDrive (related year/market)',url:bmwCD},fuel:{idleLph:1.0,efficiency:.34}},
 'mustang-gt':{launchRPM:2000,stallRPM:2800,shiftSeconds:.12,shiftTransfer:.55,grip:1.17,brakeMu:1.18,rolloutM:.3048,preboost:0,
  accelerationBasis:'MotorTrend brake-torqued launch at about 2,000 RPM, 1-ft rollout.',methodUrl:mtMethod,
  brake:brake(mph(60),99*.3048,'MotorTrend 2024 automatic convertible, 60–0 mph','https://www.motortrend.com/features/2024-ford-mustang-coty-review'),
  checks:[{speed:mph(30),seconds:1.6,label:'0–30 mph',url:mustang},{speed:mph(80),seconds:6,label:'0–80 mph',url:mustang},{speed:mph(100),seconds:8.9,label:'0–100 mph',url:mustang},{distance:402.336,seconds:12.2,trapKmh:mph(116.8),label:'¼ mile',url:mustang}],
  economy:mpg(15,24,18,'https://www.motortrend.com/features/2024-ford-mustang-coty-review'),
  cruise:{speed:mph(75),mpg:24,basis:'2024 GT manual coupe (different body/transmission)',url:'https://www.caranddriver.com/reviews/a44892132/2024-ford-mustang-gt-test/'},fuel:{idleLph:1.65,efficiency:.32}},
 'chiron':{downforceArea:1.0,launchRPM:3500,stallRPM:3500,fullBoostRPM:2500,shiftSeconds:.18,shiftTransfer:0,grip:1.30,brakeMu:1.21,rolloutM:0,preboost:.9,airBrakeCdA:.60*2.05,airBrakeLiftArea:.85,brakePowerLimitKW:1200,
  accelerationBasis:'Warm preloaded launch, standing-start timing; launch RPM estimated.',
  brake:brake(100,31.4,'Bugatti technical sheet, 100–0 km/h',bugatti),
  brakeChecks:[brake(200,114,'Bugatti technical sheet',bugatti),brake(300,247,'Bugatti technical sheet',bugatti),{...brake(400,491,'Bugatti technical sheet',bugatti),fit:true}],
  checks:[{speed:200,seconds:6.1,label:'0–200 km/h',url:bugatti},{speed:300,seconds:13.1,label:'0–300 km/h',url:bugatti},{speed:400,seconds:32.6,label:'0–400 km/h',url:bugatti,fit:true}],
  economy:wltp('25.19',bugatti),fuel:{idleLph:2.8,efficiency:.30}},
 'gt3-992':{launchRPM:6500,stallRPM:6500,shiftSeconds:.05,shiftTransfer:.1,grip:1.17,frontWeight:.39,brakeMu:1.18,rolloutM:0,preboost:0,
  accelerationBasis:'Porsche published 0–100 km/h with launch control; no rollout.',
  brake:brake(mph(70),133*.3048,'Car and Driver 2022 911 GT3 PDK (Cup 2 R tires), 70–0 mph','https://www.caranddriver.com/reviews/a36164987/2022-porsche-911-gt3-drive/'),
  brakeChecks:[brake(mph(100),262*.3048,'Car and Driver 2022 911 GT3 PDK (Cup 2 R tires)',  'https://www.caranddriver.com/reviews/a36164987/2022-porsche-911-gt3-drive/')],
  checks:[{speed:160,seconds:7,label:'0–160 km/h',url:'https://www.newsroom.porsche.it/dam/jcr:ca1882c7-1588-4a2e-995c-fe19ef1281fc/pag-911-gt3-pdk-en.pdf'},{speed:200,seconds:10.8,label:'0–200 km/h',url:'https://newsroom.porsche.com/dam/jcr:fb50dab0-0b3d-4b2d-b4d7-70e42fc381cf/PAG_992_GT3_EN.pdf'},{speed:mph(60),seconds:3.2,label:'0–60 mph',url:'https://www.newsroom.porsche.it/dam/jcr:ca1882c7-1588-4a2e-995c-fe19ef1281fc/pag-911-gt3-pdk-en.pdf'}],
  economy:mpg(15,19,17,'https://www.caranddriver.com/porsche/911-gt3-gt3-rs-2022'),
  cruise:{speed:mph(75),mpg:24,basis:'2022 911 GT3 Touring PDK, 75 mph (different body/tires)',url:'https://www.caranddriver.com/reviews/a41180942/2022-porsche-911-gt3-touring-pdk-by-the-numbers/'},fuel:{idleLph:1.2,efficiency:.36}},
 'g70-33t':{launchRPM:2200,stallRPM:2400,fullBoostRPM:2000,shiftSeconds:.14,shiftTransfer:.35,grip:.62,brakeMu:.89,rolloutM:.3048,preboost:.7,
  accelerationBasis:'Car and Driver 2022 G70 3.3T AWD test with 1-ft rollout; launch RPM estimated.',
  brake:brake(mph(70),178*.3048,'Car and Driver 2022 G70 3.3T AWD, 70–0 mph','https://www.caranddriver.com/genesis/g70-2023'),
  checks:[{speed:mph(100),seconds:11.4,label:'0–100 mph',url:'https://www.caranddriver.com/genesis/g70-2023',rollout:true},{distance:402.336,seconds:13.1,trapKmh:mph(109),label:'¼ mile',url:'https://www.caranddriver.com/genesis/g70-2023',rollout:true},{speed:mph(130),seconds:19.7,label:'0–130 mph',url:'https://www.caranddriver.com/genesis/g70-2023',rollout:true}],
  economy:mpg(17,25,20,'https://www.caranddriver.com/genesis/g70-2023'),
  cruise:{speed:mph(75),mpg:34,basis:'Car and Driver 75 mph highway route (2022 3.3T AWD)',url:'https://www.caranddriver.com/genesis/g70-2023'},fuel:{idleLph:1.15,efficiency:.38}},
 'prius-le':{launchRPM:800,grip:.95,brakeMu:.9,rolloutM:0,preboost:0,launchForce:6000,
  accelerationBasis:'Toyota estimated standing start, warm engine and 65% battery SOC; approximate hybrid controller.',
  brake:brake(mph(60),132*.3048,'MotorTrend 2023 Prius Limited FWD (different trim and tires)','https://www.motortrend.com/features/toyota-prius-hybrid-2024-car-of-the-year',true),
  checks:[{distance:402.336,seconds:15.5,trapKmh:mph(91.7),label:'¼ mile',url:priusMT,proxy:true,rollout:true},{speed:mph(100),seconds:18.8,label:'0–100 mph',url:priusCD,proxy:true,rollout:true}],cruise:{speed:mph(75),mpg:49,basis:'2023 Prius (related trim)',url:priusCD},economy:mpg(57,56,57,'https://www.toyota.com/content/dam/toyota/toyota-fleet-vehicles/pdf/2024_Fleet_Guide.pdf#page=47'),fuel:{idleLph:.55,efficiency:.40}},
 // v3.18.0 pure-EV calibrations: no idle/rollout, battery SOC starts at 90 %, grip and brake
 // targets are representative dry-road assumptions.
 'tesla-m3p':{launchRPM:0,grip:1.14,brakeMu:1.14,rolloutM:0,preboost:0,
  accelerationBasis:'Standing-start dual-motor estimate; instant electric torque limited by tire grip and battery/motor power.',
  brake:brake(100,34,'Representative dry 100–0 km/h estimate for a dual-motor EV (model assumption)','https://www.tesla.com/model3',true),
  checks:[],fuel:{idleLph:0,efficiency:.90}},
 'tesla-ms-plaid':{launchRPM:0,grip:1.28,brakeMu:1.16,rolloutM:0,preboost:0,
  accelerationBasis:'Standing-start tri-motor estimate; traction- and power-limited launch.',
  brake:brake(100,32.5,'Representative dry 100–0 km/h estimate for a tri-motor EV (model assumption)','https://www.tesla.com/models',true),
  checks:[],fuel:{idleLph:0,efficiency:.90}},
 // v3.19.0 rotary (13B-REW Spirit R) and high-rev NA V12 (812 Superfast) calibrations.
 'rx7-fd':{launchRPM:4000,stallRPM:4000,fullBoostRPM:2200,shiftSeconds:.28,shiftTransfer:.5,grip:.97,brakeMu:1.02,rolloutM:0,preboost:.6,
  accelerationBasis:'Mazda claimed 0–60 mph 5.1 s for the 1999 Type RS 280 PS; launch RPM, clutch slip and brake torque are estimated.',
  brake:brake(mph(70),156*.3048,'Car and Driver 1993 RX-7 R1 (255 hp, 2,840 lb), 70–0 mph — related earlier model; Spirit R added larger drilled rotors',rx7CD,true),
  checks:[],economy:mpg(17,25,18,rx7CD),fuel:{idleLph:.75,efficiency:.30}},
 'ferrari-812':{launchRPM:4200,stallRPM:4200,shiftSeconds:.12,shiftTransfer:0,grip:1.42,brakeMu:1.13,rolloutM:.3048,preboost:0,
  accelerationBasis:'Car and Driver 2018 test, 0–60 mph 2.7 s omitting the 1-ft rollout; launch-control preloaded launch.',
  brake:brake(mph(70),142*.3048,'Car and Driver 2018 812 Superfast, 70–0 mph (carbon-ceramic brakes, Pirelli P Zero PZ4)',c812),
  checks:[{speed:mph(100),seconds:5.7,label:'0–100 mph',url:c812,rollout:true},{speed:mph(130),seconds:9.2,label:'0–130 mph',url:c812,rollout:true},{speed:mph(150),seconds:12.6,label:'0–150 mph',url:c812,rollout:true},{distance:402.336,seconds:10.4,trapKmh:mph(138),label:'¼ mile',url:c812,rollout:true}],
  economy:mpg(12,16,13,c812),cruise:{speed:mph(75),mpg:17,basis:'Model estimate for 7th-gear 75 mph cruise (EPA highway 16 mpg)',url:c812},fuel:{idleLph:1.4,efficiency:.36}}
};
