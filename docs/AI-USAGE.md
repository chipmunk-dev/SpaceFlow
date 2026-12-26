# SpaceFlow의 AI 활용 기록

## 공개 안내 문구

SpaceFlow를 기획하고 화면, 코드, 테스트, 기술 문서, 포트폴리오 페이지와 PDF를 작성하는 과정에 OpenAI Codex를 사용했습니다. 로그인 화면의 라운지 일러스트는 OpenAI 이미지 생성 도구로 제작했습니다. 시연 영상은 로컬 테스트 서버의 화면을 녹화·편집했고 배경음은 Sound로 생성했습니다. 로컬 앱에서 예약의 최종 확정은 PHP와 MySQL이 처리하며, 좌석 추천에는 거리와 설비에 따른 정렬 규칙을 사용합니다.

## 제작과 실행의 구분

| 구분 | 사용한 도구와 처리 방식 |
| --- | --- |
| 기획과 구현 | Codex가 요구사항 정리, 와이어프레임, DB 설계, PHP와 TypeScript 구현, 테스트와 문서 작성에 참여했습니다. |
| 로그인 화면 | 내장 OpenAI Image Generation으로 투명 배경 이미지를 생성했습니다. 웹에서는 [최적화된 WebP](../web/public/lounge.webp)를 로컬에서 불러옵니다. |
| 공간 화면 | 좌표 기반 Three.js 도형으로 책상과 의자, 유리벽, 창문, 화분을 만듭니다. 상세 카드의 [좌석 그림](../web/public/places)은 SVG로 작성했으며 [회의실 그림](../web/src/SpaceArt.tsx)은 현재 정원과 화면 공유 설정을 반영합니다. |
| 예약과 점검 | 백엔드가 권한, 시간과 정원을 검사합니다. MySQL 트랜잭션과 두 중복 제약을 적용합니다. |
| 운영자 도구 | 도면의 이동·회전·정원, 요일별 일정, 충돌 검토, 변경 이력과 예약률 코드를 Codex로 작성하고 검증했습니다. 실행 중에는 PHP와 TypeScript가 정해진 조건으로 판정합니다. |
| 대체 공간 | 같은 종류이면서 인원과 필수 설비를 충족하고 전체 시간에 비어 있는 후보만 정렬합니다. 같은 구역 4점, 기존 자리의 설비 충족 2점, 3m 이내 1점입니다. 동점은 거리와 코드 순입니다. 후보마다 표시하는 공통 설비와 직선거리는 해당 공간의 현재 데이터로 계산합니다. |
| 시연 영상 | Codex로 [촬영](../tools/showcase/capture.cjs)과 [편집](../tools/showcase/render.cjs) 코드를 작성했습니다. Playwright로 수집한 실제 화면을 확대·배치하고 포인터, 강조선, 한국어 자막을 합성했습니다. 응답 코드와 예약·점유 건수는 촬영 시점의 QA 서버와 MySQL 조회 결과입니다. |
| 배경음 | OpenAI Sound로 가사 없이 일렉트릭 피아노, 가벼운 타악기, 신스 베이스를 사용한 60초 연주곡을 만들었습니다. 편집에서 재생 속도를 0.91배로 조정하고 시작과 끝의 음량을 다듬었습니다. 배포본에는 합성된 음원만 들어 있습니다. |
| 포트폴리오 | Codex로 [소개 페이지](../web/portfolio/index.html)와 [PDF 제작·검증 코드](../tools/portfolio/README.md)를 작성했습니다. 라운지 일러스트를 재사용했고, 기능 소개용 [화면 5종](../web/portfolio/screens)은 테스트 서버의 실제 UI를 캡처했습니다. 시간 선택 예시는 브라우저에서 겹치는 분을 계산합니다. 실험 수치는 별도의 PHP·MySQL 테스트에서 얻었습니다. |
| 운영비 | 서비스에 Gemini나 다른 외부 AI 호출이 없습니다. API 키, 모델 구독, 외부 추론 서버가 필요하지 않습니다. 기존 개발 도구 비용은 운영비 계산과 별개입니다. |

코드가 의도대로 동작하는지 확인할 때는 화면의 성공 문구와 함께 실제 응답 상태, 예약·점유 행 수, 롤백 이후 상태를 각각 대조했습니다. 개발 과정에서 실행한 자동 검증과 한계는 [검증 기록](verification.md)에 정리했습니다. 앱 푸터의 **AI 활용 안내**에서도 위 내용을 확인할 수 있습니다.

## 로그인 일러스트의 최종 생성 프롬프트

내장 이미지 생성 도구를 사용해 새 이미지를 만들었습니다. 외부 참조 사진이나 캐릭터 자산은 사용하지 않았습니다.

```text
Create one polished 3D editorial illustration asset for the sign-in screen of a minimal Korean shared-office seat booking app. Transparent background. A standalone architectural miniature of a contemporary Seoul coworking lounge in isometric three-quarter view from above, front and roof cut away to see into the interior. The entire compact open room sits on a thin, softly rounded rectangular ivory platform with pale oak plank floor. One long wall of tall green-tinted glass windows with slender white frames, an enclosed small glass meeting room with an oval table and four chairs on the far right, a pair of warm wood shared desks with slim monitors, two small laptops and six meticulously shaped deep evergreen and sage fabric office chairs, a couple of leafy indoor trees in off-white pots, a single terracotta stool and desk lamp as accents. Generous walkways, deliberate object placement. A soft late morning sun casts beautiful diagonal shadows through the windows on the floor. Premium tactile industrial design, architectural model photography, soft ambient occlusion and indirect light, restrained details, editorial realism with slightly softened corners. Balanced wide 3:2 composition, entire room easily legible at 600px wide. Center the miniature and show its complete silhouette including floor corners with a narrow clear margin, no cropping. All exterior outside the miniature transparent. No people, text, numbers, signs, UI elements, logo, watermark, borders, floating pins or typography.
```
