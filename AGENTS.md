# AGENTS.md — Engine Cutaway Lab에서 작업하는 AI를 위한 규칙 (v3.20.0)

## 먼저 읽을 것 (이 순서대로)
1. `ARCHITECTURE.md` (레이어 규칙 · 모듈 맵 · 저장 키 · 변경 유형별 파일표 · 마이그레이션 이력)
2. 작업 대상 모듈의 공개 배럴(`src/audio/player/index.js`, `src/render/fx/index.js`, `src/features/engine/EngineControls.jsx` 등) 머리말
3. `src/core/sim/simulation.js`의 `initialSimulation`/`stepSimulation` 반환 형태, `src/app/controller/useEngineLab.js`의 반환 계약

## 레이어 규칙 (`tests/architecture.test.js` + `npm run modules`가 모든 파일에 강제)
- core(`src/core/`): 순수. react/three/DOM/WebAudio/localStorage 금지
- audio/model(`src/audio/model/`): 순수 모델. core만 import
- audio/prefs(`src/audio/prefs.js`): core · audio/model · platform
- audio/player(`src/audio/player/`): WebAudio 그래프. core · audio/model · audio/prefs · platform만. react/three 금지. `EngineAudio` 공개 메서드 계약 유지
- audio/offline(`src/audio/offline/`): Node 테스트·스크립트 전용. DOM·react 금지
- render(`src/render/`): THREE만. react/audio/features/ui 금지. `render/model/*`(순수), `render/fx/*`, `render/mechanics/*`, `render/assemblies/*`
- platform(`src/platform/`): 자체 + react 훅/AppRecovery만 (AppRecovery의 `ui/i18n` 예외 1개)
- ui(`src/ui/`): core(상수 읽기) · platform · ui · react. features·three·audio 금지
- features(`src/features/<name>/`): core · ui · platform · features · react. three·render·audio/player·localStorage 직접 금지
- app(`src/app/`): 조립·수명주기만. core 로직 구현 금지. `app/controller/*`는 반환 계약(~90키) 유지
- 단방향: `platform → core → {audio, render} → features → ui → app → main.jsx` (역방향·순환 금지)
- 저장: `src/platform/storage.js`를 통해서만(`getStorage/safeGet/safeSet/readJSON/writeJSON`). `localStorage` 문자열은 이 파일에만. 키는 도메인 prefs 모듈이 소유
- 루트 `src/*.js(x)`는 `main.jsx`와 문서화된 호환 shim(`SHIMS`, 12줄 미만 re-export)뿐이다. 새 코드는 새 모듈 경로를 import한다

## 파일 규칙
- 코드 파일 ≤ 250줄 권장, 300줄 초과 시 `npm run modules` 실패. CSS ≤ 400줄. 파일 ≤ 32KB(데이터 사전·`styles/base.css` 예외)
- 한 폴더 = 한 모듈. 밖에서는 배럴(`index.js`/공개 파일)로만 import
- 컴포넌트 파일 하나에 public 컴포넌트 하나(하위 컴포넌트는 같은 폴더 파일로 분리)
- 데이터(i18n·카탈로그)와 로직을 같은 파일에 섞지 않는다 (`// data-only` 머리말 예외: `ui/i18n/en.js`·`ko.js`)
- `en.js`·`ko.js`는 키 집합이 정확히 같아야 한다(현재 684=684, 테스트가 검사)
- 새 export는 단위·범위·기본값을 JSDoc/주석으로 명시

## 작업 순서
1. `ARCHITECTURE.md`의 "변경 유형별 열어볼 파일"에서 열 파일 2~3개를 고른다
2. 테스트를 먼저/함께 고친다: `npm test` (Node만, 수 초)
3. UI·렌더·오디오 그래프 변경이면 `node scripts/smoke.mjs`, 오디오는 `node scripts/exhaust-samples.mjs out/` 전후 비교
4. `npm run modules`로 위반 0 확인
5. 버전 올림은 `package.json`(+lock), `CHANGELOG.md` 1항목, `README.md`의 최신 버전 절만 수정. 부제(`ui/i18n/{en,ko}.js`의 `app.subtitle`)와 `scripts/smoke.mjs`의 버전 마커도 함께 올린다.

## 하지 말 것
- 물리 상수·단위 변경(코어 계약) — 별도 제안 문서로
- 파라미터 이름(`SimulationState`·`LabConfig`·`audioParams`)·`useEngineLab()` 반환 키 변경 — 하위 호환 불가
- 저장 키 문자열 변경 (예: `engine-lab-exhaust-space`)
- 레이어 역방향 import · `localStorage` 직접 접근 · 300줄 초과 파일
- `README.md` 전체 재작성 / 버전별 문서 삭제
- 업로드 zip에 README·CHANGELOG·package-lock 포함(별도 docs zip으로)
