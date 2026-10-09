import spec from '../docs/feature-spec.json';
import { local, PATHS, SOFI } from './datasets.ts';
import { abortOpen, crsFix, crsPair, errorTable, fail, geoidCompare, guideOnly, type ItemActionId, open, type Scenario } from './scenarios.ts';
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
  /**
   * Names the state this page load shows. Clicks are compared with the last
   * click made in a different state, so the click panel reads the height a
   * spot gained or lost between them (item 7).
   */
  readonly clickState?: () => string;
}

type Definition = Pick<Item, 'guide' | 'scenario' | 'actions' | 'style' | 'clickState'>;

const DEFINITIONS: Record<number, Definition> = {
  1: {
    guide: '터미널: npm ls copc-tileset-provider → copc-tileset-provider@0.11.1 (npm 레지스트리에서 설치됨).',
    scenario: guideOnly,
  },
  2: {
    guide: 'VS Code로 src/try-types.ts를 열고 옵션 객체 { } 안에서 Ctrl+Space(맥 ⌃Space) → 옵션 이름과 설명이 뜬다.',
    scenario: guideOnly,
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
  6: {
    guide: 'Autzen이 registerCrs(2992, …) 후 열려 표시되고 오류 패널이 비어 있다. "SoFi로 다시 열기"를 누르면 registerCrs(32611, …) 후 SoFi가 열린다.',
    scenario: crsPair,
    actions: ['switchDataset'],
  },
  7: {
    guide: '경기장 오른쪽의 넓은 회색 주차장이나 아래쪽 강물처럼 평평한 곳을 클릭해 높이를 본다. "geoidHeight 없이 다시 열기"를 누르고 같은 곳을 클릭하면 클릭 위치 패널에 "보정 상태보다 +23 m" 안팎이 표시된다. 나무처럼 높낮이가 있는 곳은 값이 흔들린다.',
    scenario: geoidCompare,
    actions: ['toggleGeoid'],
    clickState: () => (new URLSearchParams(location.search).get('geoid') === 'none' ? '미보정' : '보정'),
  },
  8: {
    guide: 'DevTools › Console의 경고: EPSG:6360, 데이터 중심 위·경도, geoidHeight 보정 방법.',
    scenario: open({ geoidHeight: null }),
  },
  9: {
    guide: 'stats 패널에 통계가 나오면 provider가 생성된 것. 호출 코드는 src/scenarios.ts의 fromUrl 한 줄.',
    scenario: open(),
  },
  10: {
    guide: 'DevTools › Network를 연 채로 새로고침 → 첫 autzen-classified.copc.laz 요청 › Headers › Range: bytes=0-588.',
    scenario: open(),
  },
  11: {
    guide: 'stats 패널 첫 줄 "열기 직후": 요청 3회, 10,846 B.',
    scenario: open(),
  },
  12: {
    guide: 'stats 패널 "열기 직후": 요청 3회, 약 88 KB (2.0 GB 파일).',
    scenario: open({ dataset: SOFI }),
  },
  13: {
    guide: '오류 패널에 AbortError. Network에 이후 요청이 없다 (첫 요청은 취소됨으로 보일 수 있음).',
    scenario: abortOpen,
  },
  14: {
    guide: 'scene.primitives.add(provider) 후 지구본에 점군이 나타난다.',
    scenario: open(),
  },
  15: {
    guide: '카메라가 provider.extent로 이동해 데이터 범위를 내려다본다.',
    scenario: open({ camera: 'extent' }),
  },
  16: {
    guide: 'DevTools › Performance에서 기록 후 새로고침 → Worker 스레드 트랙에 wasm 함수가 보이고 Main 트랙에는 없다.',
    scenario: open(),
  },
  17: {
    guide: 'Autzen(포인트 포맷 7)이 컬러로 표시되고 stats의 타일 실패가 0이면 통과.',
    scenario: open(),
  },
  18: {
    guide: 'SoFi(포인트 포맷 6, 색상 없음)가 Cesium 기본 회색으로 표시되고 타일 실패가 0.',
    scenario: open({ dataset: SOFI }),
  },
  19: {
    guide: '점군이 위성영상의 Autzen 경기장(미국 오리건주 유진) 위에 정확히 겹친다.',
    scenario: open(),
  },
  20: {
    guide: '스타일 없음 상태에서 점들이 파일의 원본 RGB로 다양하게 칠해져 있다.',
    scenario: open(),
  },
  21: {
    guide: '선택 상자에서 다섯 필터를 차례로 고른다: 건물만(${Classification} === 6), Intensity > 6144, GpsTime > 247557, ReturnNumber > 1, NumberOfReturns > 1. 고를 때마다 조건에 맞는 점만 남는다.',
    scenario: open(),
  },
  22: {
    guide: 'Network에서 copc.laz 요청을 모두 선택 → 요청마다 Range 헤더, 응답은 모두 206.',
    scenario: open(),
  },
  23: {
    guide: 'S3 응답 헤더에 Access-Control-Expose-Headers가 없다. 그래도 점군이 표시된다 (위치를 확인하지 않는 완화 검증).',
    scenario: open(),
  },
  24: {
    guide: 'stats 패널 "fetch 옵션 호출" 횟수가 "현재 요청" 횟수와 같다.',
    scenario: open({ countFetch: true }),
  },
  25: {
    guide: 'stats 현재 전송량이 8.1 MB(파일의 10%) 미만. 가만히 두면 요청 수가 고정되고, "확대"를 누르면 늘어난다.',
    scenario: open(),
  },
  26: {
    guide: 'stats 패널 "병합 절약"이 0보다 크다.',
    scenario: open(),
  },
  27: {
    guide: '터미널 서버 로그에 503 (first attempt)가 찍히고, stats 재시도가 0보다 크며, 점군은 정상 표시.',
    scenario: open({ url: local(PATHS.flaky) }),
  },
  28: {
    guide: 'Network에 missing.copc.laz 요청이 1회뿐이고, 오류 패널에 RangeRequestFailedError와 HTTP 404, URL·권한 확인 안내.',
    scenario: fail('missing'),
  },
  29: {
    guide: '"확대"(또는 마우스 휠)로 가까이 갈수록 점이 촘촘해지고 stats 전송량이 늘어난다.',
    scenario: open(),
  },
  30: {
    guide: '"maximumScreenSpaceError 16 → 4"를 누르면 같은 시점에서 타일이 더 로드되어 전송량이 늘어난다.',
    scenario: open(),
    actions: ['msse4'],
  },
  31: {
    guide: '"하위 페이지 위치로 이동"을 누르면 stats의 hierarchy 페이지가 0에서 늘어난다.',
    scenario: open({ dataset: SOFI }),
    actions: ['sofiSubPage'],
  },
  32: {
    guide: '"이 항목의 스타일 적용" → 지면 갈색·식생 초록·건물 붉은색·물 파랑. 선택 상자에서 "스타일 없음"으로 되돌린다.',
    scenario: open(),
    style: 'byClass',
  },
  33: {
    guide: '"이 항목의 스타일 적용" → 지면(Classification 2)만 남는다.',
    scenario: open(),
    style: 'ground',
  },
  34: {
    guide: '"이 항목의 스타일 적용" → 식생(Classification 3~5)이 사라진다.',
    scenario: open(),
    style: 'noVegetation',
  },
  35: {
    guide: '선택 상자로 스타일을 여러 번 바꿔도 stats 요청 수가 그대로다 (셰이더에서 평가).',
    scenario: open(),
  },
  36: {
    guide: '점군을 클릭 → 클릭 위치 패널에 위도·경도·높이와 "대상 점군".',
    scenario: open(),
  },
  37: {
    guide: 'stats 패널의 요청·전송량·재시도·병합 절약·낭비, registryEntries·hierarchy 페이지 값.',
    scenario: open(),
  },
  38: {
    guide: 'stats 패널 아래 예산 표: rangeBody·decode·hostRequests의 승인·보류·거부·최대.',
    scenario: open(),
  },
  39: {
    guide: '"destroy() 호출"을 두 번 누른다 → 점군이 사라지고 두 번째에도 오류 패널이 비어 있다.',
    scenario: open(),
  },
  40: {
    guide: '"destroy() 호출" 후 Threads의 blob: Worker가 사라지고, "확대"를 눌러도 Network에 copc.laz 요청이 없다.',
    scenario: open(),
  },
  41: {
    guide: '오류 패널: InvalidSourceUrlError, 메시지에 new URL(…, location.href)로 바꾸는 코드.',
    scenario: fail('relativeUrl'),
  },
  42: {
    guide: '오류 패널: NotCopcError — 375번지 레코드가 LASF_Projection/2112라는 설명과 pdal translate 명령.',
    scenario: fail('notCopc'),
  },
  43: {
    guide: "오류 패널: CrsNotRegisteredError, 메시지에 EPSG:2992, registerCrs(2992, '<proj4 definition>'), https://epsg.io/2992.",
    scenario: fail('unregisteredCrs'),
  },
  44: {
    guide: '43번과 같은 오류가 난 뒤, 입력창의 정의로 "registerCrs 실행 후 다시 열기" → 오류가 사라지고 점군이 표시된다.',
    scenario: crsFix,
  },
  45: {
    guide: '오류 패널: CrsDefinitionUnusableError (+nadgrids 격자 이동은 Worker에 전달할 수 없음).',
    scenario: fail('gridShift'),
  },
  46: {
    guide: '오류 패널: CrsGeoidHeightNotFiniteError.',
    scenario: fail('nanGeoid'),
  },
  47: {
    guide: '오류 패널: RangeUnsupportedError (HTTP 200). Network의 no-range 요청 전송량이 81 MB보다 훨씬 작고, 터미널 로그에 (client closed).',
    scenario: fail('noRange'),
  },
  48: {
    guide: '오류 패널: RangeNetworkError. Console에 CORS 차단 메시지, 터미널 로그에 반대쪽 주소(localhost/127.0.0.1)로 온 요청.',
    scenario: fail('noCors'),
  },
  49: {
    guide: '오류 패널의 표: 28번과 41~48번(44번 제외) 오류 8가지가 모두 instanceof CopcTilesetError = true이고 code가 서로 다르다.',
    scenario: errorTable,
  },
};

export const ITEMS: readonly Item[] = spec.items.map((entry) => {
  const definition = DEFINITIONS[entry.no];
  if (definition === undefined) throw new Error(`item ${entry.no} has no definition`);
  return { ...entry, ...definition };
});
