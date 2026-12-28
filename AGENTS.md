# AGENTS.md — Engine Cutaway Lab에서 작업하는 AI를 위한 규칙

## 먼저 읽을 것 (이 순서대로)
1. `ARCHITECTURE.md` (레이어 규칙 · 모듈 맵 · 저장 키 · 변경 유형별 파일표 · 마이그레이션 이력)
2. 작업 대상 모듈의 공개 배럴(`src/audio/model/index.js` 등) 머리말 (책임·의존·공개 API·테스트 경로)
3. `src/core/sim/simulation.js`의 `initialSimulation`/`stepSimulation` 반환 형태 (SimulationState 스키마는 4단계에 `core/state/types.js`로 고정 예정)

## 레이어 규칙 (`tests/architecture.test.js`가 강제 · 새 모듈 폴더 기준)
- core(`src/core/`): 순수. react/three/DOM/WebAudio/localStorage 금지
- audio/model(`src/audio/model/`): 순수 모델. core만 import
- audio/prefs(`src/audio/prefs.js`): core · audio/model · platform
- platform(`src/platform/`): 자체 + react 훅/AppRecovery만 (AppRecovery의 `ui/i18n` 예외 1개)
- ui(`src/ui/`): core(상수 읽기) · platform · ui · react. features·three·audio 금지
- features(`src/features/<name>/`): core · ui · platform · 같은 폴더. three·render·audio/player·localStorage 직접 금지
- app(`src/app/`): 조립·수명주기만. core 로직 구현 금지
- 단방향: `platform → core → {audio, render} → features → ui → app` (역방향 금지)
- 저장: `src/platform/storage.js`를 통해서만(`safeGet/safeSet/readJSON/writeJSON`). 키는 도메인 prefs 모듈이 소유
- v3.12.0의 옛 경로 shim(`uiPrefs.js`·`audioModel.js`·`clusterStyles.js`·`runtime.js`·`InstallControl.jsx`·`useCockpitViewport.js`)은 한 릴리즈만 유지한다. 새 코드는 새 모듈에서 직접 import한다.

## 파일 규칙
- 코드 파일 ≤ 250줄 권장, 300줄 초과 시 `npm run modules`가 실패(새 모듈)/경고(레거시). CSS ≤ 400줄. 파일 ≤ 32KB(데이터 사전 예외).
- 한 폴더 = 한 모듈. 밖에서는 `index.js`(또는 공개 파일)로만 import
- 컴포넌트 파일 하나에 public 컴포넌트 하나(하위 컴포넌트는 같은 폴더 파일로 분리)
- 데이터(i18n·카탈로그)와 로직을 같은 파일에 섞지 않는다 (`// data-only` 머리말 예외: `ui/i18n/en.js`·`ko.js`)
- `en.js`·`ko.js`는 키 집합이 정확히 같아야 한다(현재 620=620, 테스트가 검사)
- 새 export는 단위·범위·기본값을 JSDoc/주석으로 명시

## 작업 순서
1. `ARCHITECTURE.md`의 "변경 유형별 열어볼 파일"에서 열 파일 2~3개를 고른다
2. 테스트를 먼저/함께 고친다: `npm test` (Node만, 수 초)
3. UI·렌더·오디오 그래프 변경이면 `node scripts/smoke.mjs`, 오디오는 `node scripts/exhaust-samples.mjs out/` 전후 비교
4. `npm run modules`로 새 모듈 위반 0 확인
5. 버전 올림은 `package.json`(+lock), `CHANGELOG.md` 1항목, `README.md`의 최신 버전 절만 수정. 부제(`ui/i18n/{en,ko}.js`의 `app.subtitle`)와 `scripts/smoke.mjs`의 버전 마커도 함께 올린다.

## 하지 말 것
- 물리 상수·단위 변경(코어 계약) — 별도 제안 문서로
- 파라미터 이름(`SimulationState`·`LabConfig`·`audioParams`) 변경 — 하위 호환 불가
- 저장 키 문자열 변경 (예: `engine-lab-exhaust-space`)
- `README.md` 전체 재작성 / 버전별 문서 삭제
- 업로드 zip에 README·CHANGELOG·package-lock 포함(별도 docs zip으로)
