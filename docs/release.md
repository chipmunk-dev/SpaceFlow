# SpaceFlow 공개 기록

2026년 12월 27일 한국 시간 기준입니다. [포트폴리오](https://spaceflow.cold-swallow.workers.dev/portfolio/) · [이력서 첨부용 PDF](https://spaceflow.cold-swallow.workers.dev/portfolio/SpaceFlow.pdf) · [체험판 열기](https://spaceflow.cold-swallow.workers.dev/) · [1분 시연 영상](https://spaceflow.cold-swallow.workers.dev/?video=1) · [테스트 결과](verification.md) · [AI 활용 내역](AI-USAGE.md)

## 버전별 공개 내용

| 버전 | 공개한 내용 |
| --- | --- |
| v1.0 | [정적 체험판](https://spaceflow.cold-swallow.workers.dev/)과 로컬 PHP 서버에서 촬영한 60초 시연 영상을 같은 주소에 배포했습니다. |
| v1.1 | GitHub에 [소스 코드](https://github.com/chipmunk-dev/SpaceFlow/tree/v1.1.0), [설계 결정과 한계](decisions.md), [ERD](architecture.md), [API 명세](../contracts/openapi.json), [재현 절차](guide.md)를 공개했습니다. |
| v1.2 | [소개 페이지](https://spaceflow.cold-swallow.workers.dev/portfolio/)에서 인터랙티브 예약 예시, 화면 확대, 기술 문서와 체험판을 연결했습니다. [첨부용 PDF](../web/portfolio/SpaceFlow.pdf)는 A4 두 쪽으로 만들었습니다. |

## 어떤 링크를 공유할까요?

- 채용 사이트의 URL 칸에는 **[프로젝트 소개](https://spaceflow.cold-swallow.workers.dev/portfolio/)**를 사용합니다. 파일 첨부 칸에는 소개 화면 상단에서 **PDF 저장**을 눌러 받은 `SpaceFlow-Portfolio.pdf`를 등록합니다. [PDF 제작과 검증](../tools/portfolio/README.md)에 원본 관리 방법을 정리했습니다.

- 서비스 사용 경험을 보여줄 때는 **체험판**을 공유합니다. 김민지로 시작해 B03을 선택하고 예약하기를 누른 뒤 **다른 회원이 먼저 예약한 상황 보기**를 선택하면 B04가 대안으로 표시됩니다. 운영자 계정 박서연으로 전환하면 도면과 영업시간을 편집할 수 있습니다. 변경 내용은 이 탭에서만 보이고 새로고침하면 초기화됩니다.
- PHP 구현을 보여줄 때는 **시연 영상**을 공유합니다. 영상의 **0:20 동시 예약** 구간에서 서로 다른 두 세션이 같은 좌석을 동시에 요청하는 과정을 확인할 수 있습니다. **영상 내용 읽기**와 **영상 저장**을 지원합니다.
- 오프라인에서 소개 자료를 볼 때는 `output/SpaceFlow-v1.0-portfolio.zip`을 풀고 같은 폴더에서 `SpaceFlow-v1.0.html`을 엽니다. 소스 코드와 계정 정보가 없는 제출용 묶음입니다.
- 첨부용 원본은 `output/SpaceFlow-v1.0.mp4`, 별도 자막은 `output/SpaceFlow-v1.0.ko.srt`입니다. 전체 사이트를 다른 정적 서버에 배포할 때는 `output/SpaceFlow-v1.2-demo.zip`을 사용합니다. 압축 파일은 로컬 산출물입니다.

## 영상에서 확인할 수 있는 것

| 구간 | 화면과 확인한 사실 |
| --- | --- |
| 0:00~0:20 | 성수 라운지의 창가 8개 좌석을 지도와 목록으로 살펴보고 콘센트가 있는 B03을 선택합니다. |
| 0:20~0:35 | 별도 브라우저 세션 두 개가 같은 시간에 B03을 요청합니다. Laravel에서 HTTP 201 한 건과 HTTP 409 한 건을 받았고 MySQL에는 예약 1건과 30분 점유 2건이 남았습니다. |
| 0:35~0:45 | 두 번째 회원이 2.25m 떨어진 B04를 같은 날짜와 시간으로 예약합니다. 새로고침 뒤 다시 확인합니다. |
| 0:45~0:56 | 운영자가 B03을 점검하려 하면 첫 충돌 시간인 10:00~10:30이 표시됩니다. 좌석 이동과 회의실 정원, 개점 시각을 바꾸고 기존 일정에 미치는 영향을 확인합니다. |
| 0:56~1:00 | [별도 PHP 동시성 실험](../api/tests/Feature/BookingConcurrencyTest.php)에서 20명 동시 요청을 20회 반복해 매번 1건만 확정한 결과와 기술 구성을 요약합니다. |

[촬영 코드](../tools/showcase/capture.cjs)가 실제 React·Three.js 화면을 Playwright로 수집했습니다. 촬영 시점의 테스트용 회원과 예약은 가상 데이터입니다. 응답 코드와 행 수는 로컬 QA 서버와 데이터베이스에서 확인했습니다. [편집 코드](../tools/showcase/render.cjs)가 확대, 화면 배치, 포인터, 강조선과 자막을 합성했습니다. 60초는 편집된 영상 길이이며 서버 처리 시간을 뜻하지 않습니다.

## 추가 운영비를 0원으로 유지하는 구성

공개판은 Cloudflare의 기본 `workers.dev` 주소와 정적 파일만 사용합니다. [정적 파일 요청과 저장 요금](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)을 공개일에 확인했습니다. 유료 도메인, 외부 DB, 별도 서버 API, 런타임 AI 호출을 추가하지 않았습니다. 이 계산에는 기존 컴퓨터, 전기, 인터넷, 개발 도구 이용료가 들어가지 않습니다. 제공사의 정책이나 서비스 구성이 달라지면 비용을 다시 확인해야 합니다.

- [Wrangler 설정](../web/wrangler.jsonc)은 `web/dist`만 배포합니다. 앱 서버 코드나 저장소 바인딩이 없습니다. [응답 헤더](../web/portfolio/_headers)는 스크립트와 네트워크 요청을 동일 출처로 제한하고 해시가 붙은 정적 파일에 장기 캐시를 적용합니다.
- [정적 빌드 검사](../web/scripts/check-demo.mjs)는 파일 수 500개 미만, 파일당 5MiB 미만이라는 자체 기준과 허용된 파일명, 알려진 비밀값 형태, 백엔드 경로 및 배포 설정을 확인합니다. 로컬 서버용 `web/dist-local`과 프로젝트 루트는 배포하지 않습니다.
- [Cloudflare의 구간 요청 제약](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/#range-requests)을 고려했습니다. 영상 창을 열면 5,037,709바이트의 MP4를 한 번에 받아 브라우저 안에서 탐색합니다. 창을 닫으면 영상 URL을 해제합니다. 영상 없이 체험하면 이 전송량이 발생하지 않습니다.
- [프리뷰 이미지](../web/portfolio/share.jpg)는 영상 시작 장면을 사용합니다. 다른 주소로 이전한다면 빌드할 때 `SPACEFLOW_PUBLIC_ORIGIN`에 경로와 끝의 슬래시가 없는 새 HTTPS 출처를 지정합니다. PDF 안의 QR 코드와 링크는 별도로 갱신하고 다시 생성합니다.

## 같은 주소에 다시 배포하기

소스 코드를 복제한 경우에도 계정 인증, 원본 촬영 파일과 로컬 비밀값은 복제되지 않습니다. 체험판의 영상과 자막, 소개용 화면과 PDF는 저장소에 포함됩니다. 공개 계정 권한이 없는 경우 로컬 `demo` 명령만으로 동일한 정적 화면을 열 수 있습니다.

로컬 개발용 Docker Compose가 실행 중인 상태에서 프로젝트 루트에서 시작합니다. 아래 배포 명령은 연결된 Cloudflare 계정의 `spaceflow` 사이트를 갱신합니다. 현재 사용한 Wrangler는 4.177.0입니다. 인증 정보는 로컬 CLI가 관리하며 코드에 저장하지 않습니다.

```powershell
.\spaceflow.cmd test
if ($LASTEXITCODE -ne 0) { throw '테스트 실패' }
.\spaceflow.cmd build
if ($LASTEXITCODE -ne 0) { throw '빌드 실패' }
Push-Location web
try {
  npx.cmd --yes wrangler@4.177.0 whoami
  if ($LASTEXITCODE -ne 0) { throw 'Cloudflare 인증을 확인하세요' }
  npx.cmd --yes wrangler@4.177.0 deploy --config wrangler.jsonc --dry-run
  if ($LASTEXITCODE -ne 0) { throw '배포 구성 확인 실패' }
  npx.cmd --yes wrangler@4.177.0 deploy --config wrangler.jsonc --strict
  if ($LASTEXITCODE -ne 0) { throw '배포 실패' }
  node scripts/verify-public.mjs
} finally {
  Pop-Location
}
```

[공개 파일 대조 도구](../web/scripts/verify-public.mjs)는 빌드한 HTML의 대표 주소에서 파일을 다시 읽어 SHA-256과 응답 헤더를 검사합니다. 공개판에서는 110개 파일, 9,846,913바이트가 일치했습니다. 빌드 폴더에는 서버가 해석하는 [`_headers`](https://developers.cloudflare.com/workers/static-assets/headers/)가 하나 더 있습니다. 빌드본과 공개 버전을 바꾸기 전에 이전 버전의 ZIP을 보관합니다.

## 촬영과 편집을 다시 실행할 때

완성된 웹용 영상과 자막은 [portfolio 폴더](../web/portfolio)에 포함되어 있어 일반 개발과 재배포에는 영상 도구가 필요하지 않습니다. 다시 촬영할 때만 별도 Node 패키지, Edge, FFmpeg의 H.264·AAC·WebP 인코더와 원본 음원을 사용합니다. 이 작업은 `output`의 마스터와 `web/portfolio`의 영상 파일을 갱신하므로 기존 결과를 유지하려면 별도 복사본을 먼저 보관합니다.

1. Node 22.12 이상에서 `npm.cmd --prefix tools/showcase ci`로 촬영 도구를 설치합니다. `FFMPEG` 환경 변수에 실행 파일 경로를 지정하거나 PATH에 ffmpeg를 둡니다. `MUSIC` 환경 변수에 사용 권한이 있는 60초 WAV의 절대 경로를 지정합니다. 이번 음원과 촬영 원본은 각각 로컬 `.work/music`과 `.work/film/raw`에만 있습니다.
2. 깨끗한 테스트 데이터를 위해 다른 QA 작업이 끝났을 때 **테스트 전용** `.\spaceflow.cmd qa-stop`과 `.\spaceflow.cmd qa`를 차례로 실행합니다. `$env:PW_CHANNEL = 'msedge'`를 설정하고 `node tools/showcase/capture.cjs`를 실행합니다. 18088 포트의 테스트 서버만 사용하며 운영 설정 저장까지 수행합니다. 완료 후 `.\spaceflow.cmd qa-stop`으로 QA 데이터를 정리합니다.
3. 웹 컨테이너에서 동일한 글꼴 파일을 복사하고 렌더링합니다. 글꼴은 [Pretendard 라이선스](../web/public/Pretendard-LICENSE.txt)를 따릅니다.

```powershell
New-Item -ItemType Directory -Force .work/film/fonts | Out-Null
foreach ($weight in 'Regular','Medium','SemiBold','Bold','ExtraBold') {
  docker compose cp "web:/srv/web/node_modules/pretendard/dist/public/static/Pretendard-$weight.otf" .work/film/fonts/
}
node tools/showcase/render.cjs
node tools/showcase/publish-media.cjs
.\spaceflow.cmd demo
```

영상 대본과 컷 시각은 [story.cjs](../tools/showcase/story.cjs), 웹용 파일 생성 과정은 [publish-media.cjs](../tools/showcase/publish-media.cjs)에 있습니다. 촬영 후 날짜, 승자, 시각 범위와 좌석 좌표를 실제 장면과 함께 확인합니다. 앱의 레이아웃이 바뀌면 영상의 확대 영역도 다시 조정합니다.
