import spec from '../docs/feature-spec.json';
import { local, PATHS, SOFI } from './datasets.ts';
import { abortOpen, fail, guideOnly, type ItemActionId, open, type Scenario } from './scenarios.ts';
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

const PENDING: Definition = { guide: '아직 준비되지 않은 항목입니다.', scenario: guideOnly };

export const ITEMS: readonly Item[] = spec.items.map((entry) => ({ ...entry, ...(DEFINITIONS[entry.no] ?? PENDING) }));
