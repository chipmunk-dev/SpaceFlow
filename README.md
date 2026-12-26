# SpaceFlow

**같은 창가 좌석을 두 사람이 동시에 예약하면 어떻게 될까요?**

SpaceFlow는 가상의 성수 라운지에서 좌석 22개와 회의실 2개를 탐색하고 예약하는 풀스택 프로젝트입니다. 한 사람이 창가 B03을 확정하면 다른 사람에게는 같은 시간에 2.25m 떨어진 B04를 제안합니다. 운영자는 기존 예약을 보호하면서 공간 배치와 영업시간을 조정할 수 있습니다.

[**프로젝트 소개**](https://spaceflow.cold-swallow.workers.dev/portfolio/) · [**포트폴리오 PDF**](https://spaceflow.cold-swallow.workers.dev/portfolio/SpaceFlow.pdf) · [**체험판 열기**](https://spaceflow.cold-swallow.workers.dev/) · [**1분 시연 영상**](https://spaceflow.cold-swallow.workers.dev/?video=1)

[설계와 ERD](docs/architecture.md) · [기술 선택과 한계](docs/decisions.md) · [OpenAPI](contracts/openapi.json) · [검증 기록](docs/verification.md)

![3D 배치도에서 창가 B03을 선택하고 이용 시간과 전원 설비를 확인하는 화면](docs/images/map.png)

## 먼저 볼 장면

[프로젝트 소개](https://spaceflow.cold-swallow.workers.dev/portfolio/)에서 다섯 가지 화면을 확대하고 B03의 시작 시간을 바꿔 예약 충돌을 확인할 수 있습니다. [두 쪽짜리 PDF](web/portfolio/SpaceFlow.pdf)에는 실험 결과와 해당 PHP 코드로 연결되는 링크를 담았습니다.

| 보고 싶은 내용 | 확인 방법 |
| --- | --- |
| 같은 시간대 대안 찾기 | 체험판에서 김민지 → B03 → 예약하기 → **다른 회원이 먼저 예약한 상황 보기** → B04 |
| 예약을 하나만 확정하는 과정 | 시연 영상의 **0:20 동시 예약**에서 두 브라우저의 HTTP 201·409와 MySQL 기록을 확인 |
| 관리자 편집 | 체험판에서 박서연 → 공간 설정 → 좌석 이동 또는 회의실 정원 변경 → 영업시간 → 변경 검토 |

공개 체험판은 React 화면과 탭별 가상 데이터를 사용합니다. 새로고침하면 변경이 초기화됩니다. **실제 세션, 트랜잭션과 동시 요청 처리는 로컬 PHP 서버에서 실행**하며, 시연 영상은 이 환경에서 촬영했습니다.

## 구현과 검증

예약 시각을 30분 단위로 나누고, MySQL이 같은 공간과 같은 회원의 점유 중복을 각각 검사하게 했습니다. 10시부터 11시까지의 B03 예약은 예약 1행과 점유 2행을 한 트랜잭션에 저장합니다.

| 문제 | 해결한 방법 | 직접 확인할 코드 |
| --- | --- | --- |
| 빈자리 조회 직후 다른 회원이 확정 | 대상 공간을 잠그고 확정 시점에 재검사합니다. DB 고유 제약이 중복을 한 번 더 막습니다. | [예약 서비스](api/app/Services/ReservationService.php) · [스키마](api/database/migrations/2026_12_26_135156_create_reservations_schema.php) |
| 예약 성공 후 응답 유실 | 동일 사용자의 요청 키와 입력을 비교해 24시간 동안 기존 성공 응답을 재사용합니다. | [쓰기 트랜잭션](api/app/Services/WriteTransaction.php) · [재시도](web/src/http.ts) |
| 설정 검토와 저장 사이에 새 예약 발생 | 층 버전과 영향받는 일정을 저장 직전에 다시 검사합니다. 충돌하면 전체 변경을 되돌립니다. | [설정 검증](api/app/Services/FloorSettings.php) · [편집 화면](web/src/SettingsWorkshop.tsx) |
| 지도와 목록의 선택 불일치 | 한 공간 ID와 조건을 두 화면에서 공유합니다. WebGL 초기화가 실패하면 키보드로 목록을 사용할 수 있습니다. | [지도](web/src/RoomMap.tsx) · [투영](web/src/projection.ts) · [공간 선택](web/src/SpaceBoard.tsx) |

**20개 독립 MySQL 연결 × 20회**의 로컬 경합 실험에서 총 400건 중 20건만 예약되고 380건은 충돌로 처리됐습니다. 매회 확정 1건과 점유 2건을 검사했습니다. 이 수치는 같은 자리의 중복 방지 결과입니다. [실험 코드](api/tests/Feature/BookingConcurrencyTest.php) · [설계 선택과 한계](docs/decisions.md)

## 실행

Docker Desktop 또는 Docker Engine과 Compose가 필요합니다. 프로젝트 루트에서 실행합니다.

```powershell
.\spaceflow.cmd start
.\spaceflow.cmd test
.\spaceflow.cmd demo
```

Linux와 WSL에서는 각각 `sh spaceflow start`, `sh spaceflow test`, `sh spaceflow demo`를 사용합니다. 첫 시작 시 로컬 키와 DB 비밀번호를 생성하고 의존성과 예시 일정을 준비합니다. 실제 개인정보를 입력하지 마세요.

| 구성 | 기술 | 접속 주소 |
| --- | --- | --- |
| 로컬 앱 | PHP 8.4 · Laravel 13 · Sanctum · MySQL 8.4 · Nginx | [127.0.0.1:8088](http://127.0.0.1:8088/) |
| 웹 화면 | React 19 · TypeScript · Three.js · React Three Fiber · TanStack Query · Zustand | 로컬 앱과 정적 체험판에서 공유 |
| 정적 미리보기 | Vite · Nginx | [체험판](http://127.0.0.1:8089/) · [소개 페이지](http://127.0.0.1:8089/portfolio/) |

[실행과 계정 안내](docs/guide.md) · [브라우저 테스트](web/tests) · [배포와 영상 제작](docs/release.md) · [PDF 제작과 검증](tools/portfolio/README.md) · [초기 기획안](PLAN.md)

## 공개 범위와 AI 활용

공개판은 Cloudflare Workers Static Assets의 기본 도메인에 정적 파일만 올립니다. 서버, 외부 데이터베이스, 외부 AI 호출을 추가하지 않아 공개 시점의 **월 추가 운영비는 0원**입니다. [요금 기준](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

OpenAI Codex를 기획·구현·테스트·기술 문서·포트폴리오 제작과 영상 편집에, OpenAI 이미지 생성을 라운지 일러스트에, Sound를 배경음에 사용했습니다. 예약 판정은 트랜잭션과 DB 제약, 대안 정렬은 구역·설비·거리 규칙에 따릅니다. [AI 활용 범위와 검증](docs/AI-USAGE.md)
