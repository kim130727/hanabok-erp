# 하나복 ERP v0.1.0 기능 보존 검증표

2026-12-24 · [원본 파일 목록과 해시](MIGRATION_INVENTORY.md) · [실행 방법](../README.md)

정상 이관은 독립 화면 또는 가상 API에서 해당 동작을 재현해 검사했다는 뜻이다. 운영 데이터, Django, PostgreSQL, 실제 결재 및 송금은 시험하지 않았다. 부분 이관과 추가 검증 필요 항목은 아래의 남은 범위를 확인한다.

- **C**는 tests/hanabok.test.mjs의 공통 계약 회귀 시험이다.
- **U**는 tests/flow.test.ts의 가상 API 및 파일 시험이다.
- **B**는 tests/browser.mjs의 Chrome 정적 빌드 시험이다.
- **대조**는 원본과 컴포넌트 코드를 비교한 범위다.

## 전자결재

|기능|원본|이관 위치|상태|검증과 남은 범위|
|---|---|---|---|---|
|결재 현황·바로가기|home.html, App.tsx|ApprovalDashboard, ApprovalListCard|정상 이관|B, 건수와 새 기안 이동. 카드 직접 처리는 추가 검증|
|기안·제목·본문·결재선|doc_create.html, forms.py|Documents.Editor|정상 이관|B, U, 위원장 선택 및 첨부 상신|
|드래그·앞뒤 이동·해제|static/js/doc_create.js|Editor|추가 검증 필요|대조, 포인터 및 키보드 버튼 구현. 터치 실기기 미검증|
|임시 저장·수정·재상신|doc_redraft.html, services.py|Editor, demo/flow|정상 이관|U, 변경 버전 충돌 및 첨부 제거|
|결재함·검색·CSV|doc_list.html, selectors.py|Documents, api.csv|추가 검증 필요|B 결재 대기 진입. 전체 함의 검색 결과와 CSV 행 대조 필요|
|본문·결재선·상태·이력|doc_detail.html|DocumentPage|정상 이관|B, U, 첨부와 승인, 처리자 확인|
|첨부 분할 전송·개별 다운로드·ZIP|doc_detail.html, eapproval/api.ts|api, Editor, DocumentPage|정상 이관|B ZIP 다운로드, U 삭제 후 권한 거부. 대형 파일은 추가 검증|
|동시 협의 후 순차 결재|approvals/services.py|demo/flow, DocumentPage|정상 이관|U, 선행 협의 및 결재 순서 위반 차단|
|수신 및 열람|selectors.received_docs, mark_read|Documents, demo/flow|정상 이관|U, 완료 후 READ 기록|
|반려 사유·회수·재상신|reject, withdraw, redraft|DocumentPage, Editor, ERP|정상 이관|U, 반려 사유 요구, 예약 해제 및 재예약. 지출 금액 변경은 새 신청|
|회원 검색·프로필·위원장 임면|profile_list.html 두 경로, admin_chair.html|Members, Profile|추가 검증 필요|대조, 합성 사용자만 제공. 운영 계정 접근·그룹 변경 미시험|
|로그인·비밀번호·세션 종료|accounts, eapproval/Portal|Portal, host.connectHost|호스트 연동 필요|데모 로그아웃은 기안자 전환. 비밀번호 변경은 호스트 전용|
|업무 문서·양식 상신|TemplatesWorkspace, ApprovalSubmitModal, approval_bridge.py|ApprovalSubmitModal, workspace|부분 이관|U 문서 상신과 열람 제한. 데모는 요청 JSON 해시만 저장. 실제 원본 스냅샷과 양식 상태 동기화는 호스트|
|Django와 기존 React 포털 연산 연결|api/client.ts, eapproval/api.ts|host, configurePortal|호스트 연동 필요|v1 세션·결재 API와 별도 /api/eapproval/ 게이트웨이를 구별. HTML 경로의 React 전환은 통합 시험 후 진행|

## 예산·지출·지급

|기능|원본|이관 위치|상태|검증과 남은 범위|
|---|---|---|---|---|
|회계연도·예산안·과목·금액 수정|api_budgets, ErpWorkspace|Tools, ErpWorkspace|정상 이관|B, U, 초안 수정·확정 후 수정 거부|
|예산 버전 확정과 가용액|approve_budget_version, get_budget_line_balances|demo/ledger, ErpWorkspace|정상 이관|B, U, 기존 집행 버전 종료, 예약·집행 분리|
|Excel·CSV 업로드와 검토|importers.py, api_budget_import_detail|demo/ledger, Tools|부분 이관|B, U, 중복·빈칸·0원·수식 오류·해소·확정 제한. 복잡한 원본 셀 참조, 전체 배치 이력 및 서버 300행 제한 검증 필요|
|집행 CSV·Excel 다운로드|budget_execution_report, 기존 CSV 버튼|Tools.exportReport, hostReportUrl|정상 이관|B Excel 내보내기 후 재가져오기. CSV는 로컬 생성 또는 호스트 링크. Excel 출력은 신규|
|두 진입점의 지출 초안|ErpWorkspace, HANABOK_PLAN|ErpWorkspace 동일 양식|정상 이관|B, U, 과목별 배분·같은 과목 합산 초과 차단|
|상신 및 예산 예약|submit_expense_request|ApprovalSubmitModal, demo/flow|정상 이관|B, U, consultant_ids·approver_ids·receiver_ids 분리. 실제 Django의 id__in 조회 순서 확인 필요|
|최종 승인과 지급 대상 연결|sync_expense_from_approval_document|demo/flow|정상 이관|U, 일반 결재 제외, 승인 금액·연결·잔액 검사|
|지급 대기함·전체 합계·권한|contracts/v1, ERP 인수 지침|PaymentQueue, demo/flow|정상 이관|C, U, B, 지출 31번·결재 77번, 빈 목록, 권한 거부. 25건 초과는 별도 확인|
|부분 지급·잔액 지급·이력|confirm_expense_payment|PaymentQueue, ErpWorkspace, demo/main|정상 이관|B, U, 300,000 → 100,000 지급 → 200,000 잔액 → 잔액 0. 가용액 700,000 유지|
|중복·초과·지연 응답|PaymentsPort, services.py|PaymentQueue, demo/flow|정상 이관|U 잘못된 금액·중복 참조, B 지연 중 버튼 비활성. 통신 단절 후 재시도 실서버 미검증|
|실제 지급 대기 목록·이력·증빙|HANABOK_API_CONTRACTS 제안|hostPayments|호스트 연동 필요|원본 urls.py에 payment-queue GET 부재. 지급 POST만 존재. 지출 100건 목록으로 대기 총액을 계산하지 않음|
|승인일·부서 필터 및 수단·지급일 입력|후속 기획|ApprovalFilters, PaymentQueue, ReviewPort|모의 호스트 검증|U, B. 운영 승인일 원천과 필터·이력 응답 규격 확정 필요|
|동시 지급·감사·DB 잠금|test_pg_concurrency.py, services.py|Django 유지|호스트 연동 필요|메모리 시험으로 DB 동시성을 보증하지 않음|

## 정기지출·헌금·회계

|기능|원본|이관 위치|상태|검증과 남은 범위|
|---|---|---|---|---|
|정기 계약 목록·예정 건 생성|api_recurring_expenses, generate_recurring_occurrence|ErpWorkspace, Tools, ledger|부분 이관|U, B. 주·월·분기·연간 예정 건과 종료일 및 중복 차단 확인. 운영 연동 미확정|
|헌금·지정 기금·기초 잔액|api_funds, record_donation|ErpWorkspace, Tools, ledger|부분 이관|U, 무명 헌금과 유입 잔액. 단일 기금 입력 지원. 교적 연결 및 지급별 기금 유출은 호스트|
|계정·차변·대변·전표·역분개|api_accounts, create_and_post_journal_entry, reverse_journal_entry|Tools, ledger|부분 이관|U, 불균형 차단 및 역분개. 화면은 한 쌍의 차대 계정 입력. 다중 행 편집 미지원|
|은행 거래 등록과 대사|api_bank_reconciliations|Tools, ledger|정상 이관|U, 같은 금액의 확정 전표와 대사, 중복 거래 처리 거부. 실제 계좌와 통신하지 않음|

## 검증 기록 및 후속 순서

1. npm test에 포함된 엄격한 TypeScript 검사와 14개 테스트 통과. 공통 4개와 제품 10개(Firebase 어댑터 계약 경로·인증·역할 전환 제외 검사 포함)다. 실제 Firebase 프로젝트 연결·배포는 수행하지 않았다.
2. npm run build 및 npm run build:demo 통과. ExcelJS의 약 940 kB 분할 파일에 Vite 크기 경고가 있다. Excel 작업 시 동적으로 읽는다.
3. npm run test:browser 통과. Chrome에서 초기 시작 서체(`KimjungchulGothic`) 로드 및 서체 전환, 역할 전환, 첨부 기안·ZIP, 승인, 지출, 부분·완료 지급, Excel 왕복, 초안 수정·확정, 390px 가로 넘침과 외부 API 호출 부재를 확인했다.
4. npm pack --dry-run에서 `dist/style.css`와 `dist/fonts/*.otf` 분리 패키징을 확인했다. 패키지에는 가상 역할 전환 및 데모 구현이 없다.
5. 다음 통합 우선순위는 결재 게이트웨이 및 상신 순서 확인, 지급 대기함 계약과 격리 PostgreSQL 동시성 시험, 실제 파일 대신 대형 합성 자료 회귀 시험, 부분 이관된 입력 화면 확장이다.

별도 임시 폴더에서 패키지를 오프라인 설치했다. React 18.3.1 단일 인스턴스 사용, 스타일 경로 해석, Portal·ErpWorkspace 내보내기와 PaymentQueue 서버 렌더링을 확인했다. 실제 Django 앱 설치 시험은 제외했다.

## 2026-12-26 · 독립 앱 추가 검증

- npm.cmd test의 타입 검사와 14개 시험, build, build:demo, test:browser, pack --dry-run을 통과했다. 앱은 Firebase와 Django 양쪽 설정으로 build:app을 통과했고 Firebase 앱에서 데모 초기 명부와 안내 문구가 검출되지 않았다.
- tests/firestore.mjs는 Auth·Firestore 에뮬레이터에서 토큰 누락, 미등록 사용자, 클라이언트 직접 읽기 거부, 프로필을 통한 권한 상승 방지, 위원장 해제, 본인 결재 및 중복 결재 거부를 확인했다. 30만 원 상신과 승인 후 동일 참조 10만 원 동시 요청 중 1건만 저장했다. 잔액 20만 원, 초과액 거부, 완납, 예약 소진, 지급·감사 각 2건과 첨부 접근, 헌금, CSV 저장도 확인했다.
- tests/firebase-browser.mjs는 Firebase CLI 14의 로컬 Hosting·Auth·Functions·Firestore 및 Chrome에서 로그인, 재정 권한, 가상 역할 미노출, 지급 대기함, 로그아웃을 확인했다. 설치된 CLI 13.1에서는 Node 22 설정을 읽지 못했다. 로컬 Functions는 설치된 Node 24에서 실행됐다.
- Firebase 독립 모드에서는 위원장 임명을 staff 또는 superuser로 제한하고 지정된 결재선만 처리할 수 있다. 기존 위원장 화면의 권한 버튼은 서버에서 거부될 수 있다. 이메일 프로필 편집은 Auth 로그인 주소를 바꾸지 않는다.
- 실제 Firebase 프로젝트, Node 22 운영 런타임, Django 세션·PostgreSQL, Office 원본 스냅샷, 대형 예산·장기 보관, 백업 복구, 비용 및 대규모 동시 접속은 검증하지 않았다. 실제 송금은 지원하지 않는다. npm 설치 시 루트 의존성 감사에서 높음 4건과 보통 1건이 보고돼 운영 전 검토가 필요하다.

## Cloudflare Workers 데모 경로

공개 주소의 /와 /index.html에서 HTTP 404를 확인했다. wrangler.demo.jsonc와 로컬 Wrangler 4.172.1에서 /와 /approvals/ 탐색은 HTML 200, 진입 JS와 CSS도 각각 올바른 콘텐츠 유형으로 200을 반환했다. 타입 검사와 14개 테스트, build, build:demo, test:browser, pack --dry-run을 통과했다. 2026-12-26 데모 배포 후 공개 주소의 /와 /approvals/에서 Chrome으로 HTTP 200과 ERP 화면 렌더링을 확인했다. 이전 404의 정확한 원인과 자동 재배포는 미검증이다.

## 상단 메뉴 색상 복원

tests/browser.mjs에서 지급 대기함의 헤더, 현재 메뉴와 선택 상자 두 개의 계산된 색상을 데스크톱과 모바일에서 검사한다. test, build, build:demo, build:app, test:browser, pack --dry-run 통과. 공개 데모 재배포 후 Chrome에서 /payments/의 1164px 및 390px 화면을 확인했다. Firebase 로그인 후 화면과 모바일 실기기는 이번에 확인하지 않았다.

## 하나복 시안 기반 재정 화면

로컬 npm.cmd test(타입 검사와 14개 테스트), build, build:demo, build:app, test:browser, pack --dry-run 통과. tests/browser.mjs에서 예산 요약 5개와 가용 예산, 현재 메뉴와 헤더 색상, 김정철 고딕 로드와 명조 전환을 확인했다. Chrome 데모 재정 화면을 320·390·768·1242px에서 검사해 문서 가로 넘침이 없음을 확인했다. 라이브러리 빌드 도중 임시 경로 경고가 나오지만 최종 dist/style.css의 서체 경로 9개가 실제 파일과 일치하고 패키지에도 포함된다. ExcelJS 번들 크기 경고는 남아 있다. 실제 호스트 로그인, 외부 소비 앱과 모바일 실기기는 미검증이며 배포하지 않았다.

## 2026-12-26 공개 데모 확인

1463c3c의 별도 작업 폴더에서 npm ci, test 14건, build, build:demo, test:browser, pack --dry-run 및 Wrangler 배포 사전 검사를 통과했다. 공개 데모에서 Chrome으로 / 경로의 1242px·390px 화면과 /payments/의 390px 화면을 확인했다. HTTP 200, 최신 JS, 김정철 고딕 로드, 가로 넘침 없음과 페이지 예외 없음을 확인했다. 이번 배포는 수동이며 새 GitHub 푸시에 따른 자동 빌드와 배포는 미검증이다.

## 하나복 공식 로고 적용

로컬 `npm.cmd test`(타입 검사와 14개 테스트), `npm.cmd run build`, `npm.cmd run build:demo`, `npm.cmd run build:app`, `npm.cmd run test:browser`, `npm.cmd pack --dry-run` 통과. `tests/browser.mjs`에서 `.hb-brand img` 로고 이미지 로드 완료(`complete && naturalWidth > 0`)를 확인했고, 데스크톱(1280px)과 모바일(390px) 스크린샷으로 상단 헤더 로고 렌더링과 넘침 없음을 확인했다. 실제 Firebase 로그인 화면, 외부 소비 앱, 모바일 실기기와 운영 배포는 미검증이다.

## 지출결의 섹션 열 정렬 개선

로컬 `npm.cmd test`(타입 검사와 14개 테스트), `npm.cmd run build`, `npm.cmd run build:demo`, `npm.cmd run build:app`, `npm.cmd run test:browser`, `npm.cmd pack --dry-run` 통과. `tests/browser.mjs`에서 `.hb-totals`와 두 `.hb-finance` 섹션(예산 관리, 지출결의)의 좌측 위치와 너비 일치를 확인했고, 1440px 전체 페이지 스크린샷으로 상·하단 카드 열 정렬을 확인했다. 실제 Firebase 로그인 화면, 외부 소비 앱, 모바일 실기기와 운영 배포는 미검증이다.

## 브랜드명 변경 및 상단 메뉴 순서 재배치

로컬 `npm.cmd test`(타입 검사와 14개 테스트), `npm.cmd run build`, `npm.cmd run build:demo`, `npm.cmd run build:app`, `npm.cmd run test:browser`, `npm.cmd pack --dry-run` 통과. `tests/browser.mjs`에서 상단 브랜드명(`하나복 행정`)과 메뉴 순서(`전자결재`, `결재함`, `재정 ERP`, `지급 대기함`) 및 모바일 가로 넘침 부재를 확인했다. 실제 Firebase 로그인 화면, 외부 소비 앱, 모바일 실기기와 운영 배포는 미검증이다.

## 2026-12-29 · ERP 웹 패키지 자동 출시

- 기존 업무 기능을 호스트 포트로 제공한다. 새누리3의 인증·권한·DB를 사용하며 제품에서 DB를 이관하거나 배포하지 않는다.
- CI와 안정 태그 출시, 계약 대조, 소비자용 패키지 생성과 호스트 알림을 추가했다. 배포본에는 dist와 소비자용 메타데이터 및 문서만 담는다.
- 로컬에서 npm test 14건, 자동화 테스트 8건, 타입 계약 검사, 라이브러리와 데모 빌드, 미리보기 패키지 생성을 확인했다. ERP 브라우저 시험도 통과했다.
- 원격 태그 게시, GitHub App 알림, 실데이터 연동은 시험하지 않았다.

## H-02 · 2027-01-02

- 합성 지출 20만 원과 15만 원을 합산하고 저장한 초안 금액·ID를 확인한다. 누락, 잘못된 구분자, 합계 불일치, 범위 초과를 거절한다.
- 지급과 상신은 기존 지출만 대상으로 한다. 중복 참조와 반복 상신을 거부하고, 결재 ID가 없으면 성공 처리하지 않는다. 이전 호스트의 빈 응답은 같은 지출을 다시 조회해 확인한다.
- `tests/flow.test.ts`와 기존 계약 테스트 16건 통과. 라이브러리·데모 빌드, 패키지 사전 검사, 브라우저에서 20,000원과 3만원의 합산·상신·지급 대기 확인을 통과했다. 운영 Firebase, 실제 상신·지급은 검증 대상에서 제외했다. OS 미지원 경로는 OS 로컬 브랜치에서 별도 검증한다.

## H-04A · 2027-01-02

- [합성 예산](CHURCH_FINANCE_REVIEW.md) · 수입 E열 8만 원과 지출 F열 53만 원, 상세 61만 원, 차액 −45만 원. 원본 소계 누락과 비교 차이를 표시하며 차이가 남은 예산안은 확정할 수 없다. 같은 연도·파일의 중복 업로드와 동일 이관 기록의 중복 초안 저장을 차단했다.
- [결재·지급](../src/paymentReview.ts) · 최종 결재자의 실제 승인 시각을 한국 날짜로 환산한다. 부서는 연결된 지출의 부서명을 사용한다. 모의 호스트에서 필터 적용 후 건수와 잔액을 계산하고 25건씩 표시한다. 지급한 지출 ID, 참조번호, 금액, 수단과 일자를 대조했다. 지급일은 승인일 이상으로 시험했다.
- [정기 지출](../functions/recurring.ts) · 시작일을 기준으로 매주·매월·분기·매년 예약한다. 해당 날짜가 없는 달은 말일로 조정하고 다음 회차는 원래 일자를 기준으로 계산한다. 종료일을 포함한다. 시작일이 없는 기존 월간 자료는 월별 한 건만 허용한다. 예정 건 생성은 결재나 송금을 실행하지 않는다.
- [회귀 시험](../tests/flow.test.ts) · H-02 포함 22건 통과, 실패·건너뜀 0건. 타입 검사, 라이브러리·데모 빌드, 패키지 사전 검사와 [브라우저 시나리오](../tests/browser.mjs) 통과. 데모 번들 크기 경고가 남았다. 권한과 동시 요청은 합성 역할·독립 메모리 저장소에서 검증했다.
- [호스트 협의](HANABOK_API_CONTRACTS.md) · 승인 시각 원천·시간대, 부서 식별자와 조회 범위, 수단 코드·지급일·이력 필드, 지급 성공 응답 키, 정기 주기·비활성 값과 동시성 보장은 미확정이다. 실서버·운영 Firebase, 실제 자료와 원본 양식, 운영 교회 간 격리·분산 트랜잭션은 검증하지 않았다.

## H-04B · 2027-01-02

[합성 XLSX 시험](../tests/flow.test.ts)은 2027년과 2029년 편성을 독립 실행했다. 열 순서는 전전년 결산, 전년 예산, 전년 결산예상, 당년 예산안이다. 단위는 원이다.

| 구분 | 결산 | 예산 | 결산예상 | 예산안 |
|---|---:|---:|---:|---:|
| 수입 8행 | 8,000 | 16,000 | 24,000 | 80,000 |
| 지출 53행 | 53,000 | 106,000 | 159,000 | 530,000 |
| 상세 합 | 61,000 | 122,000 | 183,000 | 610,000 |
| 수지 차액 | -45,000 | -90,000 | -135,000 | -450,000 |
| 원본 대비 차이 | 0 | 0 | 0 | 0 |

- 9시트의 대조 80행 × 4열 × 2회기, 총 640개 차이가 모두 0원이다. 총괄 11·12·18·56·64·72·73행과 해당 상세 합계를 확인했다. 미입력과 0원, 음수, 수식 결과 누락, 잘못된 단위, 중복 행, 누락 시트, 사용자 열·집계 설정을 시험했다.
- 초안 610,000원 → 조정·확정 612,000원 → 추경 615,000원. 조직·비목을 바꿔 복사한 뒤 원래 확정본과 집행 원장이 유지됐다. 미지급 예약, 집행액 미달, 부분 실패, 구버전 저장·복사, 이중 이관·확정과 지급 재시도를 검증했다.
- 교회별 모의 호스트가 사용자와 권한을 결정한다. 조회·편집·확정, 다른 교회와 회기, 템플릿 격리, 동일 프로세스의 동시 요청을 확인했다. 운영에는 교회·회기별 권한 재검사와 파일·확정 버전·지급 요청의 고유 제약, 원장과 이력의 원자적 저장이 필요하다.
- 기존 22건과 H-04B 8건 통과, 실패·건너뜀 0건. 타입 검사, 라이브러리·데모 빌드, 패키지 사전 검사와 [브라우저 시험](../tests/browser.mjs) 통과. 합성 2029년 파일 선택 → 미리보기 → 초안 저장·재조회 → 확정 → 2030년 복사 → 2029년 확정본 재조회를 확인했다.

### OS H-02 a21b95b 대조 · 운영 합의 전

| 항목 | 확인한 동작 | 남은 합의 |
|---|---|---|
| 승인·부서 | OS의 APPROVED, approvedAt, departmentId를 [ERP](../src/paymentReview.ts)에서 한국 날짜와 부서 키로 변환해 시험했다. | 최종 승인 시각의 보장, 목록 노출·부서 범위와 서버 필터 |
| 지급 수단·일자 | ERP 모의 method와 paid_date를 검증한다. OS paidAt은 처리 시각이다. | 수단 코드표, 업무상 지급일 및 이력 저장 필드 |
| 결과 | OS 전액 확인 응답은 expense, 실패는 HTTP 오류, 일부 어댑터 경로는 UNSUPPORTED다. ERP는 지출·금액·참조번호를 확인할 수 없는 응답을 성공 처리하지 않는다. | 부분 지급 지원과 공통 성공·실패·미지원 형식 |
| 식별자 | OS 내부 paid_지출ID 기록과 ERP 모의 reference를 확인했다. | 별도 지급 ID, 중복 요청 키의 범위·재시도 응답 |

운영 Firebase, 실제 지급·결재, 외부 서버 연동과 분산 환경은 시험하지 않았다. [남은 범위](../todo/Hanabok_ERP_Church_Finance_Plan_v1.0.md) 참조.

## H-04C · 2027-01-02

[합성 시험](../tests/offerings.test.ts)에서 각 사례마다 독립 원장을 만들었다.

| 사례 | 확인 결과 |
|---|---|
| 01 수납·배분 | 300,000원 1건을 십일조 200,000원과 선교 100,000원으로 배분했다. 미배분 0원 |
| 02 무명 | 500,000원에서 100,000원을 분리한 후 원수납·기금 합계 각각 500,000원 |
| 03 입금자 | 동명이인·가족 명의 확인 대기, 선택 연결·보류·재연결 이력 유지 |
| 04 반복 | 4주 각 100,000원, 4건 400,000원 보존 |
| 05 이관 | 실제 합성 XLSX 동시 이관 1회 성공, 재이관 추가 0건. 다른 거래 ID는 후보로 유지 |
| 06 반환 | 300,000원 중 미배분 20,000원과 배분 30,000원을 반환해 순수납 250,000원. 남은 전액 취소와 발급분 정정 대기 확인 |
| 07 중복 | 초과 배분·초과 반환 거부, 동시 반환 1건만 반영 |
| 08 보류 | 미확인 수납은 마감 합계에 포함하고 개인 발급 제외. 기타수입은 배분 단위로 제외 |
| 09 대사 | 사유 누락 및 현금·계좌 불일치 마감 차단 |
| 10 권한 | 합성 교회 A·B 격리, 직접 요청 권한 검사, 입금자·외부 거래 번호·교인 표시 최소화 |
| 11 정정 | 300,000원 마감본 보존, 정정 사유 기록 후 250,000원 재마감 |
| 12 예산 | H-04B 확정 수입 비목·보고서·지정기금에 동일한 순액 250,000원 대조, 중복 차이 0원. 집행 원본 유지 |

- 가상 계정 3은 입력, 4는 마감, 5는 조회, 6은 기부자 수정·반환 포함 전체 권한을 부여했다. 7은 관리자 직책만으로 주간 원장을 볼 수 없다. 입금자명과 거래 키는 원장 내부에서 대조하며 화면과 미리보기의 표시값을 가린다.
- 기존 30건과 신규 16건 통과, 실패·건너뜀 0건. 타입 검사·라이브러리와 데모 빌드·패키지 사전 검사 통과. [Chrome 시험](../tests/browser.mjs)에서 무권한 입력 제어, 조회 전용 계정의 마감본 열람·정정 제한과 수납 → 배분 → 기부자 확인 → 재조회 → 부분 반환 → 금액 차단 → 마감을 확인했다.
- 로컬 모의 호스트만 검증했다. [운영 인수 범위](MIGRATION_INVENTORY.md)와 [후속 영수증 계획](../todo/Hanabok_ERP_Church_Finance_Plan_v1.0.md)을 참조한다.

## H-04D · 2027-01-02

[합성 원장 독립 시험](../tests/receipts.test.ts)에서 연간 금액, 권한, 중복 및 결과 대조를 확인했다.

| 사례 | 검증 결과 |
|---|---|
| 01~02 연간 | 순수납 6,580,000원에서 참가비 100,000원 제외, 대상 6,480,000원. 유효 2,000,000원일 때 잔액 4,480,000원, 처리 중 480,000원 반영 후 4,000,000원 |
| 03~04 분할·반환 | 200,000원과 100,000원 배분 합계 300,000원. 별도 사례에서 50,000원 반환 후 정정 확인 시 유효 250,000원, 취소 확인 시 0원. 원본 보존 |
| 05~07 기부자 | 무명 500,000원 중 100,000원만 확인. 동명이인·가족 미연결, 신청 철회 후 원장·발급 이력 유지 |
| 08~09 중복 | 동시 승인 1건만 반영. 같은 결과 재입력 시 추가 0건 |
| 10 일괄 | 성공 7건·실패 2건·미확인 1건. 실패 2건만 재승인. 미확인 1건은 증빙에 따른 수동 대조 전까지 처리 중 유지 |
| 11~12 이전 이력 | 종이·전자 중복과 초과 발급 차단, 테스트용 사본 금액 증가 0원 |
| 13~15 보호 | 타 교회·본인 외·관리자 접근 차단. 원장 변경 후 재검토, 거래 키 누락·불명확한 응답에서 성공 처리 차단 |
| 16~19 경계 | 자격·양식·외부번호·결과액 오류, 미제출 묶음 무효화, 명의 변경·전액 반환, 단체 간 배정 검증 |

기존 46건과 신규 19건 통과, 실패·건너뜀 0건. TypeScript, 라이브러리·데모 빌드와 패키지 사전 검사 통과. [Chrome](../tests/browser.mjs)에서 헌금 원장부터 판정·본인 신청·승인·파일 다운로드와 재읽기·모의 결과 대조·정정·취소·본인 조회 및 390px 화면 폭을 확인했다. ExcelJS 청크는 939,996바이트로 기존 경고가 유지된다.

[모의 호스트 범위와 공식 자료](MIGRATION_INVENTORY.md)를 참조한다. 실발급·세무 제출, 운영 인증·영속 저장 및 분산 환경은 검증하지 않았다.
