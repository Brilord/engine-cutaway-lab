// 모듈: render/mechanics — 책임: v3.13.0 엔진 3D 기계 디테일(카운터웨이트·베어링 캡·오일링·연료레일·COP·촉매·냉각 리브·워터펌프). 의존: core, render(three). 테스트: tests/v3130-bugs-detail.test.js
export * from './model.js';
export {buildRenderMechanics,buildExhaustHardware} from './build.js';
export {updateRenderMechanics} from './update.js';
