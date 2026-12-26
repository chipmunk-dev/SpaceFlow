# SpaceFlow 검증 기록

2026년 12월 27일 한국 시간 기준입니다. 로컬 실행 환경과 [공개 체험판](https://spaceflow.cold-swallow.workers.dev/)을 구분해 확인했습니다.

## v1.1 소스 공개와 v1.2 포트폴리오 검증

[공개 저장소](https://github.com/chipmunk-dev/SpaceFlow)를 로그인 없이 새로 복제하고, v1.1.0을 분리된 Compose 프로젝트에서 실행했습니다. 예시 데이터와 새 로컬 키로 PHP 테스트 75개, Vitest 43개, 타입 검사 및 두 가지 빌드를 통과했습니다. v1.2에서도 아래 절차로 다시 검사했습니다.

| v1.2에서 확인한 내용 | 관찰한 결과 |
| --- | --- |
| 회귀 검사 | PHPUnit 75개·681개 단언, Vitest 43개, TypeScript 검사, Prettier와 두 가지 빌드가 통과했습니다. |
| 브라우저 검사 | Edge에서 [로컬 PHP 경로](../web/tests/spaceflow.spec.cjs) 12개와 [정적 경로](../web/tests/demo.spec.cjs) 8개가 통과했습니다. 정적 8개는 실제 공개 주소에서도 다시 통과했습니다. |
| [소개 페이지](https://spaceflow.cold-swallow.workers.dev/portfolio/) | 5가지 캡처 전환과 확대, 방향키·Esc, 초점 복귀, 작은 화면에서의 이미지 이동을 확인했습니다. 시간 선택 결과는 09:30과 10:30에 30분 충돌, 10:00에 60분 충돌, 11:00에 연속 예약 가능으로 표시됩니다. 예시는 서버 요청을 만들지 않습니다. |
| 접근성과 브라우저 | axe-core의 WCAG A·AA 검사에서 모바일 확대 영역의 키보드 초점을 수정했습니다. 데스크톱과 모바일의 기본·확대 화면 및 예약 가능 상태에서 자동 검출된 위반은 0건입니다. Linux의 WebKit 27.2와 Firefox 162.0.1에서도 소개 → 확대와 시간 선택 → 영상 재생 → 대체 좌석 예약을 확인했습니다. 실제 휴대폰과 보조기기 시험은 별도로 필요합니다. |
| [이력서 첨부용 PDF](../web/portfolio/SpaceFlow.pdf) | 364,856바이트, A4 두 쪽입니다. 내장 한글 글꼴, 텍스트 추출, 링크 영역 19개와 서로 다른 URL 11개, 렌더링한 QR 코드의 주소를 확인했습니다. 모두 비로그인 상태에서 HTTP 200으로 열렸고, 브라우저로 받은 PDF가 제출용 원본과 일치했습니다. [재현 절차](../tools/portfolio/README.md) |
| 배포 결과 | 정적 빌드 122개 파일 약 10.24MiB입니다. `_headers`를 제외한 121개 파일을 HTTPS로 받아 SHA-256과 응답 헤더를 검사했습니다. `output/SpaceFlow-v1.2-demo.zip`의 122개 항목도 빌드와 일치했습니다. |

## v1.0 기준 기록

| 검증 | 결과 |
| --- | --- |
| PHP 8.4.29 · Laravel 13.49.0 · MySQL 8.4.13 | PHPUnit 12.5.51에서 75개 테스트와 681개 단언 통과 |
| React 19.3.1 · TypeScript 6.0.3 · Three.js 0.188.0 | 타입 검사 통과, Vitest 5.1.2에서 43개 테스트 통과 |
| Microsoft Edge 159 · Playwright 1.66.1 | 브라우저 시나리오 17개 통과. 로컬 API 12개, 정적 체험판 5개 |
| 빌드와 계약 | 실제 API용·정적 체험용 빌드 통과. OpenAPI 3.1 문서 형식과 Laravel 라우트 18개 대조 통과. 실제 QA 응답 13건과 검토·저장 요청 본문 4건의 스키마 일치 |
| 코드 정리와 의존성 | Pint 전체 대상과 Prettier 검사 통과. Composer 잠금 파일 검사 통과. 검사 시점의 Composer·npm 감사에서 알려진 취약점 보고 0건 |

## v1.0 공개 검증

- [정적 빌드 확인](../web/scripts/check-demo.mjs)과 [배포본 대조](../web/scripts/verify-public.mjs)를 실행했습니다. HTTPS로 공개된 110개 파일의 SHA-256이 빌드 폴더와 일치했습니다. 나머지 1개는 응답 규칙을 담은 `_headers`입니다.
- [공개 경로 테스트](../web/tests/demo.spec.cjs) 5개를 공개 주소에서도 다시 실행했습니다. 회원·운영자 동작, 새로고침 초기화, WebGL 대체 목록, 구간 재생, 다운로드, 뒤로가기, Esc 초점 복귀, 503 이후 재시도와 대본을 확인했습니다. `/me`, `/explore`, `/admin`을 직접 열면 가상 계정 선택으로 돌아오며 `/?video=1`은 영상 창을 엽니다.
- Windows Edge 159와 Linux 컨테이너의 WebKit 27.2, Firefox 162.0.1에서 390×844 크기로 35초부터 재생하고 B03 충돌 후 B04 예약을 완료했습니다. 실제 iOS·Android 단말은 시험 범위에 포함하지 않았습니다.
- MP4 두 버전은 H.264와 AAC를 사용하며 각각 60초, 30fps, 1,800프레임입니다. 원본을 공개본 크기로 줄여 비교한 전체 프레임 평균 SSIM은 0.9975입니다. 웹 플레이어는 5개 구간과 17개 대본 문단을 제공합니다.
- 첫 화면과 영상 창, 펼친 대본, 작은 화면과 실패 화면에서 axe-core를 실행했습니다. 화면 문구와 접근성 이름이 달랐던 영상 버튼을 수정한 뒤 자동 검출된 위반은 0건입니다. [영상 제작 및 배포 기록](release.md)

## v0.4와 v0.5의 추가 검증

| 상황 | 확인한 결과 | 근거 |
| --- | --- | --- |
| 좌석 배치 | 드래그, 5cm·1cm 키보드 이동, 90° 단위 회전, 좌표 입력, 원래 상태 복원과 3D 전환을 확인했습니다. 벽·의자 여유 공간·고정물·다른 자원과의 겹침 및 코드 중복을 검사했습니다. | [화면 규칙](../web/src/management.test.ts) · [PHP 검사](../api/tests/Feature/FloorSettingsTest.php) |
| 운영자 권한 | 일반 회원의 설정 조회·검토·저장·통계 요청은 거절했습니다. 점검 설정 화면의 첫 충돌 구간은 운영자에게만 표시합니다. | [권한과 설정](../api/tests/Feature/FloorSettingsTest.php) · [점검](../api/tests/Feature/OperationsTest.php) |
| 정원과 기존 예약 | M01에 4인 예약이 있으면 3인으로 줄이는 변경을 막고 충돌 날짜와 시간을 표시했습니다. 5인으로 확대한 뒤 회원 화면에서 5인 예약이 가능했습니다. 상세·내역 그림은 1~6인과 화면 공유 설정을 각각 검사했습니다. | [회의실 카드](../web/src/SpaceArt.test.ts) · [정적 체험판](../web/tests/demo.spec.cjs) |
| 일정과 이력 | 내일 08:30 개점으로 바꾼 뒤 회원 화면의 첫 시간, 변경 전후 값 및 이력을 확인했습니다. 휴무, 날짜별 재정의, 과거 시간의 운영량과 분모가 0인 경우도 검증했습니다. | [예약률](../api/tests/Feature/OccupancyReportTest.php) · [메모리 구현](../web/src/demo/configuration.test.ts) |
| 검토와 확정 사이 | 운영자의 검토 뒤 회원이 B03을 예약하면 설정 저장이 거절되고 회원 예약이 남았습니다. 반대로 회원 확정창이 열린 뒤 운영 설정이 변경되면 `FLOOR_CHANGED`를 반환했습니다. | [브라우저](../web/tests/spaceflow.spec.cjs) |
| 동시 저장과 재전송 | 서로 다른 MySQL 연결에서 같은 좌석 운영 중지와 예약을 경합시켰습니다. 설정 두 건도 같은 버전을 동시에 저장할 수 없었습니다. 저장 응답을 끊어도 같은 요청 키로 재전송하면 설정 버전이 한 번만 늘었습니다. | [PHP 경합](../api/tests/Feature/BookingConcurrencyTest.php) · [브라우저](../web/tests/spaceflow.spec.cjs) |
| 월 운영비 | 정적 빌드에서 외부 요청, 백엔드 API 및 실시간 연결을 차단한 채 회원·운영자 흐름을 완료했습니다. 역할 전환 시 같은 탭의 변경이 유지되고 새로고침하면 초기화됐습니다. | [브라우저](../web/tests/demo.spec.cjs) · [정적 파일 검사](../web/scripts/check-demo.mjs) |

초기 PHP 설정의 좌석 24개와 고정물 10개, 기본 영업시간 7개를 정적 체험판의 데이터와 직접 대조했습니다. 운영자 테스트는 별도 QA 데이터베이스와 탭 메모리에서 실행했습니다.

## 기획안의 인수 조건

| ID | 실제로 확인한 내용 | 검증 코드 |
| --- | --- | --- |
| T01 | 회원 20명이 B03 10:00~11:00을 20회 경합했습니다. 매회 201 한 건, 409 열아홉 건, 예약 한 행과 점유 두 행만 저장됐습니다. | [BookingConcurrencyTest](../api/tests/Feature/BookingConcurrencyTest.php) |
| T02 | 한 회원이 같은 시간에 B03과 B04를 신청하면 하나만 확정되고 나머지는 `MEMBER_BUSY`입니다. | [BookingConcurrencyTest](../api/tests/Feature/BookingConcurrencyTest.php) |
| T03 | 기존 10:00~11:00에 10:30 시작은 거절하고 11:00 시작은 허용했습니다. | [ReservationTest](../api/tests/Feature/ReservationTest.php) |
| T04 | 이미 찬 B04로 변경을 시도해도 원래 B03과 시간·버전·점유가 유지됐습니다. | [UpdateBookingTest](../api/tests/Feature/UpdateBookingTest.php) |
| T05 | 같은 키·같은 내용은 기존 응답을 돌려주고 내용만 바꾸면 409가 됩니다. 저장 직후 응답을 끊은 브라우저도 같은 키로 재시도했습니다. | [ReservationTest](../api/tests/Feature/ReservationTest.php) · [Playwright](../web/tests/spaceflow.spec.cjs) |
| T06 | 회원 예약과 운영자 점검이 동시에 시작되면 하나만 성공했습니다. 진행 중인 점검을 해제해도 현재 칸은 유지됐습니다. | [경합](../api/tests/Feature/BookingConcurrencyTest.php) · [운영](../api/tests/Feature/OperationsTest.php) |
| T07 | 시작 1초 전 취소와 22:00 종료는 허용하고 시작 정각 취소와 22:30 종료는 거절했습니다. 다른 회원이 취소된 자리에 다시 예약했습니다. | [변경·취소](../api/tests/Feature/UpdateBookingTest.php) · [시간 검증](../api/tests/Feature/ReservationTest.php) |
| T08 | 비로그인 401, CSRF 토큰 누락 419, 타인 예약 변경·취소 404, 회원의 운영 API 호출 403을 확인했습니다. | [인증](../api/tests/Feature/AuthenticationTest.php) · [권한](../api/tests/Feature/BookingPolicyTest.php) · [브라우저](../web/tests/spaceflow.spec.cjs) |
| T09 | 24개 공간 모두 배치도·목록·상세 코드가 일치했습니다. WebGL 비활성화 후 키보드로 예약과 취소를 완료했습니다. 390px에서 변경과 취소, 320px와 940px에서 선택 유지 및 가로 넘침을 검사했습니다. | [브라우저](../web/tests/spaceflow.spec.cjs) · [투영 좌표](../web/src/projection.test.ts) |
| T10 | 정적 체험판에서 외부 요청과 Fetch·XHR을 차단한 채 충돌 → 대안 → 확정 → 변경 → 취소 → 역할 전환을 마쳤습니다. 새로고침 시 세션과 가상 기록이 초기화됐습니다. | [체험판](../web/tests/demo.spec.cjs) · [빌드 검사](../web/scripts/check-demo.mjs) |

### 동시성 테스트가 의미하는 것

PHPUnit 테스트는 20개 PHP 프로세스가 서로 다른 MySQL 연결 ID를 가진 것을 확인한 뒤 소켓으로 시작 신호를 보냅니다. 각 프로세스는 Laravel HTTP 커널에 인증된 JSON 요청을 보냅니다. 매 회차 테스트 날짜를 하루씩 옮기며 같은 B03의 오전 10시를 두고 경쟁합니다. 총 400건 중 예약 20건, 충돌 380건이며 점유는 총 40건입니다.

네트워크를 통한 전체 경로는 별도 브라우저 컨텍스트 두 개로 검사했습니다. Nginx와 PHP-FPM을 거쳐 B03을 동시에 확정하고, 충돌한 회원이 추천받은 B04를 선택해 같은 시간에 예약하는 것까지 확인했습니다. 이 수치는 로컬 환경의 중복 방지 결과입니다. 운영 서비스의 동시 접속 한도를 측정한 결과로 해석하지 않습니다.

## 재현 순서

### 기본 검사

```powershell
.\spaceflow.cmd start
.\spaceflow.cmd test
.\spaceflow.cmd build
docker compose exec -T api vendor/bin/phpunit --filter BookingConcurrencyTest
docker compose exec -T web npm run format:check
```

PHPUnit은 [테스트 설정](../api/phpunit.xml)과 [부팅 검사](../api/tests/TestCase.php)를 통해 `spaceflow_test`만 사용합니다. 테스트가 실행될 때 해당 테스트 스키마를 새로 만듭니다. 개발 DB의 `spaceflow` 테이블은 유지합니다.

### 브라우저 검사

기본 실행 외에 Windows의 Node.js 22.12 이상과 npm, Edge가 있는 환경에서는 아래와 같이 실행합니다. QA 서버는 별도 Compose 프로젝트에서 18088 포트를 사용합니다. 임시 MySQL은 컨테이너 종료 시 사라집니다. 테스트 페이지에서 실사용 개발 주소로 요청하지 않습니다.

```powershell
.\spaceflow.cmd demo
.\spaceflow.cmd qa
$previousChannel = $env:PW_CHANNEL
Push-Location web
try {
  npm.cmd ci
  $env:PW_CHANNEL = 'msedge'
  npm.cmd run e2e
} finally {
  $env:PW_CHANNEL = $previousChannel
  Pop-Location
  .\spaceflow.cmd qa-stop
}
```

정적 테스트만 배포 후 다시 확인할 때는 `web` 폴더에서 `SPACEFLOW_DEMO_URL`을 `https://spaceflow.cold-swallow.workers.dev`로 설정하고 `npm.cmd run e2e -- demo.spec.cjs`를 실행합니다. 같은 빌드 폴더가 남아 있을 때 `npm.cmd run verify:public`으로 배포된 파일을 대조할 수 있습니다.

이 PC에서는 컨테이너의 잠금 파일로 설치한 Playwright 패키지를 임시 경로에 복사하고, 로컬 Node와 Edge로 동일한 테스트 파일을 실행했습니다. QA 앱의 회원 데이터는 서비스 중지 시 소멸합니다.

## v1.0 성능 표본과 주의점

- Windows, Ryzen 5 7500F, RTX 4060 Ti, Docker Desktop Linux 컨테이너, Edge 159 헤드리스에서 측정했습니다. 전력·드라이버·가상화 설정에 따라 값이 달라질 수 있습니다.
- QA 환경의 인증된 페이지에서 같은 URL을 캐시 없이 순차 조회했습니다. 항목별로 5회 예열 후 요청 100회가 모두 성공했고, 요청 시작부터 JSON 해석까지 측정했습니다. 24개 공간 가용 현황의 중앙값은 31.4ms, p95는 42.8ms, 최댓값은 84.8ms였습니다. 운영 설정 조회의 p95는 38.4ms, 14일 통계는 41.3ms였습니다. 이는 단일 사용자 로컬 표본입니다.
- 새 Edge 컨텍스트에서 공개판의 문서와 리소스 전송량을 합산했습니다. 첫 화면은 605,238바이트, 3D 지도까지 누적 897,504바이트로 약 0.86MiB입니다. 첫 화면 목표인 2MiB 안에 들어왔습니다. 이때 미디어·외부 출처·백엔드 API 요청은 각각 0건이었습니다. 한 차례의 표본이며 브라우저와 네트워크에 따라 달라질 수 있습니다.
- 1440×940에서 한 단계 확대 후 포인터 이동을 54단계로 나눴습니다. 기본 프레임 버퍼에 그리는 인스턴스 호출을 4ms 단위로 묶어 519.3ms 동안 53개 표본을 관찰했습니다. 실제 모니터의 표시 프레임과 모바일 기기 성능은 별도로 측정해야 합니다.
- 최종 빌드는 영상, 글꼴, 고지문과 응답 헤더를 포함해 111개 파일, 약 9.39MiB입니다. `output/SpaceFlow-v1.0-demo.zip`의 파일별 경로와 SHA-256을 빌드 폴더와 대조했습니다. 압축본은 8,758,136바이트입니다.
- axe-core 4.14.1의 WCAG 2.0~2.2 A·AA 태그를 사용해 운영자 7개, 회원 7개 화면 상태를 검사했습니다. 계정·공간·차트 버튼의 표시 문구와 접근성 이름을 맞춘 뒤 검사한 범위에서 자동 검출된 위반은 0건입니다. 실제 보조기기와 사용자 검증이 필요한 부분은 남아 있습니다.
- React Three Fiber 내부가 `THREE.Clock`을 호출해 개발자 콘솔에 사용 중단 예정 경고가 한 번 나타납니다. 모듈 내부 경고를 숨기지 않았습니다. 지도 로딩·선택·확대와 WebGL 대체 동작은 통과했습니다.
- 정적 파일 검사는 API 경로, 알려진 키 형식, 크기와 파일 수를 검사합니다. 실제 개인정보를 다루는 서버의 운영과 장애 복구, 보안 감사는 이번 정적 공개 범위에서 제외했습니다.
