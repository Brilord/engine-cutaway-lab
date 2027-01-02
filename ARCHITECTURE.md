# Engine Cutaway Lab — Architecture (v4.5.0)

AI와 사람이 **변경 유형별로 열어볼 파일 2~3개**를 바로 고를 수 있게 만든 모듈 지도다.
v3.12.0(1단계, 동작 무변경)에서 기반을 잡고, v3.13.0 버그 감사·`render/mechanics`, v3.14.0 감사 3차, v3.15.0 점진 가속 페달·햅틱, v3.16.0 Tuning Workshop, v3.17.0 전 동력계 소리·모바일 아날로그 계기판, v3.18.0 하이브리드 다단 기어·순수 EV(`core/drivetrain/ev.js`)·모터 소음 감소, v3.19.0 로터리 Wankel 3D(`render/assemblies/rotaryScene.js`)·V12 812를 거쳐, **v3.20.0에서 모듈화 2~4단계를 완료**했다: 오디오 플레이어(`audio/player/*`), 렌더 어댑터(`render/fx/*`, `render/EngineScene.js`, `render/mechanics/*`, `render/model/*`, `render/assemblies/*`), UI·컨트롤러(`features/*`, `app/shell/*`, `app/workspaces/*`, `app/dialogs/*`, `app/controller/*`)를 분해하고 **모든 `src/` 파일에 레이어·크기·고아 가드**를 강제한다.

## 1. 레이어 (한 장)

```
platform → core → {audio/model, audio/prefs, audio/player, audio/offline, render} → features → ui → app → main.jsx
                                     (render = model + fx + mechanics + assemblies, THREE only)
```

아래에서 위로만 import 한다(역방향 금지). v3.20.0부터 `tests/architecture.test.js`와 `npm run modules`가 **모든 파일**을 검사한다.
레거시 호환 shim(`src/audio.js` 등 루트의 얇은 re-export 파일)은 테스트/스크립트 전용 진입점으로만 남는다.

| 레이어 | 경로 | import 가능 | 금지 |
|---|---|---|---|
| **core** | `src/core/` | core 내부만 | react, three, DOM(`document`/`window`/`localStorage`), WebAudio |
| **audio/model** | `src/audio/model/` | core, 같은 모듈 | DOM, WebAudio, react, three |
| **audio/prefs** | `src/audio/prefs.js` | core, audio/model, platform | DOM 직접 접근 |
| **audio/player** | `src/audio/player/` | core, audio/model, audio/prefs, platform, 같은 모듈 | react, three |
| **audio/offline** | `src/audio/offline/` | core, audio/model, 같은 모듈 | DOM, react (Node 테스트·스크립트 전용) |
| **render** | `src/render/` | core, render 내부, `three` | react, WebAudio, audio, ui, features |
| **platform** | `src/platform/` | platform, `react`(viewport/AppRecovery만) | core, audio, render, features, three |
| **ui** | `src/ui/` | core, platform, ui, `react` | three, render, audio, features |
| **features** | `src/features/<name>/` | core, ui, platform, features, `react` | three, render, audio/player, `localStorage` 직접 |
| **app** | `src/app/` | 모든 레이어(조립·수명주기) | core 로직 구현 |
| **styles** | `src/styles/` | CSS 변수·클래스만 | — |

> 예외 1개: `platform/AppRecovery.jsx`는 오류 화면 문구 때문에 `ui/i18n`을 읽는다(테스트에 명시).
> 저장소 접근은 `src/platform/storage.js` 한 곳을 통해서만 한다(`localStorage` 문자열은 이 파일에만 존재). 도메인 prefs 모듈이 자기 키를 소유한다.

## 2. 모듈 맵 (v3.20.0)

| 모듈 | 책임 | 공개 API | 의존 | 테스트 |
|---|---|---|---|---|
| `core/math/physicsMath.js` | 클램프·각속도 등 수치 유틸 | `clamp`·`rpmToOmega`… | core | `tests/physics-audit.test.js` |
| `core/engine/*` | 엔진 기하·연소·냉각·터보·고장·튜닝(`core/engine/tuning.js`) | `ENGINES`·`cylinders`·`stepCooling`… `TUNING_DEFAULTS` | core | `tests/engine.test.js` 등 |
| `core/drivetrain/*` | 변속기·구동·차량·하이브리드·순수 EV(`drivetrain/ev.js`)·동력 | `initialVehicle`·`advanceVehicle`·`evPower`… | core | `tests/vehicle.test.js` 등 |
| `core/data/*` | 실차 11·엔진 31 카탈로그·연료·캘리브레이션 | `VEHICLE_PROFILES`·`findVehicle`·`CATALOG`… | core | `tests/vehicle-profiles.test.js` 등 |
| `core/sim/*` | 100Hz 결정론 스텝·다이노·소비·모니터 | `initialSimulation`·`stepSimulation`… | core | `tests/all-powertrains.test.js` 등 |
| `core/analysis/*` | 비교·드래그·벤치마크·물리 검증 | `runVehicleSuite`·`runPowertrainChecks`… | core | `tests/v360-improvements.test.js` 등 |
| `audio/model` | 엔진→배기 파형·고조파·합성 파라미터(순수)·터보 음색 예산(`turboTone.js`) | `audioParams`·`audioActive`·`exhaustCharacter`·`TURBO_AUDIO`… | core | `tests/audio-model.test.js`·`tests/v4400-*` |
| `audio/prefs` | 배기 튜닝·공간 설정 저장 | `readExhaustTuning`·`writeExhaustSpace`… | audio/model, platform | `tests/v3110-exhaust-bugs.test.js` |
| `audio/player` | WebAudio 그래프·보이스·방 임펄스 | `EngineAudio` (graph: `masterChain`·`exhaustSources`·`exhaustBus`·`noiseLayers`·`motorLayer`, `voices`, `roomImpulse`) | core, audio/model, audio/prefs, platform | `tests/v3130-bugs-detail.test.js`, `tests/v3140-bugs.test.js`, smoke |
| `audio/offline` | Node 오프라인 렌더·스펙트럼 | `sweepExhaustScenario`·`renderExhaustOffline`… | core, audio/model | `tests/v3100-hybrid-audio.test.js` |
| `render/EngineScene.js` | Three.js 씬·카메라·품질·프레임 루프 | `EngineScene` | core, render | smoke |
| `render/model/*` | `fxModel`(연소 FX 상태)·`mechanicalModel`(기구 타이밍)·`quality`(그래픽 품질) | `combustionFxState`·`camAngle`·`GRAPHICS_PRESETS`… | core | `tests/v390-improvements.test.js` 등 |
| `render/fx/*` | 연소·불티·흡기·연기·후화염 FX (`effects.js`, `popVoices.js`, `textures.js`, `particleSystem.js`, `manifold.js`) | `buildCombustionFx`·`updateCombustionFx`·`disposeCombustionFx` | core, render/model, three | smoke + `tests/v390-improvements.test.js` |
| `render/mechanics/*` | 기구 디테일: `model`(순수)·`build`/`update`(v3.13)·`mechanicalDetail`/`valvetrain`/`hardware`/`partKit`·`sceneKit`/`sceneParts` | `buildRenderMechanics`·`buildMechanicalDetail`·`buildPistonAssembly`… | core, three | `tests/v3130-bugs-detail.test.js` |
| `render/assemblies/*` | 하이브리드/EV(`hybridScene.js`)·냉각(`systemsScene.js`)·터보(`turboScene.js`)·로터리(`rotaryScene.js`) | `buildRotaryStage`·`buildEv`… | core, three | `tests/v3190-rotary-v12.test.js` |
| `platform/storage.js` | try/catch로 감싼 유일한 브라우저 저장소 관문 | `getStorage`·`safeGet`·`safeSet`·`removeKey`·`readJSON`·`writeJSON` | 없음 | `tests/architecture.test.js` |
| `platform/clock.js` | 고정 스텝 시계 | `FIXED_STEP`·`advanceClock`·`startSimulationClock` | DOM 타이머 | `tests/physics-audit.test.js` |
| `platform/keyboard.js` | 주행 키보드 바인딩 | `bindDrivingKeys` | DOM | smoke |
| `platform/viewport.js` | `--visible-viewport-height` 발행 | `useCockpitViewport` | react | smoke |
| `platform/haptics.js` | 진동 피드백 | `createHaptics`… | 없음 | `tests/v3150-accel-haptics.test.js` |
| `platform/install.js` | PWA 오프라인 등록 | `registerOffline`·`isNativeApp` | 없음 | smoke |
| `ui/UiContext.jsx` | 모드·언어·팁·계기판 스타일 컨텍스트, `Term`·`Glossary` | `UiProvider`·`useUi` | ui/prefs, ui/i18n, platform | `tests/v380-improvements.test.js` |
| `ui/i18n/*` | KO/EN 684키 사전(`en.js`/`ko.js`)·용어집·팁 | `STRINGS`·`translate`·`LANGS` | 없음 | `tests/ui-ux.test.js` |
| `ui/prefs.js`·`ui/status.js`·`ui/accelPedal.js`·`ui/tuningPrefs.js` | UI/햅틱/계기판·상태 배지·가속 페달 램프·엔진별 튜닝 저장 | `readUiPrefs`·`statusBadges`·`stepPedal`… | core, platform | `tests/v3120-modules.test.js` 등 |
| `ui/hooks/*` | `useMomentaryPedal`·`usePhoneLayout`·`useProgressivePedal` | 훅 | react | smoke |
| `features/cluster/*` | 계기판 8종: `InstrumentCluster.jsx`(전환) + `styles/*Cluster.jsx` + `parts/meters.jsx` + `telemetry.js` + `AnalogCluster.jsx` + `ClusterControls.jsx` + `clusterMath.js`/`registry.js` | `InstrumentCluster`·`CLUSTER_STYLES`… | core, ui | smoke + `tests/v380-improvements.test.js` |
| `features/engine/*` | `EngineControls.jsx` 배럴 + `Accelerator`·`HybridPanel`·`SpecPanel`·`FuelPanel`·`TurboControls`·`CustomBuilder`·`constants.js` | 동일 export | core, ui | smoke |
| `features/drive/*` | `DriveControls.jsx` 배럴 + `GearSelector`·`Pedals`·`DrivePanel`·`TransmissionPanel`·`RealismDrivePanel`·`HybridHud` | 동일 export | core, ui, features | smoke |
| `features/dyno/*`·`features/lab/*`·`features/garage/*`·`features/stage/*`·`features/shared/*` | 벤치 패널·연구실 대화상자/드래그·쇼룸·스테이지·공용 `Icon`/`UiWidgets`/`Section` | 컴포넌트 | core, ui, features | smoke |
| `app/Workbench.jsx` | 셸 조립: `app/shell/*`(EngineChip·ModeButtons·SoundToggle·MobileGear), `app/workspaces/*`(Drive/Engineering/Testing/Systems/RevControl), `app/dialogs/*`(Preferences/Lab/More/PartSheet/Install), `app/constants.js` | `Workbench` | 모든 레이어 | smoke |
| `app/controller/*` | `useEngineLab`(반환 계약 ~90키 유지) + `useLabPrefs`·`usePedalRamp`·`useLabRuntime`·`sceneUpdate` | `useEngineLab()` | 모든 레이어 | `tests/v3*`, smoke |

## 3. 공개 계약

- `useEngineLab()` 반환 키 약 90개(예: `power,turbo,bench,output,meter,rates,vehicle,engine,spec,selectedVehicle,quality,fxMode,exhaustPreset,…,toggleIgnition,togglePause,step,resetBattery,selectTab,rpm,states,active,crankDegrees`)는 **이름·의미 불변**이다. v3.20.0 분해는 구현만 `app/controller/*`로 나눴고 반환 객체는 그대로다.
- `EngineAudio` 공개 표면: `start(engine,rpm,volume,vehicleId)`, `setEngine(engine,rpm,vehicleId)`, `update(stateOrRpm,…)`, `setVolume(v)`, `resumeIfNeeded(force)`, `dispose()`, `ctx`. 내부는 `graph/{masterChain,exhaustSources,exhaustBus,noiseLayers,motorLayer}.js`·`voices.js`·`roomImpulse.js`의 mixin으로 구성.
- `EngineScene` 공개 표면: `setEngine`, `setTurbo`, `update`, `step`, `resetCamera`, `focusPiston`, `focusComponent`, `dispose`. FX 레이어는 엔진 교체/context 복구/해제 시 `disposeCombustionFx`로 GPU 버퍼를 반환한다.
- `buildCombustionFx/updateCombustionFx/disposeCombustionFx`, `buildMechanicalDetail/updateMechanicalDetail`, `buildRenderMechanics/updateRenderMechanics` 시그니처 유지.
- 저장 키는 변경 없음: `engine-lab-ui-mode`, `engine-lab-ui-lang`, `engine-lab-ui-tips`, `engine-lab-cluster-style`, `engine-lab-haptics`, `engine-lab-exhaust-tuning`, `engine-lab-exhaust-space`, `engine-lab-combustion-fx`, `engine-lab-quality`, `engine-lab-graphics-choice`, `engine-lab-tuning`, `engine-lab-panel-width`, `engine-lab-setups`, `engine-lab-recent-powertrains`.

## 4. 변경 유형별 열어볼 파일

| 작업 유형 | 열어볼 파일 (2~3개) | 함께 고칠 것 |
|---|---|---|
| **배기음 음색·기종 캐릭터** | `src/audio/model/character.js` → `waveform.js` (필요 시 `params.js`) | `tests/audio-model.test.js` |
| **배기음 출력·레이어/방/컴프레서** | `src/audio/player/graph/exhaustBus.js` → `EngineAudio.js` | `audio/prefs.js`, smoke 오디오 |
| **로터리 윙·브라프 / V12 쉰 / 모터 휘슬** | `src/audio/player/graph/noiseLayers.js` (wing/sheen/brap) 또는 `motorLayer.js` | `audio/model/params.js`, `tests/v3190-rotary-v12.test.js` |
| **팝·버블·미스파이어·블로오프 보이스** | `src/audio/player/voices.js` → `EngineAudio.js` update 이벤트 | `tests/v3140-bugs.test.js` |
| **새 실차 추가** | `src/core/data/vehicleProfiles.js` → `vehicleCalibration.js` | `Showroom.jsx` 사진 1줄, `audio/model/character.js`, 테스트 |
| **계기판 스타일 추가** | `src/features/cluster/styles/NewCluster.jsx` → `features/cluster/InstrumentCluster.jsx`의 FULL/COMPACT 맵 | `registry.js`, `ui/i18n/{en,ko}.js`, `styles/clusters*.css` |
| **UI 문구·버튼** | 해당 `features/*` 또는 `app/*` 컴포넌트 → `src/ui/i18n/en.js` → `ko.js` | `scripts/smoke.mjs` 셀렉터 |
| **워크스페이스/대화상자** | `src/app/workspaces/*.jsx` 또는 `app/dialogs/*.jsx` | `app/Workbench.jsx`, `app/shell/*` |
| **컨트롤러 상태·수명주기** | `src/app/controller/useEngineLab.js` → `useLabPrefs.js`/`usePedalRamp.js`/`useLabRuntime.js`/`sceneUpdate.js` | 반환 계약 키 유지 |
| **물리 버그** | `src/core/sim/simulation.js` → 원인 모듈(`core/drivetrain/*`·`core/engine/*`) | 해당 core 테스트 |
| **연소·연기 FX** | `src/render/fx/effects.js`(해당 `update*`) → `render/fx/combustionFx.js` | `render/fx/textures.js`·`particleSystem.js`, smoke 스크린샷 |
| **엔진 기구(밸브트레인·인젝터·벨트)** | `src/render/mechanics/valvetrain.js` 또는 `hardware.js` → `mechanicalDetail.js` | `render/mechanics/model.js`, `EngineScene.js` |
| **3D 씬·카메라·품질** | `src/render/EngineScene.js` → `render/mechanics/sceneKit.js`/`sceneParts.js` | `render/model/quality.js`, smoke 스크린샷 |
| **설정/저장 키 추가** | `src/platform/storage.js`(API 확인) → 도메인 `prefs.js` 1개 | `ui/prefs.js`, 테스트 |
| **레이아웃·모바일 반응형** | `features/stage/EngineStage.jsx` + `styles/layout.css` / `responsive.css` | smoke 320×480·가로 |
| **아키텍처 가드** | `tests/architecture.test.js` ↔ `scripts/module-report.mjs`(SHIMS/limits) | `ARCHITECTURE.md`·`AGENTS.md` |

## 5. 불변식

- 단위: m/s, Nm, rad/s, kW, J, L, s. RPM은 인터페이스 경계에서만 쓴다.
- 물리 상수·파라미터 이름(`SimulationState`·`audioParams` 필드) 불변. 동작 변경은 구조 변경과 분리.
- `en.js`·`ko.js` 키 집합은 정확히 같아야 한다(현재 **684=684**).
- 레이어 방향: `platform → core → {audio, render} → features → ui → app → main.jsx` (역방향·순환 금지).
- 크기 상한: JS/JSX ≤ 300줄(데이터 전용 450)·32KB, CSS ≤ 400줄·32KB(`styles/base.css`는 40KB 예외). `npm run modules`가 위반 시 exit 1.
- 고아 파일 0: `main.jsx`·`audio/offline/audioOffline.js`·문서화된 호환 shim(`SHIMS`) 외에는 모든 파일이 import된다.

## 6. 빌드·테스트

```sh
npm test                  # node --test tests/*.test.js (Node 20+, 외부 의존 0)
npm run modules           # 레이어·크기·고아·shim 가드 보고서 (위반 시 실패)
npm run build             # Vite + 단일 HTML standalone + 오프라인 SW
node scripts/smoke.mjs    # Playwright: 데스크톱·Pixel 7·320×480·가로·오프라인
node scripts/exhaust-samples.mjs out/   # 오프라인 배기 WAV 통계 비교
```

## 7. 마이그레이션 이력

- **v4.5.0**: 타임어택·고스트 랩(`core/sim/timeAttack.js`, `ui/timeAttackPrefs.js`, `app/controller/useTimeAttack.js`, `features/replay/TimeAttackPanel.jsx`, `features/stage/TimeAttackHud.jsx`, `features/replay/statsCard.js`), 머플러·3밴드 EQ(`core/data/mufflerSpecs.js`, `audio/model/muffler.js`, `audio/player/graph/exhaustBus.js` 톤 체인, `features/lab/MufflerEqPanel.jsx`, `audio/prefs.js`), EV·하이브리드 배터리/전류 컷어웨이(`core/drivetrain/batteryThermal.js`, `render/assemblies/hybridScene.js` 전류 입자·셀 발열·냉각판, `features/stage/BatteryHud.jsx`, `simulation.js`의 `battery` 상태·고속충전), 자동 60 fps 그래픽(`render/model/autoGraphics.js`, `render/EngineScene.js`, `features/stage/GraphicsBadge.jsx`), 햅틱 강도·페달 캘리브레이션(`platform/haptics.js` `scaleHapticPattern`, `ui/pedalCalibration.js`, `features/lab/CalibrationSettings.jsx`), i18n 1,011키, 새 저장 키 `engine-lab-time-attack`·`engine-lab-muffler`·`engine-lab-muffler-presets`·`engine-lab-graphics-mode`·`engine-lab-haptics-intensity`·`engine-lab-pedal-calibration`.

- **v4.4.0**: 신규 엔진 4종(`v12_tt` 트윈터보 V12, `v8_sc` 슈퍼차저 V8, `i5_turbo` I5 터보, `vr6_32` VR6) — `engine.js`·`consumption.js` PRESETS·`engineOperatingProfiles.js`·`fuelTanks.js`·`vehicleApplications.js`·`transmissionPresets.js`·`character.js`; 터보/슈퍼차저 고음역 수정(`audio/model/turboTone.js`의 `TURBO_AUDIO`, `params.js`·`waveform.js`·`pops.js`·`graph/noiseLayers.js` 스풀 레이어·`voices.js` BOV), 변속 햅틱 전 경로(`platform/haptics.js`·`hapticTriggers.js`·`useLabRuntime.js`·`useEngineLab.js`·`transmission.js` 큐 소비), i18n 909키.

- **v4.3.0**: 트랙·경사·그립(`core/drivetrain/track.js`, `traction.js` friction ellipse, `vehicle.js` corner drag/slide), 4WD 토크 벡터링 뷰(`core/drivetrain/awdView.js`)과 3D 단면(`render/assemblies/awdScene.js`), 디젤 프리셋 `diesel_i6_30`·글로우 플러그(`core/engine/diesel.js`), 배기 팝·앤티래그·BOV 이벤트(`audio/model/pops.js` → `audio/player/voices.js`), 커스텀 엔진 빌더(`core/engine/customBuild.js`, `ui/customBuildStore.js`, `app/controller/useCustomBuilds.js`, `features/engine/CustomBuilder*.jsx`), 하이브리드 전동 발진·충전 곡선·정지 히스테리시스 개선, 변속·트랙션 햅틱(`platform/haptics.js`, `platform/hapticTriggers.js`), UI(`features/drive/TrackPanel.jsx`, `features/stage/TrackHud.jsx`, `styles/v430.css`), 저장 키 `engine-lab-antilag`·`engine-lab-custom-builds`, i18n 897키, 컨트롤러 키 추가.

- **v4.2.0**: 수동 클러치·H패턴(`core/drivetrain/clutch.js`·`manualMode.js`, `features/drive/{ClutchPedal,HShifter,ManualHShifter}.jsx`), F1 병렬 하이브리드 ERS/DRS(`core/drivetrain/ers.js`, `features/drive/{ErsPanel,ErsHud}.jsx`), 주행 리플레이·PNG 카드(`core/sim/replay.js`, `app/controller/useReplay.js`, `features/replay/{ReplayPanel,statsCard}.jsx|js`), 냉각·열 컷어웨이(`core/engine/thermalView.js`, `render/assemblies/thermalScene.js`, `features/stage/ThermalHud.jsx`)와 박서 플랫6(`flat6`, `render/assemblies/boxerScene.js`), 스프링 감쇠 가속 페달(`ui/pedalSpring.js`, `features/engine/Accelerator.jsx`, `styles/v420.css`), i18n 808키, 컨트롤러 130키.

- **v4.1.0**: 연료 게이지·연료 소비(`core/data/fuelTanks.js`, `core/sim/fuelSystem.js`, `simulation.js`의 `fuel` 상태), 모터스포츠 파워트레인(F1 V10 `f1_v10`, F1 V6 터보 하이브리드 `f1_v6t` = `HYBRID_PRESETS`, 바이크 `bike_i4`/`bike_vtwin`/`bike_i3`, `core/data/vehicleApplications.js`의 차량 제원), 변속기 애니메이션(`core/drivetrain/transmissionView.js` 순수 뷰 모델 + `render/assemblies/transmissionScene.js` 3D 단면), 연료 HUD(`features/fuel/FuelHud.jsx`·`FuelCard.jsx`, `styles/fuel.css`), i18n 734키, 컨트롤러 `fuel`·`refuel` 2키 추가(110키).

- **v3.12.0 (1단계)**: `uiPrefs.js` 7분할(`ui/i18n/*`, `ui/prefs.js`, `ui/status.js`, `audio/prefs.js`), `audioModel.js` → `audio/model/*`, `clusterStyles.js` → `features/cluster/{clusterMath,registry}.js`, 물리 28모듈 → `core/{math,engine,drivetrain,data,sim,analysis}`, CSS 분할, `platform/storage.js`·`clock.js`·`keyboard.js`·`viewport.js`·`install.js`.
- **v3.13.0–v3.19.0**: `render/mechanics` 신설(v3.13.0), `ui/accelPedal.js`·`platform/haptics.js`(v3.15.0), `core/engine/tuning.js`·`ui/tuningPrefs.js`(v3.16.0), `core/drivetrain/ev.js`(v3.18.0), `render/assemblies/rotaryScene.js`(v3.19.0).
- **v4.0.0**: 기어비 전수 감사(Elantra N 이중 감속을 3.800 기준 유효비로 정리, 992 GT3 PDK 종감속 4.54, G70 3.3T 3.538, 제네릭 프리셋 1.19 이상 간격·현실적 종감속), EV 전용 UI 문구·배지(`ev.powerOn/PowerOff`, `pedal.powerToDrive`, `ev.state.off`, `badge.battery`), 프레임 루프 Vector3/배열 재사용·로터리 boundingSphere 정적화·FX 예산 상수화·`forceContextLoss()` 정리.
- **v3.20.0 (2~4단계)**:
  - `audio.js` → `audio/player/EngineAudio.js` + `graph/{masterChain,exhaustSources,exhaustBus,noiseLayers,motorLayer}.js` + `voices.js` + `roomImpulse.js` + `util.js` + `index.js`; `audioOffline.js` → `audio/offline/audioOffline.js`.
  - `combustionFx.js` → `render/fx/{combustionFx,effects,textures,particleSystem,manifold,popVoices,index}.js`; `scene.js` → `render/EngineScene.js` + `render/mechanics/{sceneKit,sceneParts}.js`; `mechanicalDetail.js` → `render/mechanics/{mechanicalDetail,valvetrain,hardware,partKit}.js`; `fxModel.js`·`mechanicalModel.js`·`graphicsModel.js` → `render/model/{fxModel,mechanicalModel,quality}.js`; `hybridScene.js`·`systemsScene.js`·`turboScene.js`·`rotaryScene.js` → `render/assemblies/*`.
  - `InstrumentCluster.jsx` → `features/cluster/InstrumentCluster.jsx` + `styles/*Cluster.jsx` 8종 + `parts/meters.jsx` + `telemetry.js` + `ui/hooks/usePhoneLayout.js`; `EngineControls.jsx` → `features/engine/*` + `features/shared/Icon.jsx`; `DriveControls.jsx` → `features/drive/{DriveControls,GearSelector,Pedals,DrivePanel}.jsx`; `Workbench.jsx` → `app/Workbench.jsx` + `app/shell/*` + `app/workspaces/*` + `app/dialogs/PreferencesDialog.jsx` + `app/constants.js`; `useEngineLab.js` → `app/controller/{useEngineLab,useLabPrefs,usePedalRamp,useLabRuntime,sceneUpdate}.js`; 나머지 UI 컴포넌트 → `features/{dyno,lab,garage,stage,shared}/*`·`app/dialogs/*`; `UiContext.jsx` → `ui/UiContext.jsx`; `dialogUtils.js` → `ui/dialogUtils.js`; `useMomentaryPedal.js` → `ui/hooks/useMomentaryPedal.js`.
  - 죽은 코드 삭제: `DesktopPanels.jsx`·`MobileConsole.jsx`·`Navigation.jsx`. 모든 localStorage 접근을 `platform/storage.js` 경유로 통일.
  - 구 경로는 `src/*.js` 호환 shim(2~3줄 re-export)으로 남아 테스트·스크립트가 계속 동작한다. 새 코드는 반드시 새 모듈 경로를 import한다(가드가 강제).
