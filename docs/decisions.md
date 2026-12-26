# 예약 서비스의 설계 결정

[프로젝트 홈](../README.md) · [ERD와 실행 구조](architecture.md) · [HTTP 계약](../contracts/openapi.json) · [재현 절차](verification.md)

## 1. 30분 점유를 별도 행으로 기록한 이유

계약의 최소 단위는 30분입니다. 전체 예약의 시작과 끝은 `bookings`에 보관하고, 실제로 사용하는 각 30분 구간은 `slot_claims`로 분리했습니다. 한 시간 예약은 점유 두 행, 최대 네 시간 예약은 여덟 행을 사용합니다.

10시부터 11시까지의 B03 예약이 있으면 10시 30분 요청은 부딪치지만 11시 시작 요청은 허용됩니다. `(resource_id, slot_start)` 기본 키가 공간 중복을, `(user_id, slot_start)` 고유 키가 같은 회원의 여러 공간 선점을 막습니다. 점검도 같은 공간의 칸을 사용합니다.

이 선택은 겹치는 임의 구간을 SQL 조건식으로만 비교할 때보다 동시 쓰기의 중복을 제약으로 표현하기 쉽습니다. 대신 5분 단위나 임의 분 단위 예약으로 확장할 때는 인덱스와 기존 데이터의 변환을 함께 검토해야 합니다.

[스키마](../api/database/migrations/2026_12_26_135156_create_reservations_schema.php) · [시간 경계 검사](../api/app/Services/TimeWindow.php) · [테스트](../api/tests/Unit/TimeWindowTest.php)

## 2. B03이 방금 전까지 비어 있던 경우

두 사람이 같은 빈자리 화면을 볼 수 있습니다. 어느 회원이 먼저 잠금을 얻을지는 정해져 있지 않습니다. 다음 그림은 한 실행에서 관찰할 수 있는 순서입니다.

```mermaid
sequenceDiagram
    actor A as 회원 A
    actor B as 회원 B
    participant L as Laravel
    participant DB as MySQL
    par 서로 다른 세션
        A->>L: B03 10시부터 1시간 예약
    and
        B->>L: 같은 자리와 시간 예약
    end
    L->>DB: A의 트랜잭션에서 B03 잠금 및 점유 확인
    L->>DB: B의 트랜잭션은 B03 잠금 대기
    DB-->>L: A 예약 1행과 점유 2행 커밋
    L-->>A: 201 Created
    DB-->>L: B의 재검사에서 점유 행 발견
    L-->>B: 409 RESOURCE_BUSY
    B->>L: 같은 시간대 가용 공간 다시 조회
    L-->>B: 가용 상태
    Note over B: React에서 후보를 정렬해 B04 제안
```

일반 예약은 층을 공유 잠금으로 읽고 회원과 대상 공간을 잠급니다. 예약 변경 시 원래 공간과 새 공간의 ID를 오름차순으로 잠급니다. 새 자리 확보에 실패하면 기존 점유를 삭제한 작업도 같은 트랜잭션에서 롤백됩니다. 한 회원의 요청은 직렬화되고 같은 공간에 대한 요청은 시간이 다르더라도 짧게 대기할 수 있습니다.

[예약 서비스](../api/app/Services/ReservationService.php) · [잠금과 쓰기](../api/app/Services/WriteTransaction.php) · [동시성 실험](../api/tests/Feature/BookingConcurrencyTest.php) · [변경 롤백](../api/tests/Feature/UpdateBookingTest.php)

## 3. 확정 응답이 오지 않은 경우

서버가 커밋한 직후 네트워크가 끊어질 수 있습니다. 같은 계정의 같은 요청 키와 본문이 다시 들어오면 24시간 안에는 기존 성공 상태와 본문을 반환합니다. 같은 키로 내용을 바꾸면 `KEY_REUSED`로 거절합니다. 입력을 변경해 새로 예약할 때에는 새 키가 필요합니다.

| 충돌 유형 | 처리 |
| --- | --- |
| 같은 좌석에 두 사람이 요청 | `RESOURCE_BUSY` 응답 뒤 같은 시간의 가용 상태를 갱신합니다. |
| 같은 사람이 동시에 두 좌석을 요청 | `MEMBER_BUSY`로 거절해 한 회원이 두 자리를 점유할 수 없게 합니다. |
| 운영자 설정 변경 뒤 이전 화면에서 예약 | `FLOOR_CHANGED`로 새 설정을 확인하게 합니다. |
| 한 운영자가 다른 운영자의 수정본 위에 저장 | `STALE_VERSION`으로 먼저 저장된 설정을 보호합니다. |

[HTTP 클라이언트](../web/src/http.ts) · [응답 유실을 재현하는 브라우저 테스트](../web/tests/spaceflow.spec.cjs)

## 4. 설정 미리보기 이후의 변경

미리보기는 충돌을 설명하는 읽기 작업입니다. 자리를 선점하지 않습니다. 저장하는 순간에는 층에 배타 잠금을 걸고 일정과 버전을 다시 검사합니다. 이때 새 예약이 정원·영업시간과 맞지 않으면 설정 전체를 거절합니다. 이 방식은 해당 층의 쓰기를 잠시 대기시키는 대신, 서로 다른 시점의 좌석 설정과 영업시간이 섞이는 상황을 막습니다.

[운영 설정](../api/app/Services/FloorSettings.php) · [관리자 테스트](../api/tests/Feature/FloorSettingsTest.php)

## 5. 같은 시간의 대안을 표시하는 기준

React는 시간과 인원, 필수 설비 조건을 만족하는 동일 종류의 가용 공간 중에서 최대 세 곳을 표시합니다. 같은 구역에 4점, 기존 좌석의 설비를 모두 제공하면 2점, 직선거리 3m 이내에 1점을 부여합니다. 동점이면 거리와 공간 코드 순입니다. B04까지의 2.25m는 공간 중심 좌표로 계산한 직선거리입니다. 통로를 따라 이동하는 거리는 달라질 수 있습니다.

[정렬 규칙](../web/src/domain.ts) · [정렬 및 필터 테스트](../web/src/domain.test.ts)

## 6. 배포 비용과 검증의 경계

체험판은 브라우저 탭의 메모리에 예시 데이터를 보관합니다. 탭 간 상태를 공유하지 않으므로 여러 탭을 열어 실제 DB 경합을 재현할 수 없습니다. PHP의 권한·저장·재전송 동작은 로컬 Docker 환경에서 검증하고 시연 영상에 담았습니다. 실시간 동기화와 영속 데이터가 필요해지면 별도 서버의 운영·보안·백업 비용을 다시 산정해야 합니다.

[공개판의 어댑터](../web/src/demo/gateway.ts) · [실제 API 경로](../api/routes/api.php) · [공개 조건](release.md)
