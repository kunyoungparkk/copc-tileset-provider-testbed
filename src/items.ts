import spec from '../docs/feature-spec.json';
import { guideOnly, type ItemActionId, open, type Scenario } from './scenarios.ts';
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
