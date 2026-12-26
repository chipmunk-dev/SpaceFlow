# 이력서 첨부용 PDF

[공개 PDF](https://spaceflow.cold-swallow.workers.dev/portfolio/SpaceFlow.pdf) · [저장소에 포함된 파일](../../web/portfolio/SpaceFlow.pdf) · [포트폴리오 소개](https://spaceflow.cold-swallow.workers.dev/portfolio/)

첫 장은 실제 좌석 선택 화면, 기술 구성, 동시 예약 실험 요약과 QR 코드로 구성했습니다. 두 번째 장에서는 같은 시간에 두 회원이 요청하는 예로 공간 잠금, 30분 점유, 재시도 정책을 설명합니다. 클릭할 수 있는 각 근거 링크는 코드 또는 검증 문서로 이어집니다.

## 다시 만들기

일반적인 웹 빌드에는 저장소의 완성된 PDF를 사용합니다. 내용을 바꿀 때만 아래 단계를 실행합니다. 프로젝트 루트에서 Python 3.12와 FFmpeg, Poppler의 `pdftoppm`을 사용할 수 있는 환경으로 확인했습니다. Windows에서는 `.\spaceflow.cmd start`로 웹 컨테이너를 실행해 둡니다.

```powershell
python -m venv .work/pdf-venv
$python = '.\.work\pdf-venv\Scripts\python.exe'
& $python -m pip install -r tools/portfolio/requirements.txt
New-Item -ItemType Directory -Force tmp/pdfs | Out-Null
docker compose cp web:/srv/web/node_modules/pretendard/dist/public/variable/PretendardVariable.ttf tmp/pdfs/
& $python tools/portfolio/create_pdf.py
& $python tools/portfolio/verify_pdf.py
```

- [글꼴 변환](prepare_fonts.py)은 앱과 같은 [Pretendard](../../web/public/Pretendard-LICENSE.txt)에서 문서에 사용할 세 가지 굵기를 준비합니다. PDF에는 필요한 글리프와 유니코드 매핑을 포함합니다.
- [문서 생성](create_pdf.py)은 [좌석 화면](../../web/portfolio/screens/floor.webp)을 FFmpeg로 변환하고 ReportLab으로 PDF를 그립니다. FFmpeg의 경로가 별도라면 `FFMPEG` 환경 변수로 지정합니다.
- 결과는 `output/pdf/SpaceFlow-Portfolio.pdf`와 `web/portfolio/SpaceFlow.pdf`에 동일하게 저장됩니다. 웹용 파일만 버전 관리합니다. 이 명령은 두 위치의 기존 PDF를 갱신합니다.
- [검증](verify_pdf.py)은 두 파일의 동일성, 페이지 수와 A4 크기, 내장 글꼴, 추출된 한글, 링크 범위와 QR 코드를 검사합니다. `tmp/pdfs/document-1.png`와 `document-2.png`를 열어 글자 잘림과 줄바꿈도 확인합니다. `targets.txt`에는 서로 다른 링크 11개가 기록됩니다.
- 사이트나 저장소 주소가 바뀌면 생성 코드의 `ORIGIN`과 `REPO`, 검증 코드의 허용 주소, [소개 페이지](../../web/portfolio/index.html)와 README 링크를 함께 검토합니다. PDF는 빌드 환경 변수만 바꿔도 기존 링크를 유지합니다.

소개 페이지에서 사용하는 [화면 5종](../../web/portfolio/screens)은 예시 계정으로 로컬 QA 서버에서 촬영한 화면입니다. 개인 연락처나 실제 이용 기록은 넣지 않았습니다. [AI 활용 내역](../../docs/AI-USAGE.md)과 [검증 기록](../../docs/verification.md)을 함께 공개합니다.
