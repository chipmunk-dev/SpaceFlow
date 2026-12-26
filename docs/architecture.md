# SpaceFlow 구현 구조

[프로젝트 안내](../README.md) · [설계 결정과 충돌 시퀀스](decisions.md) · [API 명세](../contracts/openapi.json) · [검증 기록](verification.md)

## 요청이 저장되는 경로

브라우저가 같은 출처의 Nginx에 접속합니다. 경로에 따라 React 화면을 제공하거나 PHP-FPM으로 전달합니다. MySQL과 PHP-FPM은 Docker 내부 네트워크로만 접근합니다.

```mermaid
flowchart LR
    Browser["Edge / Chrome"] -->|127.0.0.1:8088| Proxy["Nginx"]
    Proxy -->|화면과 로컬 폰트| Vite["Vite · React · Three.js"]
    Proxy -->|세션과 API| Laravel["Laravel · Sanctum · PHP-FPM"]
    Laravel -->|PDO · 트랜잭션| MySQL[("MySQL 8.4")]
    Preview["체험 탭"] -->|127.0.0.1:8089| LocalStatic["Nginx 미리보기"]
    Preview -->|HTTPS| CDN["Cloudflare Workers Static Assets"]
    CDN --> Static["web/dist · 정적 파일"]
    LocalStatic --> Static
    Static --> Memory["탭 메모리의 예시 데이터"]
    Static --> Film["선택 시에만 MP4 로드"]
```

- **화면**은 [Explore](../web/src/Explore.tsx)에서 날짜와 선택을 관리합니다. Zustand에 현재 조건을 두고 TanStack Query가 조회, 재조회, 이전 요청 취소를 담당합니다. 새 조건을 조회하는 동안 확정 버튼을 비활성화합니다.
- **지도**는 [LoungeModel](../web/src/LoungeModel.ts)에서 좌표를 mm에서 m로 바꾸고 반복 도형을 합칩니다. [직교 투영](../web/src/projection.ts)을 카메라와 키보드 접근이 가능한 번호표에 함께 사용합니다. 기기에서 WebGL을 사용할 수 없으면 같은 ID가 선택된 목록으로 전환합니다.
- **연결부**는 [api.ts](../web/src/api.ts)의 빌드 모드로 선택합니다. 일반 모드에서는 [HTTP 클라이언트](../web/src/http.ts), 체험 모드에서는 [메모리 구현](../web/src/demo/gateway.ts)이 동작합니다. 체험판은 [라운지 스냅샷](../web/src/demo/lounge.json)에 날짜와 가상 일정을 붙입니다. [체험판 운영 설정](../web/src/demo/configuration.ts)은 메모리에만 보관합니다. 브라우저 테스트가 초기 배치, 고정물, 영업시간을 PHP가 제공하는 값과 비교합니다.
- **시연 영상**은 [전용 플레이어](../web/src/DemoFilm.tsx)에 연결됩니다. 재생 창을 열면 같은 출처에서 MP4를 읽고, 브라우저 안에서 만든 Blob URL로 구간 이동을 지원합니다. 닫으면 다운로드를 중단하고 URL을 해제합니다. 영상 요청이 실패해도 대본은 읽을 수 있습니다.
- **배포**는 [정적 파일 설정](../web/wrangler.jsonc)과 [응답 헤더](../web/portfolio/_headers)를 사용합니다. 정적 페이지 이동에는 단일 페이지 앱의 진입 문서를 돌려줍니다. 서버 코드, 외부 데이터 저장소, 별도 분석 스크립트를 연결하지 않았습니다. [배포 확인 방법](release.md)

## 데이터 관계

```mermaid
erDiagram
    FLOORS ||--|{ OPENING_HOURS : defines
    FLOORS ||--o{ OPENING_HOUR_VERSIONS : schedules
    FLOORS ||--|{ RESOURCES : contains
    FLOORS {
      bigint id PK
      int version
      int width_mm
      int depth_mm
    }
    OPENING_HOUR_VERSIONS {
      bigint floor_id PK,FK
      int weekday PK
      date effective_on PK
      time opens
      time closes
      boolean closed
      int floor_version
    }
    RESOURCES {
      bigint id PK
      bigint floor_id FK
      string code
      string zone
      int capacity
      int x_mm
      int z_mm
      int rotation
      boolean active
      json features
    }
    USERS ||--o{ BOOKINGS : reserves
    RESOURCES ||--o{ BOOKINGS : assigned
    USERS ||--o{ BLOCKS : maintains
    RESOURCES ||--o{ BLOCKS : unavailable
    USERS ||--o{ REQUEST_KEYS : retries
    USERS ||--o{ AUDIT_LOGS : acts
    RESOURCES ||--o{ SLOT_CLAIMS : occupies
    BOOKINGS o|--o{ SLOT_CLAIMS : holds
    BLOCKS o|--o{ SLOT_CLAIMS : holds
    BOOKINGS {
      bigint id PK
      bigint user_id FK
      bigint resource_id FK
      datetime starts_at
      datetime ends_at
      int party_size
      int version
      datetime cancelled_at
    }
    SLOT_CLAIMS {
      bigint resource_id PK,FK
      datetime slot_start PK
      bigint user_id FK
      bigint booking_id FK
      bigint block_id FK
    }
    REQUEST_KEYS {
      bigint actor_id PK,FK
      uuid request_key PK
      string request_hash
      int status
      json response
      datetime expires_at
    }
```

[예약 스키마](../api/database/migrations/2026_12_26_135156_create_reservations_schema.php)에서 확인할 수 있는 핵심 제약은 다음과 같습니다.

| 제약 | 막는 문제 |
| --- | --- |
| `PRIMARY KEY (resource_id, slot_start)` | 같은 자원에 다른 예약이나 점검이 겹치는 경우 |
| `UNIQUE (user_id, slot_start)` | 한 회원이 같은 시간에 여러 공간을 선점하는 경우 |
| `single_origin` 및 복합 외래 키 | 한 점유가 예약과 점검에 동시에 연결되거나 실제 예약의 회원·공간과 다른 경우 |
| `PRIMARY KEY (actor_id, request_key)` | 재전송이 새 예약으로 저장되는 경우 |

점검의 회원 ID는 `NULL`입니다. 운영자는 서로 다른 공간의 같은 시간을 점검으로 등록할 수 있습니다. 취소한 예약의 원본과 변경 감사 기록은 보관하고 관련 점유만 제거합니다.

## B03 한 시간의 저장 예시

예를 들어 2027년 1월 12일 오전 10시부터 11시까지 예약하면 `bookings` 한 행에 UTC 01:00~02:00을 저장합니다. 실제 예약 요청은 서버가 열어 둔 14일 안에서 해야 합니다. 이 날짜는 자동 테스트가 고정한 예시입니다.

| 자원 | `slot_start` UTC | 한국 시간 | 용도 |
| --- | --- | --- | --- |
| 11 · B03 | 2027-01-12 01:00:00 | 10:00~10:30 | 첫 번째 점유 |
| 11 · B03 | 2027-01-12 01:30:00 | 10:30~11:00 | 두 번째 점유 |

11:00 시작 예약은 겹치지 않습니다. 아래 쿼리는 컨테이너 내부 MySQL에서 최근 예약의 시간과 점유 수를 읽습니다.

```sql
SELECT b.id, r.code, b.starts_at, b.ends_at, b.version, b.cancelled_at,
       COUNT(s.slot_start) AS slot_count
FROM bookings b
JOIN resources r ON r.id = b.resource_id
LEFT JOIN slot_claims s ON s.booking_id = b.id
WHERE r.code IN ('B03', 'B04')
GROUP BY b.id, r.code, b.starts_at, b.ends_at, b.version, b.cancelled_at
ORDER BY b.id DESC
LIMIT 5;
```

## 동시에 저장하면 어떻게 되는가

1. 세션 회원과 [예약 정책](../api/app/Policies/BookingPolicy.php)을 검사합니다. 입력의 회원 ID와 역할은 허용하지 않습니다.
2. [쓰기 트랜잭션](../api/app/Services/WriteTransaction.php)에서 층에 공유 잠금을 걸고 요청자 행을 잠급니다. 같은 키에 성공 응답이 남아 있으면 24시간 동안 동일한 응답을 재생합니다. 키를 재사용하면서 내용을 바꾸면 `KEY_REUSED`를 반환합니다.
3. [예약 서비스](../api/app/Services/ReservationService.php)가 기존 예약과 대상 자원을 잠급니다. 이전 자리와 새 자리의 잠금은 ID 오름차순으로 획득합니다. 시간, 정원, 수정 버전을 재검사합니다.
4. 변경에서는 기존 점유를 트랜잭션 안에서 지웁니다. 예약이나 점검과 부딪치면 롤백해 이전 버전과 점유를 복원합니다.
5. 예약, 점유, 감사 기록, 요청 키를 함께 커밋합니다. 겹치면 HTTP 409로 응답합니다. 네트워크 오류·503이면 화면이 같은 키로 1회 재시도합니다.

## 운영 지표

초기 영업시간은 한국 시각 09:00~22:00입니다. 24개 자원에 하루 26칸씩 총 624칸이 있습니다. 예시 점검 4시간을 빼면 616칸이며 예약이 12칸이면 예약률은 1.9%입니다. 회의실도 공간 하나로 셉니다. 중간에 해제한 점검은 이미 시작한 30분 구간까지 유지합니다. 실제 출석은 측정하지 않습니다.

[집계 서비스](../api/app/Services/OccupancyReport.php)는 조회 범위의 마지막 칸부터 과거로 이동하면서 감사 이력의 변경 전 활성 상태를 복원합니다. 예를 들어 10:01에 중지한 좌석은 10:00에 시작한 칸까지 운영량에 포함합니다. 과거 영업일은 [적용일 이력](../api/database/migrations/2026_12_26_150512_create_opening_hour_versions_table.php)을 통해 복원합니다. 한 주의 확정 칸 합계를 점검 제외 운영 칸 합계로 나눕니다. 분모가 0인 기간은 ‘집계 없음’입니다.

## 운영 설정을 안전하게 적용하는 순서

[설정 편집 화면](../web/src/SettingsWorkshop.tsx)은 원본과 초안을 구분합니다. 도면과 영업시간을 번갈아 편집한 뒤 변경한 공간과 요일만 보냅니다. PHP는 [입력 검증](../api/app/Http/Requests/FloorSettingsRequest.php)과 운영자 권한 검사를 거쳐 [설정 서비스](../api/app/Services/FloorSettings.php)에서 실제 저장을 결정합니다.

| 요청 | 처리 |
| --- | --- |
| `GET /api/v1/admin/floors/1` | 버전, 중지한 공간까지 포함한 좌표·설비, 고정물, 영업시간, 적용 예정 변경, 최근 20건의 변경 전후 값을 반환합니다. |
| `POST /api/v1/admin/floors/1/preview` | 공간 및 영업시간 변경을 적용한 상황을 계산하고 충돌과 유지할 일정을 구분합니다. 쓰기 없이 결과만 반환합니다. |
| `PATCH /api/v1/admin/floors/1` | 층에 배타 잠금을 걸고 버전과 예약을 재검사합니다. 변경 사항, 층 버전, 감사 이력과 재전송 키를 한 번에 커밋합니다. |
| `GET /api/v1/admin/bookings?date=YYYY-MM-DD&zone=B` | 선택한 날의 확정 예약과 점검을 구역별로 확인합니다. 구역을 생략하면 전체입니다. |
| `GET /api/v1/admin/stats?from=YYYY-MM-DD&to=YYYY-MM-DD&zone=B` | 최대 31일의 일별·기간 합계를 제공합니다. 주간 비교는 연속 14일을 조회해 두 주의 합계를 비교합니다. |

- [배치 제약](../api/app/Services/LayoutRules.php)은 북서쪽 원점에서 공간 중심까지의 mm 좌표로 계산합니다. 책상과 의자를 둘러싼 영역도 함께 회전시킵니다. 개인석은 1명, 회의실은 1~6명입니다. 좌석 ID를 유지해 위치나 코드 수정 후에도 이전 예약이 연결됩니다.
- [영업 달력](../api/app/Services/OperatingCalendar.php)은 요일별 기본값에 적용일이 지난 변경 중 가장 최근 값을 덮어씁니다. 내일부터 1년 이내로 적용일을 지정합니다. 회원 앱은 서버가 계산한 14일의 `calendar`를 사용하고, PHP도 같은 달력으로 예약과 점검을 다시 검사합니다.
- 예약 또는 점검이 있으면 운영 중지, 예약 인원 미만으로 정원 축소, 새 영업시간 밖으로 밀려나는 변경을 거절합니다. 이용 중인 공간의 이동과 회전도 막습니다. 검토 직후 새 예약이 들어와도 `FLOOR_CONFLICT`로 전체를 되돌립니다.
- 두 운영자 화면이 같은 설정을 바꾸면 한쪽이 `STALE_VERSION`을 받습니다. 회원과 점검 등록 화면은 확인 당시의 `floor_version`을 보냅니다. 그사이 운영자가 편집하면 `FLOOR_CHANGED`를 반환해 새 조건에서 확정하도록 합니다. 먼저 성공한 동일 요청 키는 당시의 성공 응답을 재생합니다.
- [도면 편집](../web/src/FloorPlan.tsx)은 SVG와 포인터 캡처, 키보드로 구현했습니다. 같은 초안을 Three.js에 전달해 회전, 설비, 회의실 의자 수를 미리 확인합니다. WebGL을 사용할 수 없어도 도면과 숫자 입력은 유지됩니다.

현재는 성수 라운지 한 층과 고정된 24개 공간을 운영합니다. 다지점, 결제, 외부 알림과 외부 AI API는 연결하지 않았습니다.
