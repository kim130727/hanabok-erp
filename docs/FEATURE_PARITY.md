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
|승인일·부서 필터 및 수단·지급일 입력|후속 기획|계약 확장 대기|미구현|승인일 원천과 필터·이력 응답 규격 확정 필요|
|동시 지급·감사·DB 잠금|test_pg_concurrency.py, services.py|Django 유지|호스트 연동 필요|메모리 시험으로 DB 동시성을 보증하지 않음|

## 정기지출·헌금·회계

|기능|원본|이관 위치|상태|검증과 남은 범위|
|---|---|---|---|---|
|정기 계약 목록·예정 건 생성|api_recurring_expenses, generate_recurring_occurrence|ErpWorkspace, Tools, ledger|부분 이관|U, 월간 등록과 중복 차단. 기타 주기·종료일 입력 추가 필요|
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

## 2027-01-02 · 교회 예산·재정 범용화 검토

- [검토서](CHURCH_FINANCE_REVIEW.md)에 예산 양식 9개 시트, 오직재정 공개 도움말, 현재 ERP 화면의 차이와 시범 검증 기준을 정리했다. 기능·의존성·계약 변경은 없다.
- 기존 npm.cmd test, run build, run build:demo, run test:browser, pack --dry-run은 성공했다. 데모 번들 크기 경고가 있었다. 원본 호스트 경로가 없어 원본 지침과 구현은 확인하지 못했다. 실제 양식의 호스트 가져오기와 오직 전표 연동은 미검증이다.
- 추가 검토에서 demo와 functions의 parseSheet를 각각 실행했다. 상세 61개에 각 1만 원을 입력한 메모리 사본에서 후보 138행, 수입·지출 각 0원으로 양식 호환 실패를 확인했다. 운영 호스트와 버전 변경 시 잔액 승계는 미검증이다. 상세 원인과 권한·보고서 점검 항목은 위 검토서에 기록했다.
