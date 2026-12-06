# copc-tileset-provider 기능테스트 베드

[copc-tileset-provider](https://github.com/kunyoungparkk/COPCTilesetProvider)의 2026 오픈소스
개발자대회 기능명세서에 적은 시험항목 49개를, 항목마다 클릭 한 번으로 재현하는 저장소입니다.
화면의 시험항목 문구는 제출한 명세서 그대로입니다([`docs/feature-spec.json`](docs/feature-spec.json)).

이 저장소는 2026-10-26 기능테스트 당시의 버전(copc-tileset-provider 0.11.1, Cesium 1.146.0)에
고정되어 있습니다. 이후 라이브러리는 2.0.0에서 `registerCrs`를 없애고 파일의 좌표계를 스스로
읽게 되어, 명세서의 좌표계 항목이 최신 버전과 맞지 않습니다. 최신 버전은 라이브러리
[README](https://github.com/kunyoungparkk/COPCTilesetProvider#readme)를 보세요.

## 준비물

- Google Chrome (WebGL2, 하드웨어 가속). Firefox·Safari는 확인하지 않았습니다.
- Node.js 24 이상, Git
- 인터넷 연결 — 점군은 공개 S3에서, 지형·영상은 Cesium ion에서 받습니다.

## 실행

```sh
git clone https://github.com/kunyoungparkk/copc-tileset-provider-testbed.git
cd copc-tileset-provider-testbed
npm install
npm start
```

Chrome이 `http://127.0.0.1:5173/`으로 열립니다. 왼쪽 목록에서 항목을 고르면 페이지를 새로 불러와
그 항목의 시나리오를 실행하고, 오른쪽 "확인 방법"에 어디를 보면 되는지가 나옵니다. ←/→ 키로
이전·다음 항목으로 갑니다.

### Cesium ion 토큰 (선택)

`.env.example`을 `.env`로 복사하고 `VITE_CESIUM_ION_TOKEN`에 토큰을 넣으면 그 토큰을 씁니다. 없으면
Cesium에 내장된 기본 토큰으로 지형과 영상이 뜨고, 화면 아래에 경고 배너가 보입니다.

## 자동 검증

```sh
npm run verify             # 자동 판정 47개 (1번은 npm ls)
npm run verify -- --runs 3 # 3회 연속
npm run verify -- --items 11,26
```

설치된 Chrome을 헤드리스로 띄워 각 항목 페이지를 열고, 명세서의 판정 기준을 코드로 확인합니다.
2·16번은 사람이 판정하는 항목이라 실행 끝에 목록으로 안내하고, 19번은 위치를 자동으로 확인한
뒤 겹침을 눈으로 한 번 더 봅니다.

`npm test`는 테스트 서버만 따로 시험합니다(일부는 S3에 접속).

테스트베드 26번 실측(1600×900 창, 지구본 920×900, 2026-10-05): 요청 11회, 6.33 MB, 병합 절약 9회.

## 로컬 테스트 서버

`npm start`가 띄우는 개발 서버가 `/test/` 아래 경로로 일부러 잘못 동작하는 서버 역할을 합니다.

| 경로 | 동작 | 항목 |
|---|---|---|
| `/test/range/autzen.copc.laz` | S3의 Autzen을 Range 그대로 중계 (206) | 48 |
| `/test/no-range/autzen.copc.laz` | Range를 무시하고 200으로 전체 파일 — 클라이언트가 끊으면 중단 | 47 |
| `/test/flaky/<세션>/autzen.copc.laz` | 각 Range의 첫 요청에 503 | 27 |
| `/test/range/not-copc.las` | COPC가 아닌 LAS 1.4 (코드로 생성) | 42 |
| `/test/range/<그 외>` | 404 | 28 |

요청마다 터미널에 `[test] 경로 범위 → 상태` 한 줄이 찍힙니다. 48번(CORS 미허용)은 페이지와 같은
서버를 다른 이름(`localhost` ↔ `127.0.0.1`)으로 요청해 만듭니다.

## 구조

설계는 [`docs/design.md`](docs/design.md)에 있습니다.

## 라이선스

MIT. [LICENSE](LICENSE)
