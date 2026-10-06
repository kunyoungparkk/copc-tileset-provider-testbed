# copc-tileset-provider 테스트베드 설계

> **2026-10-06 번호 변경.** 제출 전에 시험항목을 55개에서 49개로 합쳤습니다(옛 6+7, 22~26, 33+53).
> 아래 표와 본문의 번호는 합치기 전 번호입니다. 현재 번호와 문구는 [`feature-spec.json`](feature-spec.json)이
> 기준입니다. 옛 번호 → 새 번호: 1~6 그대로, 7→6, 8~22→7~21(1씩), 23~26→21, 27~33→22~28(5씩),
> 34~52→29~47(5씩), 53→28, 54→48, 55→49.

2026-10-05 작성. 2026 오픈소스 개발자대회 기능테스트(2026-10-12 ~ 10-28, Zoom, 참가팀 직접 시연)를
위한 시연 저장소의 설계다. 같은 날 제출한 기능명세서(접수번호 676, 팀 점군영)가 이 저장소를
테스트 환경으로 명시했고, 시험항목 55개가 모두 여기서 재현되어야 한다. 명세서의 시험항목 문구는
[`feature-spec.json`](feature-spec.json)에 제출본 그대로 보관한다.

## 목적과 성공 기준

기능테스트 배점은 시험항목 수행 성공률 40%, 항목 수 20%, 명세서 준비 40%이고, 심사위원이
자유롭게 조작하는 Random Test에 가점(최대 +5%)이 있다. 가이드는 검증기관이 동영상을 요청하거나
직접 시연할 수 있다고 적는다. 따라서 이 저장소가 지켜야 할 것은 다음 네 가지다.

1. 시험항목 55개가 시연 중 **매번 같은 결과로** 통과한다.
2. 심사위원이 직접 `git clone → npm install → npm start`를 해도 같은 결과가 나온다.
3. 자유 조작(Random Test)에도 깨지지 않는다.
4. 2026-10-12 이전에 완성한다.

**범위 밖:** 라이브러리 저장소 변경, GitHub Pages 배포, CI, Firefox·Safari 지원, 명세서에 없는
기능의 시연.

## 1. 저장소 구조와 실행 흐름

```
copc-tileset-provider-testbed/
├─ package.json        "start": "vite", "verify": Playwright 검증, engines node >=24
│                      dependencies: copc-tileset-provider 0.11.1, cesium 1.146.0 (정확한 버전)
│                      devDependencies: vite ^8, playwright-core, @types/node
├─ package-lock.json   커밋한다
├─ vite.config.ts      server.cors: false, server.open: true, 테스트 서버 플러그인
├─ test-server/       Vite 플러그인(plugin.ts)과 부품·테스트: /test/... 경로 (2절)
├─ index.html
├─ src/
│  ├─ main.ts          ?item=NN을 읽어 해당 시나리오 실행
│  ├─ items.ts         시험항목 55개: feature-spec.json 문구 + 시연 안내 + 시나리오
│  ├─ scenarios.ts     시나리오 함수
│  ├─ datasets.ts      Autzen·SoFi URL, proj4 정의, geoidHeight
│  ├─ panels.ts        항목 목록, stats·오류·클릭 위치 패널, 스타일·destroy 조작
│  └─ custom-worker.ts import 'copc-tileset-provider/worker'
├─ verify/             Playwright 검증 (5절)
├─ .env.example        VITE_CESIUM_ION_TOKEN=
├─ README.md           한국어, 심사위원 대상
└─ LICENSE             MIT
```

- `npm start`는 `vite` 하나다. 시나리오 페이지와 테스트 서버가 같은 프로세스·같은 포트에서 뜬다.
  별도 Node 서버를 두는 안(A)과 빌드 후 정적 서빙하는 안(C)을 검토했고, 아래 2절의 CORS·Range
  문제가 Vite 플러그인만으로 풀리므로 가장 단순한 이 안(B)을 택했다.
- lockfile을 커밋한다. `cesium`이 `@cesium/engine`·`@cesium/widgets`를 캐럿으로 선언해, 시간이
  지나면 같은 `cesium@1.146.0`에 다른 엔진이 물릴 수 있기 때문이다(라이브러리 CHANGELOG 0.10.1,
  0.11.1 기록).
- TypeScript는 Vite가 그대로 실행한다. `typescript` 패키지는 설치하지 않고 `tsconfig.json`만 둔다
  — VS Code 내장 TS로 시험항목 2(옵션 자동완성)가 동작한다. Node에서 도는 test-server/·verify/의
  편집기 타입을 위해 @types/node만 dev로 둔다 — 심사위원이 VS Code로 저장소를 열었을 때(시험항목 2)
  빨간 줄이 없어야 한다.
- Cesium의 Workers·Assets는 `CESIUM_BASE_URL = '/node_modules/cesium/Build/Cesium/'`로 개발 서버가
  직접 제공한다. 복사 플러그인을 쓰지 않는다.
- 언어: 화면 문구와 README는 한국어, 코드와 주석은 영어.

**실행 흐름.** 브라우저가 `http://localhost:5173/`을 연다. 왼쪽 목록에서 항목을 누르면
`?item=NN`으로 **페이지를 새로 불러온 뒤** 시나리오를 실행한다. 좌표계 레지스트리는 페이지 수명
동안 전역이고 Worker 수·요청 통계도 누적되므로, 항목마다 새 페이지에서 시작해야 결과가 앞 항목에
오염되지 않는다(시험항목 3·4·48이 특히 민감하다). 시나리오가 끝난 뒤에는 지구본·스타일·`destroy()`를
자유롭게 조작할 수 있다.

## 2. 테스트 서버 (`test-server/`)

Vite 플러그인의 `configureServer` 미들웨어로 `/test/` 경로를 정적 파일 처리보다 먼저 받는다.

| 경로 | 동작 | 시험항목 |
|---|---|---|
| `/test/range/autzen.copc.laz` | S3 Autzen을 요청의 Range 그대로 중계, 206 + Content-Range | 기본, 54의 대상 |
| `/test/no-range/autzen.copc.laz` | Range를 무시하고 S3 전체를 200으로 중계. 클라이언트가 끊으면 상류 요청도 중단 | 52 |
| `/test/flaky/<세션>/autzen.copc.laz` | 그 세션에서 처음 보는 Range 값에는 503, 다시 오면 중계 | 32 |
| `/test/range/not-copc.las` | 서버가 시작할 때 만든 일반 LAS 1.4를 Range로 응답 | 47 |
| `/test/range/<그 외>` | 404 | 33, 53 |
| `/test/_log` | 최근 요청 기록(JSON). 검증 전용 | 52, 54 |

- **S3 중계.** 81MB를 저장소·설치물에 넣지 않고, 로컬 시나리오와 S3 시나리오가 같은 파일을 쓴다.
  로컬 시나리오도 인터넷이 필요한데, 이는 명세서가 이미 필수 조건으로 적었다.
- **flaky 세션.** 페이지가 로드마다 `crypto.randomUUID()`로 세션을 만들어 경로에 넣는다. 세션이
  없으면 두 번째 실행부터 모든 Range가 "이미 본 값"이 되어 503이 나지 않고 `retries`가 0이 된다.
- **CORS 미허용(54).** 페이지가 `localhost`로 열렸으면 `127.0.0.1`로, 반대면 `localhost`로 같은
  포트(`location.port`)의 `/test/range/`를 요청한다. `server.cors: false`라 응답에
  `Access-Control-Allow-Origin`이 없고 브라우저가 차단한다. 같은 출처 요청에는 CORS 헤더가 필요
  없으므로 다른 경로에 영향이 없다. **함정:** 서버가 반대 주소에서 듣지 않으면 연결 거부로도 같은
  `RangeNetworkError`가 난다. Vite 기본값 `localhost`는 macOS에서 `[::1]`만 들어 실제로 그렇게
  된다(2026-10-05 실측). 그래서 `server.host`를 `127.0.0.1`로 고정한다. Chrome은 `localhost`
  요청을 `127.0.0.1`로도 연결하므로, 요청이 서버에 도착한 뒤 CORS로 차단된다(같은 실측). 검증은
  `/test/_log`로 요청이 서버에 **도착했는지**를 확인한다.
- **같은 출처의 이점.** 로컬 경로는 같은 출처라 Content-Range를 항상 읽으므로 라이브러리의 정확
  대조 경로를, S3는 Content-Range를 노출하지 않으므로 완화 검증 경로(OVERVIEW 결정 4)를 각각 탄다.
- **not-copc.las.** 바이너리를 커밋하지 않고 코드로 만든다. 589바이트 이상이어야 하고(짧으면 첫
  요청의 길이 검증에서 다른 오류가 먼저 난다), 헤더 길이가 375여야 한다(아니면
  `UnsupportedHeaderLayoutError`). 375번지에는 WKT VLR(`LASF_Projection/2112`)을 둔다. 근거:
  라이브러리 `src/copc/header.ts`의 검사 순서.
- **서버 로그.** 요청마다 터미널에 한 줄: `[test] flaky  bytes=0-588  → 503 (first attempt)`.

## 3. 시나리오 페이지

**항목 정의.** `items.ts`의 항목 하나는 `{ no, 대·중·소분류, 문구, 시연 안내, 시나리오 }`이다.
문구는 `feature-spec.json`을 그대로 쓴다. 시연 안내는 "무엇을 하고 어디를 보는지"다.

**화면.** 왼쪽에 7개 분류·1~55 번호의 항목 목록과 이전/다음(←/→ 키). 가운데 지구본과 스타일
선택·`destroy()` 버튼. 오른쪽에 시연 안내, stats(매 프레임; "열기 직후" 스냅샷과 현재 값), 오류
(`name`·`code`·`instanceof CopcTilesetError`·메시지 원문), 클릭 위치(위도·경도·높이). 카메라는
데이터셋마다 고정된 비스듬한 시점이다.

**시나리오 유형.**
1. 열기형: `registerCrs` → `fromUrl(옵션)` → `primitives.add` → 고정 카메라.
2. 오류형: 잘못된 입력으로 `fromUrl`, 잡힌 오류를 오류 패널에.
3. 안내형: 페이지 실행 없이 터미널·VS Code 절차를 안내(1, 2).

**개별 처리.**

| 시험항목 | 문제 | 설계 |
|---|---|---|
| 12, 13 | `primitives.add` 직후 타일 요청이 쌓여 현재 통계로는 판정 불가 | `fromUrl` 완료 순간을 "열기 직후" 스냅샷으로 고정 |
| 35 | 다시 열면 시점·통계가 초기화 | 같은 시점에서 `provider.tileset.maximumScreenSpaceError = 4` 버튼(옵션이 그대로 이 값으로 전달됨) |
| 8 | 보정 전후 비교 필요 | "geoidHeight 없이 다시 열기" 버튼, 측면 시점 |
| 22~26 | 조건값이 데이터에 맞아야 점이 바뀜 | 항목별 적용/해제 토글. 조건값은 Autzen 실측 분포로 정하고 식을 안내에 표시 |
| 36 | 하위 페이지가 열리는 확대 수준 미상 | 실측으로 정한 "확대 위치로 이동" 버튼 |
| 49 | 오류에서 복구까지 한 흐름 | 48처럼 오류를 낸 뒤 정의가 채워진 입력창 + "registerCrs 실행 후 다시 열기"(새로고침 없음) |
| 55 | "위 오류들"을 한 화면에 | 46~54의 오류 시나리오를 차례로 실행해 `name / code / instanceof` 표 |
| 14 | 취소 시점에 따라 결과가 다름 | `fromUrl` 호출과 같은 틱에 `abort()` |

명세서 30·31의 [Comment] 실측값(요청 11회, 6.3MB, 절약 9회)은 라이브 데모 전체 화면 기준이다.
테스트베드는 패널 때문에 지구본 영역이 작아 수치가 다르지만, 판정 기준("10% 미만", "0보다 큼")은
그대로 성립한다. 테스트베드 기준 값은 구현 후 다시 재서 README에 적는다.

## 4. 토큰과 재현성

- **ion 토큰은 선택.** `.env`의 `VITE_CESIUM_ION_TOKEN`이 있으면 쓰고, 없으면 Cesium 내장 기본
  토큰으로 동작한다. 영상은 계정 전용 자산 대신 Cesium 기본 영상(Bing Aerial)을 써서 누구의
  토큰으로도 시험항목 20이 판정되게 한다. 실제 토큰은 커밋하지 않는다.
- **외부 의존.** hobu-lidar S3(거의 전 항목; 대체 없음, 사전 점검으로 확인), Cesium ion(8, 20;
  나머지는 지형·영상 없이 판정 가능), npm 레지스트리(1; lockfile).
- 시험항목 12·13의 바이트 수는 S3 파일이 바뀌면 달라진다. 사전 점검이 Autzen ETag
  (`"dbb36ebb301306feb94c5e313524492c-10"`)를 확인한다.
- Chrome만 지원(명세서와 동일). 창 크기에 따라 전송량 수치는 달라지나 판정 기준은 불변. 포트는
  고정하지 않는다 — CORS 시나리오가 `location.port`를 따른다.

## 5. 검증

**`npm run verify`.** `playwright-core` + 설치된 Chrome(`channel: 'chrome'`, 브라우저 다운로드 없음)으로
각 항목 페이지를 열고 명세서의 판정 기준을 단정한다. 페이지는 `window.__testbed`로 스냅샷·stats·
오류·fetch 호출 수·클릭 위치를 내보낸다. 판정 수단은 요청/응답 이벤트, `page.workers()`, 콘솔
메시지, stats 값, 오류 객체, 캔버스 픽셀 비교, `/test/_log`이다(항목별 수단은 부록 A).

- 수동: 2(VS Code), 8(지형과의 높이), 17(Performance 패널), 20(영상과의 겹침 — extent 중심 좌표만 자동).
- **완료 기준: `verify` 3회 연속 전부 통과.**
- **사전 점검:** 테스트 당일 같은 명령. S3 도달, Autzen ETag, ion 지형·영상 응답을 함께 확인한다.
- **리허설·녹화:** 55개를 순서대로 한 번 시연하며 시간을 재고 화면을 녹화한다(동영상 요청 대비).
- CI는 두지 않는다. 실제 S3와 GPU 렌더가 필요해 원격에서 결과가 흔들린다.

## 부록 A. 시험항목 대응표

번호는 `feature-spec.json`의 `no`. "Autzen 기본" = `registerCrs(2992)` + `geoidHeight: -23.333` + 고정 시점.

| # | 소분류 | 시나리오 | 자동 판정 |
|---|---|---|---|
| 1 | npm 레지스트리에서 설치 | 안내 | `npm ls copc-tileset-provider --json` = 0.11.1 |
| 2 | TypeScript 타입 정의 | 안내(VS Code) | 수동 |
| 3 | 내장 Worker 자동 생성 | Autzen 기본 | Worker 4개 |
| 4 | workerPoolSize | Autzen + `workerPoolSize: 2` | Worker 2개 |
| 5 | spawnWorker | Autzen + `spawnWorker(custom-worker.ts)` | Worker URL에 `custom-worker`, 타일 로드 |
| 6 | registerCrs | Autzen 기본 | 오류 없음, 타일 로드 |
| 7 | registerCrs | SoFi (`registerCrs(32611)`) | 오류 없음, 타일 로드 |
| 8 | geoidHeight | Autzen 측면 시점 + "없이 다시 열기" | 수동 |
| 9 | 수직 좌표계 경고 | Autzen, geoidHeight 없음 | 콘솔 warn에 `EPSG:6360` |
| 10 | fromUrl | Autzen 기본 | provider 생성 |
| 11 | 메타데이터 선읽기 | Autzen 기본 | 첫 요청 `Range: bytes=0-588` |
| 12 | 메타데이터 선읽기 | Autzen 기본 | 스냅샷 requests 3, bytes 10,846 |
| 13 | 메타데이터 선읽기 | SoFi | 스냅샷 requests 3, bytes ≤ 100,000 |
| 14 | 열기 취소 | 호출 직후 `abort()` | `AbortError`, 이후 요청 0 |
| 15 | primitives.add | Autzen 기본 | 점 픽셀 > 0 |
| 16 | extent 카메라 이동 | Autzen + `flyTo(extent)` | 카메라 위치가 extent 안 |
| 17 | Worker WASM | Autzen 기본 | 수동(Performance) |
| 18 | 포인트 포맷 7 | Autzen 기본 | 타일 로드, 타일 실패 0 |
| 19 | 포인트 포맷 6 | SoFi | 타일 로드, 타일 실패 0 |
| 20 | ECEF 변환 | Autzen 기본 | extent 중심 ≈ (44.06, −123.07); 겹침은 수동 |
| 21 | PNTS RGB | Autzen 기본 | 점 픽셀 색이 단색이 아님 |
| 22–26 | batch table | Autzen + 속성 필터 토글 | 적용 전후 점 픽셀 수 차이 |
| 27 | 206 검증 | Autzen 기본 | 모든 데이터 응답 206, 요청에 Range |
| 28 | cross-origin | Autzen 기본(S3) | 응답에 Expose-Headers 없음, 타일 로드 |
| 29 | 커스텀 fetch | Autzen + fetch 래퍼 | 호출 수 = `requests` |
| 30 | 필요한 노드만 | Autzen 기본 → 정지 → 확대 | bytes < 8,112,304; 정지 5초 요청 0; 확대 후 증가 |
| 31 | 인접 청크 병합 | Autzen 기본 | `requestsSaved` > 0 |
| 32 | 5xx 재시도 | flaky | `retries` > 0, 타일 로드 |
| 33 | 4xx 즉시 실패 | 404 경로 | 그 URL 요청 1회 |
| 34 | 거리 기반 세분화 | Autzen 기본 → 확대 | bytes 증가 |
| 35 | MSSE | Autzen + MSSE 4 버튼 | bytes 증가 |
| 36 | hierarchy 지연 확장 | SoFi + 확대 위치 버튼 | `hierarchyPagesExpanded` > 0 |
| 37 | color | 분류 색상 → 해제 | 색 분포 변화, 해제 후 복귀 |
| 38 | show (지면) | 필터 | 점 픽셀 수 감소 |
| 39 | show (식생 제외) | 필터 | 점 픽셀 수 감소 |
| 40 | GPU 평가 | 스타일 변경 | 변경 전후 `requests` 동일 |
| 41 | pickPosition | 클릭 | 클릭 위치 패널에 위도·경도·높이 |
| 42 | 전송·타일 통계 | Autzen 기본 | 필드 존재 |
| 43 | 자원 예산 통계 | Autzen 기본 | 필드 존재 |
| 44 | destroy | `destroy()` × 2 | 점 픽셀 0, 두 번째 호출 예외 없음 |
| 45 | destroy | `destroy()` + 카메라 이동 | Worker 0, 요청 0 |
| 46 | 상대 URL | `fromUrl('./autzen.copc.laz')` | `InvalidSourceUrlError` |
| 47 | COPC 아님 | `/test/range/not-copc.las` | `NotCopcError`, 메시지에 `pdal translate` |
| 48 | 미등록 좌표계 | Autzen, registerCrs 없음 | `CrsNotRegisteredError`, `registerCrs(2992`, `epsg.io/2992` |
| 49 | 미등록 좌표계 | 48 → 정의 입력 → 다시 열기 | 오류 후 타일 로드 |
| 50 | 사용 불가 정의 | `+nadgrids` 정의 | `CrsDefinitionUnusableError` |
| 51 | 잘못된 geoidHeight | `geoidHeight: NaN` | `CrsGeoidHeightNotFiniteError` |
| 52 | Range 미지원 | `/test/no-range/` | `RangeUnsupportedError`, 로그에 상류 중단 |
| 53 | 요청 실패 | 404 경로 | `RangeRequestFailedError`, status 404 |
| 54 | 네트워크·CORS | 반대 호스트 `/test/range/` | `RangeNetworkError`, 로그에 요청 도달 |
| 55 | typed error | 46~54 오류 순차 실행 | 전부 `instanceof` true, `code` 서로 다름 |

## 부록 B. 구현 전 확인 결과 (2026-10-05)

1. Vite 8.3.2: `configureServer`에서 직접 등록한 미들웨어가 정적 처리보다 먼저 실행된다.
   `server.cors: false`면 cross-origin 요청에 CORS 헤더가 붙지 않아 브라우저가 차단한다.
2. 기본 host `localhost`는 macOS에서 `[::1]`만 듣는다 → `127.0.0.1`로 고정(2절).
3. `CESIUM_BASE_URL = '/node_modules/cesium/Build/Cesium/'`로 Cesium Worker·Assets가 제공된다.
   사전 번들링을 포함해 첫 로드가 수 초.
4. 1.146 기본 토큰으로 World Terrain과 Bing 영상이 모두 뜬다(경고 배너 표시).
5. 코드로 만든 LAS 1.4(686 B, 375번지 `LASF_Projection/2112`)를 라이브러리가
   `NotCopcError`로 거부한다.
6. Autzen 상위 두 레벨 131,060점: Classification 5 51%·2 37%·9 4.3%·6 2.7%, Intensity 중앙값
   6,144, GpsTime 245,370~249,784(중앙값 247,557), ReturnNumber>1 19%, NumberOfReturns>1 47.5%.
7. SoFi 하위 페이지 111개는 모두 깊이 4(한 변 78.6 m). 첫 페이지 `4-3-3-1` 중심
   (-118.3415, 33.95051). SoFi도 수직 좌표계를 선언한다.
8. 사용자 Worker는 `/src/custom-worker.ts?worker_file&type=module`로 보인다. 라이브러리 기본
   Worker는 `blob:` URL이고, Cesium 지형 Worker 2개가 같은 목록에 섞인다 → 시험항목 3·4는
   `blob:`만 센다.
9. 1280×800 지구본에서 Autzen 초기 화면: 요청 10회, 5.94 MB, 병합 절약 9회.
