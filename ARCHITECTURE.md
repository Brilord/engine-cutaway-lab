# Engine Cutaway Lab — Architecture (v3.19.0)

AI와 사람이 **변경 유형별로 열어볼 파일 2~3개**를 바로 고를 수 있게 만든 모듈 지도다.
v3.12.0(1단계)은 **동작 무변경** 리팩터링이었고, v3.13.0은 버그 전수 감사·수정과 새 **render/mechanics** 모듈(엔진 3D 기계 디테일)을, v3.14.0은 파일 이동·리팩터링 없이 버그 감사 3차 수정과 회귀 테스트만 더했다. v3.15.0은 점진적 가속 페달(`ui/accelPedal.js`·`ui/useProgressivePedal.js`)과 햅틱(`platform/haptics.js`, `ui/prefs.js`의 `engine-lab-haptics`)을 더했다. v3.16.0은 **Tuning Workshop** — 부스트 트림·캠 프로파일·점화 시기·배기 셋업을 Lab 탭으로 통합하고 `core/engine/tuning.js`(순수)와 `ui/tuningPrefs.js`(엔진별 저장)를 더했다. v3.17.0은 **모든 엔진 소리(하이브리드 EV 상시 험·로터리/2행정 링·저회전 프레즌스 밴드)**, **모바일 클래식 아날로그 계기판 노출과 계기판 스타일 칩 라벨**, **하이브리드 출력 강화(7종 프리셋)**, **썸존 가속·브레이크 페달 개편**(`styles/v317-mobile.css`)을 더했다. v3.18.0은 **하이브리드 다단 기어박스**(7종 시리즈 하이브리드 6/8/10속 + Prius 6속, e-CVT 제거), **테슬라식 순수 전기차**(`core/drivetrain/ev.js`, `EV_VEHICLE_PROFILES` 2종, 1속 직결), **전동 모터/인버터 휘슬 ~16 dB 감소**, **전동 토크 슬루율 램프**(런치·변속·회생)**를 더했다. 이 문서는 실제 파일 경로를 기준으로 하며, 아직 옮기지 않은 레거시 파일은 마지막 절에 "단계별 이관 예정"으로 표시한다.
전체 설계 배경과 2~4단계 로드맵은 `docs/` 밖의 설계 문서(v3.12 착수 기준)와 `CHANGELOG.md`를 참고한다.

## 1. 레이어 (한 장)

```
platform → core → {audio/model, audio/prefs} → features → ui → app
                        render(Three.js)        styles
```

아래에서 위로만 import 한다(역방향 금지). v3.12.0부터 **새 모듈 폴더는 `tests/architecture.test.js`가 강제**하고, 레거시 루트 파일은 `npm run modules`가 경고로 집계한다(2~3단계에서 이동). v3.13.0부터 `render/`도 강제 대상이다.

| 레이어 | 경로 | import 가능 | 금지 |
|---|---|---|---|
| **core** | `src/core/` | core 내부만 | react, three, DOM(`document`/`window`/`localStorage`), WebAudio |
| **audio/model** | `src/audio/model/` | core, 같은 모듈 | DOM, WebAudio, react, three |
| **audio/prefs** | `src/audio/prefs.js` | core, audio/model, platform | DOM 직접 접근 |
| **platform** | `src/platform/` | platform, `react`(viewport/AppRecovery만) | core, audio, render, features, three |
| **ui** | `src/ui/` | core, platform, ui, `react` | three, audio, render, features |
| **features** | `src/features/<name>/` | core, ui, platform, 같은 폴더 | three, audio/player, render, `localStorage` 직접 |
| **render** | `src/render/` | core, 같은 render 폴더, `three` | react, audio, features, ui, 레거시 루트 파일 |
| **app** | `src/app/` | 모든 레이어(조립·수명주기만) | core 로직 구현 |
| **styles** | `src/styles/` | CSS 변수·클래스만 | — |

> 예외 1개: `platform/AppRecovery.jsx`는 오류 화면 문구 때문에 `ui/i18n`을 읽는다(테스트에 명시).
> 저장소 접근은 `src/platform/storage.js` 한 곳을 통해서만 한다. 도메인 prefs 모듈이 자기 키를 소유한다.

## 2. 모듈 맵 (v3.12.0)

| 모듈 | 책임 | 공개 API | 의존 | 테스트 |
|---|---|---|---|---|
| `core/math/physicsMath.js` | 클램프·각속도 등 수치 유틸 | `clamp`·`rpmToOmega`… | core | `tests/physics-audit.test.js` |
| `core/engine/*` | 엔진 기하·연소·냉각·터보·고장 | `ENGINES`·`cylinders`·`stepCooling`… | core | `tests/engine.test.js` 등 |
| `core/drivetrain/*` | 변속기·구동·차량·하이브리드·순수 EV·동력 | `initialVehicle`·`advanceVehicle`·`hybridPower`·`evPower`·`evMotorCurve`… | core | `tests/vehicle.test.js` 등 |
| `core/drivetrain/ev.js` | v3.18.0 순수 전기차: 전기 프로필(`EV_PROFILES`·`EV_ENGINES`)·SOC 밴드·모터 가용 전력·배터리 결산·모터 토크 곡선 | `EV_PROFILES`·`EV_ENGINES`·`evProfile`·`evBands`·`evMotorAvailableKW`·`evPower`·`evMotorCurve`·`EV_SOC` | core(math) | `tests/v3180-hybrid-gears-ev.test.js` |
| `core/data/*` | 실차 9종(로터리 RX-7·V12 812 포함)·EV 2종·엔진 31종 카탈로그·연료 | `VEHICLE_PROFILES`·`findVehicle`·`CATALOG`… | core | `tests/vehicle-profiles.test.js` 등 |
| `core/engine/tuning.js` | v3.16.0 Tuning Workshop 순수 모델: 부스트 트림·캠 프로파일·점화 시기·배기 유동·체감 경고 | `TUNING_DEFAULTS`·`TUNING_PRESETS`·`CAM_PROFILES`·`EXHAUST_FLOW`·`normalizeTuning`·`matchTuningPreset`·`boostFactor`/`boostTarget`/`boostSpoolScale`·`camVeFactor`·`exhaustFlowFactor`·`timingTorqueTrim`·`tuningTorqueFactor`·`tuningHeatOffset`·`tuningPopFactor`·`applyTuningToTune`·`estimateTuningHealth` | core | `tests/v3160-tuning-workshop.test.js` |
| `core/sim/*` | 100Hz 결정론 스텝·다이노·소비·모니터 | `initialSimulation`·`stepSimulation`·`defaultTune`… | core | `tests/all-powertrains.test.js` 등 |
| `core/analysis/*` | 비교·드래그·벤치마크·물리 검증 | `runVehicleSuite`·`runPowertrainChecks`… | core | `tests/v360-improvements.test.js` 등 |
| `audio/model` | 엔진 지오메트리+상태 → 배기 파형·고조파·합성 파라미터(순수) | `audioParams`·`audioActive`·`audioTelemetryInput`·`audioAudibility`·`exhaustCharacter`·`richExhaustHarmonics`·`exhaustSpace`… (35개, `index.js`) | core | `tests/audio-model.test.js`, `tests/v3110-exhaust-bugs.test.js`, `tests/v3130-bugs-detail.test.js` |
| `render/mechanics` | v3.13.0 깊은 3D 기계 디테일: 레이아웃 모델(순수) + 빌더 + 프레임 애니메이션 | `journalPositions`·`crankLayout`·`pistonDetailSpec`·`valvetrainDetailSpec`·`intakeDetailSpec`·`exhaustDetailSpec`·`turboDetailSpec`·`blockRibXs`·`accessorySpec`·`exhaustHeatTint`·`beltScrollPerRadian`·`buildRenderMechanics`·`buildExhaustHardware`·`updateRenderMechanics` | core, three | `tests/v3130-bugs-detail.test.js`, smoke |
| `audio/prefs` | 배기 튜닝·공간/부스트 설정 저장 | `readExhaustTuning`/`writeExhaustTuning`/`readExhaustSpace`/`writeExhaustSpace`·`EXHAUST_*_STORAGE_KEY` | audio/model, platform | `tests/v350-improvements.test.js`, `tests/v3110-exhaust-bugs.test.js` |
| `ui/i18n` | 언어 감지·문자열 조회(KO/EN 672키) | `STRINGS`·`translate`·`LANGS`·`normalizeLang`·`detectLanguage` | 없음 | `tests/ui-ux.test.js` |
| `ui/i18n/terms.js` | 용어집 | `TERMS`·`termInfo` | ui/i18n | `tests/ui-ux.test.js` |
| `ui/i18n/tips.js` | 첫 화면 팁 4개 | `quickTips` | ui/i18n | `tests/v370-improvements.test.js` |
| `ui/prefs` | UI 모드·언어·팁·계기판 스타일·햅틱 설정 키와 읽기/쓰기 | `readUiPrefs`·`writeUiPref`·`readClusterStyle`·`writeClusterStyle`·`readHapticsEnabled`·`writeHapticsEnabled`·`STORAGE_KEYS`·`CLUSTER_STYLE_IDS`·`HAPTICS_STORAGE_KEY` | ui/i18n, platform | `tests/v380-improvements.test.js`, `tests/v3120-modules.test.js`, `tests/v3150-accel-haptics.test.js` |
| `ui/status` | 상태 배지 5종·요약·점화 시 오디오 시작 정책 | `statusBadges`·`statusSummary`·`shouldStartAudioOnIgnition` | 없음 | `tests/v370-improvements.test.js` |
| `ui/accelPedal` | v3.15.0 가속 페달 점진 램프 모델(680 ms 누름 ease-out, 240 ms 복귀)과 햅틱 마일스톤 | `PEDAL_TIMING`·`PEDAL_MILESTONES`·`idlePedal`·`pressPedal`/`releasePedal`/`dragPedal`·`stepPedal`·`crossedMilestones`·`isFullDetent`·`pressCurve`/`releaseCurve` | 없음 | `tests/v3150-accel-haptics.test.js` |
| `ui/tuningPrefs` | v3.16.0 Tuning Workshop 엔진별 저장(부스트·캠·점화 시기) — `engine-lab-tuning` | `TUNING_STORAGE_KEY`·`readTuningStore`/`writeTuningStore`·`tuningForEngine`·`readEngineTuning`/`writeEngineTuning`·`withEngineTuning` | core, platform | `tests/v3160-tuning-workshop.test.js` |
| `ui/useProgressivePedal` | v3.15.0 가속 페달 버튼의 포인터·키 홀드 해석과 취소/블러/숨김/언마운트 클린업 | `useProgressivePedal` | react | smoke |
| `platform/haptics` | v3.15.0 진동 피드백(feature-detect `navigator.vibrate`, 45 ms 레이트 리밋, 패턴) | `HAPTICS_PATTERN`·`HAPTICS_MIN_GAP_MS`·`hapticsSupported`·`vibratePattern`·`createHaptics` | 없음 | `tests/v3150-accel-haptics.test.js` |
| `features/cluster/registry.js` | 계기판 스타일 메타(이름·설명 키) | `CLUSTER_STYLES`·`CLUSTER_STYLE_META`(+`ui/prefs` 재수출) | ui/prefs | `tests/v380-improvements.test.js` |
| `features/cluster/clusterMath.js` | 게이지 수학(RPM 비율·쉬프트 라이트·링/아크·포맷) | `rpmRatio`·`shiftLightState`·`segmentedRpmBar`·`ringProgress`·`arcPath`·`gearTexts`… | 없음 | `tests/v380-improvements.test.js` |
| `platform/storage.js` | try/catch로 감싼 유일한 브라우저 저장소 관문 | `getStorage`·`safeGet`·`safeSet`·`removeKey`·`readJSON`·`writeJSON` | 없음 | `tests/architecture.test.js`, `tests/v3120-modules.test.js` |
| `platform/clock.js` | 고정 스텝 시계 | `FIXED_STEP`·`advanceClock`·`startSimulationClock` | DOM 타이머 | `tests/physics-audit.test.js` |
| `platform/keyboard.js` | 주행 키보드 바인딩 | `bindDrivingKeys` | DOM | smoke |
| `platform/viewport.js` | `--visible-viewport-height` 발행 | `useCockpitViewport` | react | smoke |
| `platform/install.js` | 네이티브 판별·오프라인 SW 등록 | `isNativeApp`·`registerOffline` | DOM | smoke |
| `app/dialogs/InstallDialog.jsx` | 설치/다운로드 대화상자 | `InstallDialog` | ui, platform, dialogUtils | `tests/v3100-improvements.test.js` |
| `styles/*` | `index.css`가 base → layout → picker → controls → panels → cockpit → clusters → clusters-styles → responsive 순서로 import | — | — | smoke, `tests/v3120-modules.test.js` |

### v3.12.0 호환 shim (한 릴리즈만 유지, 4단계에서 제거)

| 옛 경로 | 새 위치 | 비고 |
|---|---|---|
| `src/audioModel.js` | `src/audio/model/index.js` + 6파일 | `export *` 재수출, 공개 이름 33개 동일 |
| `src/uiPrefs.js` | `src/ui/i18n/*`, `src/ui/prefs.js`, `src/ui/status.js`, `src/audio/prefs.js` | 공개 이름 31개 동일 |
| `src/clusterStyles.js` | `src/features/cluster/{registry,clusterMath}.js`, `src/ui/prefs.js` | 공개 이름 23개 동일 |
| `src/runtime.js` | `src/platform/{clock,keyboard}.js` | |
| `src/InstallControl.jsx` | `src/platform/install.js` + `src/app/dialogs/InstallDialog.jsx` | |
| `src/useCockpitViewport.js` | `src/platform/viewport.js` | |

### 단계별 이관 예정 (v3.12.0에서는 아직 루트에 있음 — 동작 변경 없음)

- **2단계(v3.13.0)**: `audio.js`(351줄) → `audio/player/*`, `combustionFx.js`(475) → `render/fx/*`, `scene.js`·`mechanicalDetail.js`·`fxModel.js`·`graphicsModel.js` → `render/*`, `audioOffline.js` → `audio/offline/`.
- **3단계(v3.14.0)**: `InstrumentCluster.jsx`(423) → `features/cluster/styles/*`, `EngineControls.jsx`·`DriveControls.jsx` → `features/{engine,drive}/*`, `Icon` → `features/shared/Icon.jsx`, `Workbench.jsx` → `app/{shell,workspaces,dialogs}/*`, `useEngineLab.js` → `app/controller/*`, `UiContext.jsx` → `ui/`, `dialogUtils.js` → `app/dialogs/`, `scripts/smoke.mjs` 분할, 죽은 코드(`DesktopPanels.jsx`·`MobileConsole.jsx`·`Navigation.jsx`) 삭제.
- **4단계(v3.15.0)**: `core/state/types.js`·`selectors.js`, 테스트 재배치, 가드 실패 모드 전환 + shim 제거, `README.md`/`docs` 분할, `patch-zip.mjs`.

## 3. 상태 스키마와 저장 키

### SimulationState (`stepSimulation(s, c, dt)` 반환 스냅샷 — `core/sim/simulation.js`)

| 필드 | 내용 |
|---|---|
| `power` | `rpm`·`phase`·`combustion`·`fuelCut`·`motorKW`·`motorRPM`·`batteryKW`·`soc`·`generatorKW`·`starterKW` |
| `turbo` | `boost`·`shaftRPM`·`type` |
| `bench` | `coolant`·`oilPressure`·`knock`·`bsfc`·`bmep`·`thermal{}`·`health` |
| `output` | `kw`·`hp`·`torque`·`availableKW` |
| `meter` | `seconds`·`fuelL`·`co2`·누적 계측 |
| `rates` | `manifoldBar`·`hp`·`boost`·`fuelLph`·`heatKW` 등 UI 파생값 |
| `vehicle` | `speed`[m/s]·`gear`·`wheelRPM`·`shaftRPM`·`wheelKW`·`regenKW`·`slip`·`shiftRequest` |

`LabConfig`(두 번째 인자 `c`): `engine`·`ignition`·`selector`(P/R/N/D/M)·`targetRPM`·`throttle`·`brake`·`mode`·`load`·`turboType`·`boostLimit`·`tune`·`faults`·경사 등. 4단계에서 `core/state/types.js`에 `@typedef`로 고정한다.
`audioParams(input)` 출력 필드·단위는 `src/audio/model/params.js`가 유일한 원본이다.

### 저장 키 (도메인 모듈이 소유)

| localStorage 키 | 기본값 | 소유 모듈 |
|---|---|---|
| `engine-lab-ui-mode` | `simple` | `ui/prefs.js` |
| `engine-lab-ui-lang` | 브라우저 언어(`ko`면 ko) | `ui/prefs.js` |
| `engine-lab-ui-tips` | 팁 표시 | `ui/prefs.js` |
| `engine-lab-cluster-style` | `classic` | `ui/prefs.js` |
| `engine-lab-exhaust-tuning` | `{preset:'stock',popIntensity:.35,balance:.5}` | `audio/prefs.js` |
| `engine-lab-tuning` | `{version:1,engines:{}}` (per-engine `{preset,boostPct,cam,timing}`) | `ui/tuningPrefs.js` |
| `engine-lab-exhaust-space` | `{room:'street',boost:1}` | `audio/prefs.js` |
| `engine-lab-graphics-choice` / `engine-lab-graphics` / `engine-lab-combustion-fx` | 최고 화질 / enhanced | `graphicsModel.js` (2단계에 `render/model/quality.js`로 이동 예정) |
| `engine-lab-setups` / `engine-lab-recent-powertrains` | `[]` | `BenchPanel.jsx` / `Showroom.jsx` (3단계에 `platform/storage` 경유로 정리 예정) |

## 4. 변경 유형별 열어볼 파일 (2~3개)

| 작업 유형 | 열어볼 파일 | 함께 고칠 것 |
|---|---|---|
| **배기음 음색·기종 캐릭터** (예: M340i 더 묵직하게) | `audio/model/character.js` → `audio/model/waveform.js` (필요 시 `audio/model/params.js`) | `tests/audio-model.test.js`, `node scripts/exhaust-samples.mjs out/` 비교 |
| **배기음 출력 레이어·공간감** | `audio.js`(2단계에 `audio/player/graph/exhaustBus.js`) → `audio/model/params.js` → `audio/prefs.js` | smoke 오디오 확인 |
| **새 실차 추가** | `core/data/vehicleProfiles.js` → `core/data/vehicleCalibration.js` | `src/assets/showroom/*.webp`, `Showroom.jsx`(사진 1줄), `audio/model/character.js`(고유 음색일 때) |
| **계기판 스타일 추가·수정** | `InstrumentCluster.jsx` + `features/cluster/registry.js` | `features/cluster/clusterMath.js`, `ui/i18n/en.js`·`ko.js`(라벨 3키), `styles/clusters*.css` |
| **UI 버튼·문구 수정** | 해당 컴포넌트 1개 → `ui/i18n/en.js` → `ui/i18n/ko.js` | `tests/architecture.test.js`(키 패리티), smoke 셀렉터 |
| **물리 버그 수정** | `core/sim/simulation.js` → 원인 모듈(`core/drivetrain/vehicle.js` 등) | `tests/core` 대신 현재 `tests/*.test.js`의 해당 주제 파일 |
| **부스트·터보 로직** | `core/engine/turbo.js` → `core/sim/simulation.js` | `core/engine/faults.js`, `tests/turbo.test.js` |
| **하이브리드 충전·HUD** | `core/drivetrain/hybrid.js` → `core/drivetrain/power.js` | `HybridHud.jsx`, `EngineControls.jsx`, `tests/v3100-hybrid-audio.test.js` |
| **연소·연기 FX** | `combustionFx.js` → `fxModel.js` | smoke 스크린샷 |
| **엔진 기구(밸브트레인·인젝터)** | `mechanicalDetail.js` → `mechanicalModel.js` | `render/mechanics/model.js`·`build.js`·`update.js`, `scene.js`, smoke |
| **깊은 기계 디테일(카운터웨이트·피스톤링·연료레일·촉매·과급·냉각)** | `render/mechanics/build.js` → `render/mechanics/model.js` | `render/mechanics/update.js`, `scene.js`(`setEngine`/`frame`), `turboScene.js`, `tests/v3130-bugs-detail.test.js` |
| **계기판 속도·아크 수학** | `features/cluster/clusterMath.js`(`displaySpeed`·`progressArc`) → `InstrumentCluster.jsx` | `AnalogCluster.jsx`, `DriveControls.jsx`, `core/sim/monitor.js` |
| **설정/저장 키 추가** | `platform/storage.js`(API 확인) → 도메인 prefs 1개(`ui/prefs.js` 또는 `audio/prefs.js`) | `tests/v3120-modules.test.js` |
| **새 설정 항목을 UI에 노출** | `Workbench.jsx`의 `Preferences` → `useEngineLab.js` 상태 1개 | `ui/i18n/en.js`·`ko.js` |
| **레이아웃·모바일 반응형** | `EngineStage.jsx` + `styles/layout.css` / `styles/responsive.css` | smoke 320×480·가로 |
| **스타일시트 위치 찾기** | `styles/index.css`(import 순서) → 해당 파트(`layout`·`picker`·`controls`·`panels`·`cockpit`·`clusters`·`clusters-styles`·`responsive`) | 빌드 CSS 순서 유지 |

## 5. 불변식 (기존 `docs/architecture.md`에서 이관)

- 단위: 내부 속도 m/s, 거리 m, 토크 Nm, 각속도 rad/s(RPM은 인터페이스), 출력 kW, 브레이크 에너지 J, 연료 L 또는 kg, 시간 s. 표시 속도 = m/s × 3.6.
- 물리: 100Hz 고정 스텝, 바퀴 일 ≤ 축 출력 에너지 × 구동계 효율, 브레이크는 차를 밀지 않고 정지 상태에서 열을 내지 않는다. P는 UI가 막고 N은 바퀴와 엔진을 분리한다. 하이브리드 DC 버스: `battery kW = motor kW/0.90 + starter kW − generator kW (− regen kW)`. SOC 예비율 1%. 3D 배속은 시각만 바꾼다.
- 모델 경계(상세: `docs/architecture.md`): `core/engine/combustion.js`는 폴리트로픽 압력 사이클(화학 반응 동역학 아님), `core/drivetrain/traction.js`는 마찰·하중 이동·브레이크 페이드, `core/engine/turbo.js`·`hybrid.js`는 준정적 모델이다. 엔진별 변속 프로파일은 `core/drivetrain/transmissionPresets.js`가 소유하고 `core/drivetrain/transmission.js`가 모든 기어 운동학에 쓴다.
- 오디오: `audio/model`은 순수(결정론적, NaN 불가), `audio.js`는 플레이어다. `exhaust-samples.mjs`의 WAV가 리팩터링 전후 바이트 동일하면 모델 회귀 0이다.
- UI: `localStorage` 키 문자열·기본값·`V3.15` 부제 외 사용자에게 보이는 문구·레이아웃·동작은 v3.12.0과 같다(예외: v3.13.0 버그 수정 — 반전 속도 표시, 컴팩트 아크 스케일, `common.dismiss` 문구; v3.14.0 버그 수정 — 캠 로브 위상, 디젤 점화 하드웨어, 계기판 아크 클리핑, 미스파이어 간격, 커스텀 엔진 비교; v3.15.0 기능 — 가속 페달 점진 램프·햅틱과 설정의 진동 토글, 새 저장 키 `engine-lab-haptics`; v3.16.0 기능 — Lab 튜닝 탭의 부스트 트림·캠·점화 시기·배기 통합과 엔진별 저장 키 `engine-lab-tuning`, 부제 V3.16).

## 6. 빌드·테스트·가드

```sh
npm test                          # Node 테스트 (v3.17.0: 351개)
npm run build                     # Vite + Full HTML + offline manifest
node scripts/smoke.mjs            # Playwright: 데스크톱·Pixel 7·320×480·가로·오프라인
node scripts/exhaust-samples.mjs out/  # 배기 WAV 7종 + summary.json (오디오 회귀 비교)
npm run modules                   # 모듈 보고서(줄·바이트·팬인·상한·고아) — 새 모듈 위반 시 exit 1
node scripts/module-report.mjs --strict  # 4단계부터: 레거시 포함 전체 상한 검사
```

`npm run modules`는 v3.12.0에서 **경고 모드**다: 새 모듈 폴더(`core/`, `audio/model/`, `audio/prefs.js`, `ui/`, `platform/`, `features/cluster/`, `render/`, `app/`, `styles/`)는 위반 시 실패하고, 레거시 루트 파일(`audio.js`·`combustionFx.js`·`InstrumentCluster.jsx`·`styles/base.css`의 바이트)은 2~3단계 이관 예정 목록으로만 표시한다.

## 7. 마이그레이션 이력

### v3.19.0 (로터리 Wankel 3D 단면·고회전 V12 Ferrari 812·Mazda RX-7 Spirit R)

- 새 모듈 `src/rotaryScene.js`(레거시 루트, 100줄 내외): `buildRotaryStage`/`updateRotaryStage`/`ROTARY_GEOM`/`CHAMBER_COLORS`/`epitrochoid`/`chamberPhase`/`chamberStroke`. 에피트로코이드 하우징(H(θ)=e(cos3θ,sin3θ)+R(cosθ,sinθ), R/e=7)·Reuleaux 삼각 로터(편심 e 궤도 + ⅓ 회전, 2로터 180° 위상)·로터별 3체임버 폴리곤을 매 프레임 갱신해 흡기/압축/폭발/배기 색으로 칠하고 상단 핀치에서 스파크. `systemsScene.js`의 임시 `buildRotary`/`updateRotary` 제거, `scene.js` 로터리 분기가 새 스테이지를 빌드·프레임·열재질 추적·`focusPiston` 연동(`part:'rotor'|'chamber'`).
- 물리/데이터: `vehicleProfiles.js`에 `rx7-fd`(rotary, 206 kW/314 Nm, 9,000 rpm, 5MT 4.300)·`ferrari-812`(v12, 588 kW/718 Nm, 8,900 rpm, 7단 DCT 4.375) 추가, `vehicleCalibration.js`에 두 차량 캘리브레이션, `stockFuel.js`에 로터리 배기량(0.654 L/로터)·로터 팁 속도·+0.3 bar FMEP·600 사이클 제수. `powertrainCatalog.js` 라벨/칩, `Showroom.jsx` 상세행.
- 사운드: `audio/model/params.js`에 `rotaryWingHz/Gain`·`rotaryBrapHz/Gain`·`v12SheenHz/Gain`, `audio/model/character.js`에 `v12`/`ferrari-812`/`rx7-fd` 캐릭터, `audio.js`에 `wingOsc`/`sheenOsc`/`brapOsc` 노드, i18n `sound.character.*` 3키(총 684키), 버전 3.19.0 / 부제 V3.19, 테스트 377개(신규 `tests/v3190-rotary-v12.test.js` 10개). `engine.js`의 제네릭 V12 점화 순서를 짝수 뱅크 교대(60° 균등)로 바로잡아 뱅크당 6차·12차 하모닉이 지배적으로 나온다.

### v3.18.0 (하이브리드 다단 기어·테슬라식 순수 EV·조용한 모터음·부드러운 토크)

- 새 모듈 `src/core/drivetrain/ev.js`(EV 프로필·전력 결산·모터 곡선, core 순수). `transmissionPresets.js`에 `hybrid6/hybrid8/hybrid10` 스텝 기어박스와 `hybridGear` 설계 최고속도표, `transmission.js`에 `shiftCeiling`(하이브리드는 모터 상한)을 더하고 `v.hybrid` 단축(1속) 분기를 제거했다. `vehicleProfiles.js` Prius LE를 6속 하이브리드 오토(`kind:'converter'`, 5.83:1)로 교체, `EV_VEHICLE_PROFILES`(Tesla Model 3 Performance·Model S Plaid, `kind:'ev'` 1속 직결)와 `vehicleCalibration.js` EV 캘리브레이션을 더했다.
- `simulation.js` 순수 EV 분기, `vehicle.js` `v.ev` + `motorRamp`/`shiftEase`/`regenEase` 슬루율 램프, `bench.js`·`consumption.js`·`powertrainChecks.js`·`vehicleBenchmark.js`·`compare.js`·`powertrainCatalog.js` EV 대응, `hybrid.js` `hybridHudInput` EV 분기.
- `audio/model/params.js`: `evHumGain` 0.18–0.52 → 0.028–0.078, 전동 어시스트 휘슬 0.085 → 0.016, `audio.js` 모터 필터/평활 완화. `scene.js`/`hybridScene.js`에 `buildEv`/`updateEv` EV 3D 스테이지(연소 FX 없음).
- UI: 기어 텍스트 `D1..`(하이브리드 포함), `TransmissionPanel` 공통 비율표, `DriveControls` 수동 시프트 하이브리드 지원, `EngineStage`/`EngineControls`/`HybridHud`/`RealismDrivePanel`/`Monitor`/`Showroom`/`CompareDialog`/`Workbench` EV 대응, i18n 681키(EN=KO, +9 EV 키), 버전 3.18.0 / 부제 V3.18, 테스트 361개(신규 `tests/v3180-hybrid-gears-ev.test.js` 10개).

### v3.17.0 (모든 엔진 소리·모바일 아날로그 계기판·하이브리드 출력·썸 페달)

- 새 모듈 폴더 없음. `audio/model/mix.js`에 순수 추정기 `audioAudibility()`(35번째 공개 이름), `audio/model/params.js`에 `evHumGain`·`presenceGain/Hz/Q`·`presence` 파라미터와 EV 상시 험/2행정·로터리 링 가청 대역 이동, `audio/model/waveform.js`에 spacing/diesel tilt, `audio.js`에 `presenceFilter` 레이어, `audioOffline.js`에 동일 프레즌스 미러링.
- 하이브리드: `core/drivetrain/hybridPresets.js` 7종 프리셋의 모터·토크·발전기·방전/충전 정격 상향(구조·DC 버스 보존식·SOC 밴드 유지).
- 모바일 UI: 새 `styles/v317-mobile.css`(마지막 import) — Simple 세로 폰에서 클래식 아날로그 2다이얼 표시, 계기판 칩 `Cluster · Classic` 라벨, 썸존 페달(80/64/56px, 상단 % 행·하단 아이콘, 붉은 브레이크·초록 가속), Pro 패널 열림 시 계기판 숨김. `ClusterControls.jsx` 칩 라벨, `ui/useProgressivePedal.js`·`useMomentaryPedal.js` 절대 썸 위치 변조(하단=최대, 8px 데드존).
- i18n 672키(EN=KO, 키 변경 없음), 버전 3.17.0 / 부제 V3.17, 테스트 351개(신규 `tests/v3170-audio-analog-cluster.test.js`·`tests/v3170-hybrid-pedals.test.js` 15개).

### v3.16.0 (Tuning Workshop — 부스트·캠·점화 시기·배기)

- 새 모듈: `core/engine/tuning.js`(순수 튜닝 모델), `ui/tuningPrefs.js`(엔진별 저장 `engine-lab-tuning`). Lab 5번째 탭 `TuningWorkshop.jsx`(레거시 루트 UI, `LabDialog.jsx`가 마운트).
- 물리: `combustion.js`(캠/배기 VE 밴드, 캠 노킹 여유), `turbo.js`(부스트 트림·스풀 스케일), `bench.js`(차량 프로파일 헤드룸·점화 트림·배기 온도·다이노 부스트 트림), `simulation.js`(부스트 목표·캠 공회전·래틀), `consumption.js`(차량 프로파일 연료/공기 트림), `engine.js`(캠 리프트·듀레이션 밸브 운동). Stock 값은 모두 정확한 항등원.
- 사운드/FX: `audio/model/params.js`(캠·점화·부스트 트림 → 컷오프·하울·럼블·팝 레이어), `fxModel.js`(점화 지각/캠/배기 → 팝·애프터파이어 강도·열발광).
- UI: 설정/다이노에 있던 배기·점화/밸브 타이밍 조절을 Lab → 튜닝으로 통합. 1탭 프리셋 Stock/Street/Track/Drag, 개별 슬라이더(부스트 -30..+40 %, 캠 Stock/Street/Track/Race, 점화 -15..+15°), 배기 Stock/Sport/Track+팝앤뱅·밸런스·공간·부스트, 실시간 다이노 델타(피크 hp·Nm·저회전 토크)와 노킹/배기열/거친 공회전 경고, 순정 초기화. NA 엔진은 부스트 비활성 안내.
- i18n 672키(EN=KO, +46 튜닝 키 + `lab.tab.tuning`), 버전 3.16.0 / 부제 V3.16, 테스트 336개(신규 `tests/v3160-tuning-workshop.test.js` 11개).

### v3.15.0 (점진적 가속 페달·햅틱)

- 새 모듈 3개: `core` 없음 · `ui/accelPedal.js`(순수 램프 모델) · `ui/useProgressivePedal.js`(react 훅) · `platform/haptics.js`(무의존 진동 래퍼). `ui/prefs.js`에 `engine-lab-haptics` 키와 `readHapticsEnabled`/`writeHapticsEnabled` 추가(기본 on, `uiPrefs.js` shim 재수출).
- `useEngineLab.js`가 `requestAnimationFrame` 루프로 램프를 구동하고 터치·드래그·키보드(`bindDrivingKeys`의 `accelerate`/`releaseThrottle` 슬롯)를 같은 `pressAccelerator`/`dragAccelerator`/`releaseAccelerator`로 연결. `changeThrottle`은 적용값을 반환하고, 차단(브레이크·일시정지·시동 꺼짐) 시 즉시 하드 정지. `EngineControls.jsx`의 `Accelerator`는 `useProgressivePedal` 사용, `--throttle`/`data-throttle` 시각 피드백. `Workbench.jsx` 설정에 햅틱 토글.
- Android APK는 `android/`가 gitignore 대상이라 CI(`native.yml`)에서 `npx cap add/sync` 뒤 `scripts/android-permissions.mjs`로 `VIBRATE` 권한을 `AndroidManifest.xml`에 주입한다.
- i18n 625키(EN=KO), 버전 3.15.0 / 부제 V3.15, 테스트 325개(신규 `tests/v3150-accel-haptics.test.js` 10개).

### v3.14.0 (버그 감사 3차 — 버그 수정·회귀 테스트만, 파일 이동 없음)

- 새 모듈·레이어 없음. `core/analysis/compare.js`에 `resolveCompareEntry` 추가(현재 키를 살아 있는 엔트리—커스텀 빌드 포함—로 해석), `currentEntry`에 `custom` 플래그.
- `mechanicalModel.camLobePhaseOffset(valve,valveTiming,twoStroke,firingRad=0)`: 4번째 인자(실린더 점화 위상) 추가, 기본 0으로 기존 결과 유지. `mechanicalDetail.js`가 `cd.c.firing`을 넘긴다.
- `scene.js`(연료 기준 디젤 판정), `InstrumentCluster.jsx`·`styles/clusters.css`(Digital Bar viewBox 440×232·max-height 176, Sport GT 컴팩트 180° 스윕, Cyber Neon 미니 ±108°), `audio.js`(`scheduleMisfire` 계산 간격 사용), `CompareDialog.jsx`(라이브 엔트리·커스텀 이름 표시), `scripts/smoke.mjs`(부스트 배지 클릭 중 스로틀 유지·비동기 사운드·저장 상태 대기).
- i18n 621키(EN=KO), 버전 3.14.0 / 부제 V3.14, 테스트 315개(신규 `tests/v3140-bugs.test.js` 7개).

### v3.13.0 (버그 전수 감사 + 깊은 기계 디테일)

- 파일 이동 없음. 새 모듈 `src/render/mechanics/{model,build,update,index}.js` 추가(`render` 레이어를 아키텍처 테스트·`module-report`에 등록).
- `audio/model/params.js`에 `audioTelemetryInput` 추가(`index.js` 34번째 공개 이름) — `useEngineLab`의 onTick 클로저가 마운트 시점 `spec`을 붙잡던 버그 수정.
- `features/cluster/clusterMath.js`에 `displaySpeed`·`progressArc` 추가(`clusterStyles.js` shim 25개 이름).
- `mechanicalDetail.js`가 `render/mechanics/model.js`의 `journalPositions`로 메인 베어링 캡을 계산(V/W/boxer 클러스터링). `scene.js`는 `buildRenderMechanics`/`buildExhaustHardware`/`updateRenderMechanics`를 호출하고 텍스처·환경맵·RoomEnvironment를 dispose. `turboScene.js`는 인터쿨러·웨이스트게이트·다운파이프 플랜지를 추가.
- i18n 621키(EN=KO), 버전 3.13.0 / 부제 V3.13, 테스트 308개.

### v3.12.0 (1단계 — 기반 정리, 동작 무변경)

| v3.11.0 경로 | v3.12.0 경로 |
|---|---|
| `src/physicsMath.js` | `src/core/math/physicsMath.js` |
| `src/{engine,engineDynamics,combustion,cooling,turbo,faults}.js` | `src/core/engine/…` |
| `src/{transmission,transmissionPresets,traction,longitudinal,vehicle,hybrid,hybridPresets,power}.js` | `src/core/drivetrain/…` |
| `src/{engineOperatingProfiles,vehicleProfiles,vehicleCalibration,powertrainCatalog,stockFuel}.js` | `src/core/data/…` |
| `src/{simulation,bench,consumption,monitor}.js` | `src/core/sim/…` |
| `src/{compare,drag,vehicleBenchmark,powertrainChecks}.js` | `src/core/analysis/…` |
| `src/audioModel.js` (493줄·33.6KB) | `src/audio/model/{firing,waveform,character,events,mix,params}.js` + `index.js` (shim 유지) |
| `src/uiPrefs.js` (440줄·69.6KB) | `src/ui/i18n/{en,ko,index,terms,tips}.js` + `src/ui/prefs.js` + `src/ui/status.js` + `src/audio/prefs.js` (shim 유지) |
| `src/clusterStyles.js` (102줄) | `src/features/cluster/{registry,clusterMath}.js` + 저장은 `src/ui/prefs.js` (shim 유지) |
| `src/runtime.js` | `src/platform/{clock,keyboard}.js` (shim 유지) |
| `src/useCockpitViewport.js` | `src/platform/viewport.js` (shim 유지) |
| `src/InstallControl.jsx` | `src/platform/install.js` + `src/app/dialogs/InstallDialog.jsx` (shim 유지) |
| `src/AppRecovery.jsx` | `src/platform/AppRecovery.jsx` |
| `src/style.css` | `src/styles/base.css` |
| `src/workbench.css` (1,293줄·126KB) | `src/styles/{layout,picker,controls,panels,cockpit,clusters,clusters-styles,responsive}.css` + `index.css` 진입점 |
| `src/cockpit.css`(미사용), `src/assets/showroom/engine.webp`(미참조) | 삭제 |
| (신규) | `src/platform/storage.js`, `ARCHITECTURE.md`, `AGENTS.md`, `scripts/module-report.mjs` |

2~4단계의 옛 경로→새 경로 표는 각 단계 릴리즈에서 이 절 아래에 추가한다.
