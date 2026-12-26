# Engine Lab v3.6.0 — 고장·진단 모드와 0→100 km/h · 400 m(¼마일) 드래그 대결

이 문서는 v3.6.0에서 추가한 두 기능(**Fault & Diagnostics**, **Drag Race Battle**)의 모델, 계수, UI 진입점,
검증 방법과 한계를 기록합니다. 모든 수치는 `npm test`(230개)와 `node scripts/smoke.mjs`가 실제 솔버를 돌려 얻은 값입니다.

---

## 1. 고장·진단 모드 (Fault & Diagnostics)

### 1.1 원칙
- 순수 모델 `src/faults.js` (React·DOM·오디오·렌더링 의존 없음; `tests/architecture.test.js` 그래프에 등록).
- 세 고장 모두 **강도 0~100%**이며 기본값은 **0(정상)**. 0일 때 돌려주는 모든 계수는 정확히 `1`이고
  `simulation.js`는 tune에 `coolingFault: 0`만 더할 뿐이므로, 기존 벤치마크·검증 수치는 비트 단위로 동일합니다
  (`tests/v360-improvements.test.js`의 "all-zero faults must not change a single value"와 기존 221개 테스트가 보장).
- 고장은 표시용 연출이 아니라 **물리 솔버 안**에서 작용합니다: 토크 배율, 부스트 한계, 냉각 열배출, 노킹 위험.

### 1.2 세 고장의 효과

| 고장 | 물리 작용 | 계수 (100%에서) | 연동 출력 |
|---|---|---|---|
| **실화 (Misfire)** | 실린더 점화 누락 → 남은 출력 펄스가 사라짐. 결정적 2음 변조(3.7 Hz + 8.3 Hz)로 토크 맥동, 별도로 ±RPM 흔들림 | 평균 토크 −34 %, 맥동 ±24 %(토크 배율 0.42~0.92), RPM ±3.5 % | `misfirePopHz/Gain`(불규칙 저주파 팝), 3D 엔진 흔들림(진동 진폭 0.55~1), RPM/출력 계기 |
| **부스트 리크 (Boost Leak)** | 터보·슈퍼차저가 명령 부스트의 `(1 − 0.82·i)`까지만 도달. 흡기 매니폴드 압력·밀도가 낮아져 중·고속 출력 저하 | 부스트 한계 −82 % (i=0.8 → 0.18배), 추정 출력 손실 22 %·i | `boostLeakHissGain/Hz`(2.4~3.3 kHz 대역 히스), 부스트 게이지·배지 |
| **과열 · 냉각 계통 고장 (Overheat)** | `stepCooling()`의 열배출을 `(1 − 0.85·i)`로 저하(공랭·수랭 모두). 냉각수 온도 상승 → 노킹 위험 보정 `0.35·i·clamp((coolant−95)/40)` → 임계 온도에서 **림프 모드** | 냉각 효율 −85 %, 림프 토크 −62 %까지(냉각수 112→124 °C 선형, 공랭은 금속 180→200 °C) | 온도 배지, 노킹 배지, `fault.status.limp` 배지, 림프 경고 문구 |

- **실화**: `faults.js misfireEffect()`가 `timeSec`(= `meter.seconds`)의 함수로 `torqueScale`, `rpmJitter`, `vibration`을 돌려줍니다.
  `simulation.js`는 (a) 크랭크 동역학 미리보기와 실제 출력 배율에 같은 토크 배율을 적용하고, (b) `advancePower` 뒤 `power.rpm *= (1 + rpmJitter)`로
  회전 흔들림을 넣고, (c) `useEngineLab.js`가 `misfirePop` 오디오와 `EngineScene`의 `vibration`(루트 그룹 0.02 단위 미세 진동)에 전달합니다.
- **부스트 리크**: `advanceTurbo(..., limitScale)`에 `1 − 0.82·i`를 넘깁니다. 자연흡기(`TURBO_TYPES[type].max === 0`, 예: 911 GT3, Mustang GT)에서는
  `boostLeakFactor()`가 항상 `limitScale: 1, active: false`를 돌려주고, UI는 토글을 비활성화하고 안내 문구(`fault.boostLeak.na`)를 표시합니다.
  터보 차량(Elantra N 1.15 bar, M340i 1.05 bar, G70 1.25 bar, Chiron 1.8 bar)에서만 작동합니다.
- **과열**: `stepCooling()`이 `tune.coolingFault`(0~1)로 수랭 라디에이터의 `ua`와 실질 열배출을, 공랭은 핀/오일 열배출을 곱합니다.
  `knockRisk()`는 `tune.coolingFault`가 있을 때만 뜨거운 상태에서 보정을 더합니다. `limpScale()`은 액체 냉각 `max(coolant, blockTemp−35)` 기준
  112 °C부터 124 °C까지 토크를 최대 38 %까지 줄이며, 0%에서는 항상 `scale: 1`입니다.

### 1.3 진단 요약과 UI
- `diagnoseFaults({faults,spec,bench,turbo,power,boostLimit,turboType})`가 활성 고장, 증상(`symptomKey`), 원인(`causeKey`),
  고장별 예상 출력 손실(%), 합산(곱셈 결합) 손실, 림프 여부, 심각도(`ok/warn/danger`), 상태 문구 키를 돌려줍니다.
  - 실화 손실 = 34 %·i, 부스트 리크 손실 = 22 %·i(과급기 있을 때만), 과열 손실 = `(1 − limpScale)·100 %`.
  - 예: 실화 50 % + 부스트 리크 80 % + 과열 20 %(118 °C) → `3개 활성 · 예상 출력 −36 %`, `위험`, 림프 활성.
- **진입점**: 계기 클러스터 하단의 **진단 배지**(`.faultBadge`, 기존 5개 상태 배지와 별도 클래스) — 정상/고장 있음/출력 제한(림프)과 개수·손실% 표시.
  누르면 **고장·진단 대화상자**가 열립니다.
  - 쉬운 보기(Simple): 고장별 **켜기/끄기** 토글(켜면 60 %), 증상·원인·예상 손실 표시.
  - 전문가 보기(Pro): 0~100 % **강도 슬라이더**, 원인·증상 설명, `모두 정상으로` 초기화. Drive 작업공간에도 같은 컨트롤(`FaultSection`)이 펼쳐져 있습니다.
- 기존 `statusBadges()`의 5개 배지(온도·노킹·연료·브레이크·부스트)는 그대로이며, 고장 모드의 온도·노킹·부스트 변화가 그대로 반영됩니다.
- `KO/EN` 문자열과 용어집(`boostleak`, `limp`)을 추가했습니다. 파워트레인을 바꾸면 고장은 모두 0으로 초기화됩니다.

### 1.4 실측 예시 (테스트에서 그대로 확인)
- Elantra N 정지 출발 4초: 정상 81.6 km/h → 실화 60 % 76.5 km/h, RPM 흔들림 동반.
- Elantra N 12초: 정상 부스트 1.15 bar·201 kW → 부스트 리크 100 % 0.21 bar·~120 kW.
- Elantra N 전개 스로틀 25초 과열 100 %: 냉각수 90 → 약 112 °C(18초) → 림프로 출력 206 → 약 125 kW, 노킹 0.27 → 0.63.
- 911 GT3(NA)에 부스트 리크 100 %: 부스트 0, 속도·출력이 정상과 완전히 동일.

---

## 2. 0→100 km/h · 400 m(¼마일) 드래그 대결

### 2.1 모델 (`src/drag.js`, 순수)
기존 종방향·변속·트랙션 솔버(`stepSimulation`, 100 Hz)를 그대로 돌립니다. 별도 근사식이나 사전 계산값은 없습니다.
- 설정: `selector:'D'`, 스로틀 100 %, 트랙션 컨트롤·ABS 기본 켜짐, 마른 아스팔트, 평지, 짐 75 kg, `aeroMode:'top'`,
  웜업 90 °C, `runVehicleBenchmark`와 동일한 **예열된 론치**(`calibration.launchRPM`, `boost·preboost`).
- **롤아웃 공제 없음**: 정지 상태에서 출발한 순수 기록입니다. 기존 벤치마크의 0–60/¼마일 체크는 1 ft 롤아웃을 공제한 값이라
  Elantra N·Mustang·G70·Prius의 드래그 기록은 그 체크보다 약 0.2~0.3초 깁니다.
- 측정 항목:
  - `zeroTo60mph`: 속도 96.56064 km/h 도달 시간(스텝 사이 선형 보간)
  - `zeroTo100`: 100 km/h 도달 시간
  - `quarterSeconds`: 402.336 m(¼마일 = '400 m' 드래그 스트립 클래스) 통과 시간
  - `trapKmh`: 마지막 20.1168 m(⅛마일) 구간 평균 속도 = `20.1168 / (t400 − t382.2192) × 3.6`
  - `peakKmh`, `peakG`, 변속 횟수, 그리고 **50 ms 간격 샘플**(`{t, distance, kmh, gear, rpm}`)
- `sampleAt(result, t)`가 샘플 사이를 보간해 라이브 레인 재생에 사용합니다. 결과는 결정적(동일 입력 → 동일 객체)입니다.
- 일반 엔진(도로 모델 없음)은 `{valid:false, reason:'no-road-model'}`을 돌려주고, UI 선택기는 **실차 7종만** 나열하며 안내 문구를 표시합니다.

### 2.2 결과 (실차 7종, 75 kg, 기본값)

| 차량 | 0→100 km/h | 0→60 mph | 400 m (¼마일) | 종속도 | 참고(체크리스트) | 최고 속도(모델) |
|---|---|---|---|---|---|---|
| 2025 Hyundai Elantra N · DCT | 5.29 s | 5.02 s | 13.56 s | 170.4 km/h | 13.3 s / 171.7 km/h (MotorTrend, 1-ft 롤아웃 포함) | 171.6 km/h |
| 2025 BMW M340i xDrive | 4.39 s | 4.16 s | 12.54 s | 179.7 km/h | 12.2 s / 180.2 km/h (C/D, 롤아웃) | 181.2 km/h |
| 2024 Ford Mustang GT conv. | 4.40 s | 4.21 s | 12.37 s | 191.0 km/h | 12.2 s / 188.0 km/h (MotorTrend) | 192.5 km/h |
| Bugatti Chiron | 2.42 s | 2.33 s | 9.30 s | 254.8 km/h | (공개 ¼마일 체크 없음) | 256.5 km/h |
| 2024 Toyota Prius LE | 7.55 s | 7.22 s | 15.72 s | 150.7 km/h | 15.5 s / 147.6 km/h (MotorTrend, 롤아웃) | 151.7 km/h |
| 2022 Porsche 911 GT3 PDK | 3.41 s | 3.27 s | 11.16 s | 209.1 km/h | (공개 ¼마일 체크 없음) | 210.8 km/h |
| 2022 Genesis G70 3.3T AWD | 5.17 s | 4.81 s | 13.28 s | 177.8 km/h | 13.1 s / 175.4 km/h (C/D, 롤아웃) | 179.2 km/h |

- ¼마일·종속도는 0–100/0–60처럼 캘리브레이션 목표로 맞춘 값이 아니라 **솔버의 예측치**입니다. 대부분 참고값 대비 시간 +1~3 %,
  종속도 −1~+2 % 범위이며, G70은 롤아웃 공제 차이를 감안하면 시간이 다소 낙관적입니다(13.28 s vs 롤아웃 기준 13.1 s, 공제 없는 기준으로는 +0.2~0.3초 기대).
- 0→100 일치도 테스트: GT3·M340i·Chiron은 기존 `runVehicleBenchmark` 결과와 0.12초 이내.

### 2.3 대결 UI (Compare 대화상자 안 탭)
- 기존 **비교(Compare)** 대화상자(헤더 Compare 버튼 / Simple 빠른 바 비교 버튼)에 **비교 | 드래그 대결** 탭을 추가했습니다.
- 드래그 탭: 실차 7종 중 **A/B 선택(⇄ 교환)** → 4개 지표 표(0→100, 0→60, 400 m, 종속도 + Δ(B−A)) →
  **출발** 버튼 → **3-2-1-GO!** 카운트다운 → 두 레인의 진행 바(집게 표식)·실시간 속도/거리/진행률 → 결승선 통과 →
  **승자 배지(🏆)**, **승부차 Δs**, **종속도 차 Δkm/h**, 0→100 차 Δs, **다시 달리기** 버튼.
- 재생은 미리 계산한 50 ms 샘플을 `requestAnimationFrame`으로 재생만 하며, 같은 물리 솔버 결과를 보여줍니다.
- 320×480·Pixel 7·가로 화면에서 대화상자가 뷰포트 안에 들어오고 레인/표가 줄바꿈으로 버티는 것을 스모크가 확인합니다(`drag dialog fits`).
- `KO/EN` 완비.

---

## 3. 검증 요약
- `npm test` **230/230** (기존 221 + v3.6 신규 9개: 기본값 OFF 동일성, 실화, 부스트 리크·NA 예외, 과열·림프, 진단 요약, 드래그 7종 유한성·일관성, 벤치마크 일치·일반 엔진 거부, 대결 승자·Δ, KO/EN 문자열).
- `npm run build` 성공 → `dist/downloads/Engine-Lab-Full.html`(V3.6).
- `node scripts/smoke.mjs` PASS: desktop(비교·드래그 실제 주행 완료·고장 대화상자·Pro 슬라이더·오프라인), Android portrait, 320×480, Android landscape, offline standalone.
- 산출물 스크린샷: `downloads/ecl-v3.6.0-desktop-fault-ko.png`, `ecl-v3.6.0-desktop-drag-ko.png`, `ecl-v3.6.0-desktop-drag-countdown-ko.png`,
  `ecl-v3.6.0-desktop-fault-live-ko.png`, `ecl-v3.6.0-pixel7-drag-ko.png`, `ecl-v3.6.0-pixel7-fault-ko.png`, `ecl-v3.6.0-small320-drag-ko.png` 등.

## 4. 한계
- 고장 계수(토크 −34 %, 부스트 −82 %, 냉각 −85 %, 림프 112–124 °C)는 물리 기반의 **대표 가정치**이며 OEM 고장 데이터/실측이 아닙니다.
- 실제 엔진은 실화 시 미연소 연료가 촉매로 들어가 배기 온도를 올리고 고장 코드(DTC)를 남기지만, 이 모델은 촉매·배기 온도·OBD 코드를 모델링하지 않습니다.
- Web Audio 팝/히스와 3D 진동은 헤드리스 Chromium에서 코드 경로만 확인했고 실기기 청감·터치감은 검증하지 않았습니다.
- 드래그 타임은 100 Hz 고정 스텝 솔버의 추정치이며, 타이어 슬립 전체 해석이나 실측 드래그 스트립 데이터가 아닙니다. 마찰·접지·공기역학은 각 차량 프로필의 가정값을 그대로 씁니다.
