import spec from '../docs/feature-spec.json';
import { local, PATHS, SOFI } from './datasets.ts';
import { abortOpen, crsFix, errorTable, fail, geoidCompare, guideOnly, type ItemActionId, open, type Scenario } from './scenarios.ts';
import type { StyleId } from './styles.ts';

export interface Item {
  readonly no: number;
  readonly major: string;
  readonly middle: string;
  readonly minor: string;
  /** The test item exactly as submitted (docs/feature-spec.json). */
  readonly text: string;
  /** What to do and where to look while demoing it. */
  readonly guide: string;
  readonly scenario: Scenario;
  readonly actions?: readonly ItemActionId[];
  /** A style this item is about, offered as its own button. */
  readonly style?: StyleId;
}

type Definition = Pick<Item, 'guide' | 'scenario' | 'actions' | 'style'>;

const DEFINITIONS: Record<number, Definition> = {
  1: {
    guide: '터미널: npm ls copc-tileset-provider → copc-tileset-provider@0.11.1 (npm 레지스트리에서 설치됨).',
    scenario: guideOnly,
  },
  2: {
    guide: 'VS Code로 src/try-types.ts를 열고 옵션 객체 { } 안에서 Ctrl+Space(맥 ⌃Space) → 옵션 이름과 설명이 뜬다.',
    scenario: guideOnly,
  },
  8: {
    guide: '낮은 측면 시점에서 점군 가장자리의 길·경계가 위성영상(지형)의 길과 그대로 이어진다. "geoidHeight 없이 다시 열기"를 누르면 점군이 약 23 m 떠서 가장자리 아래 지형이 어긋나 보인다.',
    scenario: geoidCompare,
    actions: ['reopenWithoutGeoid'],
  },
  17: {
    guide: 'DevTools › Performance에서 기록 후 새로고침 → Worker 스레드 트랙에 wasm 함수가 보이고 Main 트랙에는 없다.',
    scenario: open(),
  },
  46: {
    guide: '오류 패널: InvalidSourceUrlError, 메시지에 new URL(…, location.href)로 바꾸는 코드.',
    scenario: fail('relativeUrl'),
  },
  47: {
    guide: '오류 패널: NotCopcError — 375번지 레코드가 LASF_Projection/2112라는 설명과 pdal translate 명령.',
    scenario: fail('notCopc'),
  },
  48: {
    guide: "오류 패널: CrsNotRegisteredError, 메시지에 EPSG:2992, registerCrs(2992, '<proj4 definition>'), https://epsg.io/2992.",
    scenario: fail('unregisteredCrs'),
  },
  49: {
    guide: '48번과 같은 오류가 난 뒤, 입력창의 정의로 "registerCrs 실행 후 다시 열기" → 오류가 사라지고 점군이 표시된다.',
    scenario: crsFix,
  },
  50: {
    guide: '오류 패널: CrsDefinitionUnusableError (+nadgrids 격자 이동은 Worker에 전달할 수 없음).',
    scenario: fail('gridShift'),
  },
  51: {
    guide: '오류 패널: CrsGeoidHeightNotFiniteError.',
    scenario: fail('nanGeoid'),
  },
  52: {
    guide: '오류 패널: RangeUnsupportedError (HTTP 200). Network의 no-range 요청 전송량이 81 MB보다 훨씬 작고, 터미널 로그에 (client closed).',
    scenario: fail('noRange'),
  },
  53: {
    guide: '오류 패널: RangeRequestFailedError, 메시지에 HTTP 404와 URL·권한 확인 안내.',
    scenario: fail('missing'),
  },
  54: {
    guide: '오류 패널: RangeNetworkError. Console에 CORS 차단 메시지, 터미널 로그에 반대쪽 주소(localhost/127.0.0.1)로 온 요청.',
    scenario: fail('noCors'),
  },
  55: {
    guide: '오류 패널의 표: 46~54번 오류 8가지가 모두 instanceof CopcTilesetError = true이고 code가 서로 다르다.',
    scenario: errorTable,
  },
  15: {
    guide: 'scene.primitives.add(provider) 후 지구본에 점군이 나타난다.',
    scenario: open(),
  },
  21: {
    guide: '스타일 없음 상태에서 점들이 파일의 원본 RGB로 다양하게 칠해져 있다.',
    scenario: open(),
  },
  22: {
    guide: '"이 항목의 스타일 적용"을 누르면 건물 점만 남는다. 식: ${Classification} === 6',
    scenario: open(),
    style: 'buildings',
  },
  23: {
    guide: '"이 항목의 스타일 적용" → 반사 강도 상위 절반만 남는다. 식: ${Intensity} > 6144',
    scenario: open(),
    style: 'intensity',
  },
  24: {
    guide: '"이 항목의 스타일 적용" → 비행 경로 절반만 남는다. 식: ${GpsTime} > 247557',
    scenario: open(),
    style: 'gpsTime',
  },
  25: {
    guide: '"이 항목의 스타일 적용" → 두 번째 이후 반사점(19%)만 남는다. 식: ${ReturnNumber} > 1',
    scenario: open(),
    style: 'laterReturns',
  },
  26: {
    guide: '"이 항목의 스타일 적용" → 다중 반사 펄스의 점(47.5%)만 남는다. 식: ${NumberOfReturns} > 1',
    scenario: open(),
    style: 'multiReturn',
  },
  37: {
    guide: '"이 항목의 스타일 적용" → 지면 갈색·식생 초록·건물 붉은색·물 파랑. 선택 상자에서 "스타일 없음"으로 되돌린다.',
    scenario: open(),
    style: 'byClass',
  },
  38: {
    guide: '"이 항목의 스타일 적용" → 지면(Classification 2)만 남는다.',
    scenario: open(),
    style: 'ground',
  },
  39: {
    guide: '"이 항목의 스타일 적용" → 식생(Classification 3~5)이 사라진다.',
    scenario: open(),
    style: 'noVegetation',
  },
  40: {
    guide: '선택 상자로 스타일을 여러 번 바꿔도 stats 요청 수가 그대로다 (셰이더에서 평가).',
    scenario: open(),
  },
  41: {
    guide: '점군을 클릭 → 클릭 위치 패널에 위도·경도·높이와 "대상 점군".',
    scenario: open(),
  },
  44: {
    guide: '"destroy() 호출"을 두 번 누른다 → 점군이 사라지고 두 번째에도 오류 패널이 비어 있다.',
    scenario: open(),
  },
  45: {
    guide: '"destroy() 호출" 후 Threads의 blob: Worker가 사라지고, "확대"를 눌러도 Network에 copc.laz 요청이 없다.',
    scenario: open(),
  },
  27: {
    guide: 'Network에서 copc.laz 요청을 모두 선택 → 요청마다 Range 헤더, 응답은 모두 206.',
    scenario: open(),
  },
  28: {
    guide: 'S3 응답 헤더에 Access-Control-Expose-Headers가 없다. 그래도 점군이 표시된다 (위치를 확인하지 않는 완화 검증).',
    scenario: open(),
  },
  30: {
    guide: 'stats 현재 전송량이 8.1 MB(파일의 10%) 미만. 가만히 두면 요청 수가 고정되고, "확대"를 누르면 늘어난다.',
    scenario: open(),
  },
  31: {
    guide: 'stats 패널 "병합 절약"이 0보다 크다.',
    scenario: open(),
  },
  32: {
    guide: '터미널 서버 로그에 503 (first attempt)가 찍히고, stats 재시도가 0보다 크며, 점군은 정상 표시.',
    scenario: open({ url: local(PATHS.flaky) }),
  },
  33: {
    guide: 'Network에 missing.copc.laz 요청이 1회뿐이고 오류 패널에 RangeRequestFailedError.',
    scenario: fail('missing'),
  },
  34: {
    guide: '"확대"(또는 마우스 휠)로 가까이 갈수록 점이 촘촘해지고 stats 전송량이 늘어난다.',
    scenario: open(),
  },
  35: {
    guide: '"maximumScreenSpaceError 16 → 4"를 누르면 같은 시점에서 타일이 더 로드되어 전송량이 늘어난다.',
    scenario: open(),
    actions: ['msse4'],
  },
  36: {
    guide: '"하위 페이지 위치로 이동"을 누르면 stats의 hierarchy 페이지가 0에서 늘어난다.',
    scenario: open({ dataset: SOFI }),
    actions: ['sofiSubPage'],
  },
  3: {
    guide: 'DevTools › Sources › Threads(또는 Page 트리)에서 blob: Worker 4개. 이름 있는 Worker 2개는 Cesium 지형 처리용.',
    scenario: open(),
  },
  4: {
    guide: 'Threads에서 blob: Worker 2개 (workerPoolSize: 2).',
    scenario: open({ workerPoolSize: 2 }),
  },
  5: {
    guide: 'Threads에 custom-worker.ts Worker가 보이고 blob: Worker는 없으며 점군이 표시된다. 코드: src/custom-worker.ts 한 줄.',
    scenario: open({ customWorker: true }),
  },
  7: {
    guide: 'SoFi 점군이 회색으로 표시되면 통과 (registerCrs(32611, …) 후 열기). 콘솔의 수직 좌표계 경고는 이 파일이 수직계를 선언하기 때문.',
    scenario: open({ dataset: SOFI }),
  },
  9: {
    guide: 'DevTools › Console의 경고: EPSG:6360, 데이터 중심 위·경도, geoidHeight 보정 방법.',
    scenario: open({ geoidHeight: null }),
  },
  13: {
    guide: 'stats 패널 "열기 직후": 요청 3회, 약 88 KB (2.0 GB 파일).',
    scenario: open({ dataset: SOFI }),
  },
  14: {
    guide: '오류 패널에 AbortError. Network에 이후 요청이 없다 (첫 요청은 취소됨으로 보일 수 있음).',
    scenario: abortOpen,
  },
  16: {
    guide: '카메라가 provider.extent로 이동해 데이터 범위를 내려다본다.',
    scenario: open({ camera: 'extent' }),
  },
  19: {
    guide: 'SoFi(포인트 포맷 6, 색상 없음)가 Cesium 기본 회색으로 표시되고 타일 실패가 0.',
    scenario: open({ dataset: SOFI }),
  },
  20: {
    guide: '점군이 위성영상의 Autzen 경기장(미국 오리건주 유진) 위에 정확히 겹친다.',
    scenario: open(),
  },
  29: {
    guide: 'stats 패널 "fetch 옵션 호출" 횟수가 "현재 요청" 횟수와 같다.',
    scenario: open({ countFetch: true }),
  },
  6: {
    guide: '오류 패널이 비어 있고 Autzen 점군이 표시되면 통과. registerCrs(2992, …)를 먼저 호출한 뒤 열었다.',
    scenario: open(),
  },
  10: {
    guide: 'stats 패널에 통계가 나오면 provider가 생성된 것. 호출 코드는 src/scenarios.ts의 fromUrl 한 줄.',
    scenario: open(),
  },
  11: {
    guide: 'DevTools › Network를 연 채로 새로고침 → 첫 autzen-classified.copc.laz 요청 › Headers › Range: bytes=0-588.',
    scenario: open(),
  },
  12: {
    guide: 'stats 패널 첫 줄 "열기 직후": 요청 3회, 10,846 B.',
    scenario: open(),
  },
  18: {
    guide: 'Autzen(포인트 포맷 7)이 컬러로 표시되고 stats의 타일 실패가 0이면 통과.',
    scenario: open(),
  },
  42: {
    guide: 'stats 패널의 요청·전송량·재시도·병합 절약·낭비, registryEntries·hierarchy 페이지 값.',
    scenario: open(),
  },
  43: {
    guide: 'stats 패널 아래 예산 표: rangeBody·decode·hostRequests의 승인·보류·거부·최대.',
    scenario: open(),
  },
};

export const ITEMS: readonly Item[] = spec.items.map((entry) => {
  const definition = DEFINITIONS[entry.no];
  if (definition === undefined) throw new Error(`item ${entry.no} has no definition`);
  return { ...entry, ...definition };
});
