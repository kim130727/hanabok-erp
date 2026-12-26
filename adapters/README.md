# Firebase 단독 실행과 Django 전환

## 실행 경로

- `npm.cmd run dev`와 `npm.cmd run build:demo`는 합성 데이터 전용이다.
- `npm.cmd run build:app`은 `adapters/main.tsx`에서 시작한다. 기본 Firebase 모드에서는 동일 출처의 Hosting이 /api/**를 hanabokApi로 보낸다. Firebase 웹 설정은 Hosting의 /__/firebase/init.json 또는 VITE_FIREBASE_PROJECT_ID와 VITE_FIREBASE_API_KEY로 제공한다. 클라이언트에 서비스 계정이나 비밀값을 넣지 않는다.
- `npm.cmd run build`는 기존 UI 패키지만 만든다. Functions 서버는 `npm.cmd run build:functions`에서 공통 업무 로직을 functions/domain.mjs로 묶는다. demo 폴더를 참조하지 않는다.

## 로컬 검증

Node 22 이상, Java와 Firebase CLI가 필요하다. PowerShell에서 프로젝트 루트를 기준으로 실행한다. 설치된 CLI가 Node 22를 지원하지 않으면 아래처럼 CLI 14를 지정한다.

~~~powershell
npm.cmd ci
npm.cmd ci --prefix functions
npm.cmd exec --yes --package=firebase-tools@14 -- npm run test:firestore
$env:VITE_BACKEND_MODE = "firebase"
$env:VITE_FIREBASE_EMULATOR = "true"
npm.cmd run build:app
npm.cmd run build:functions
npm.cmd exec --yes --package=firebase-tools@14 -- firebase emulators:exec --only firestore,auth,functions,hosting --project demo-hanabok "node tests/firebase-browser.mjs"
~~~

브라우저 시험은 로컬 에뮬레이터에 일회용 계정을 생성한다. 직접 화면을 확인하려면 위 마지막 명령 대신 `firebase.cmd emulators:start --only firestore,auth,functions,hosting --project demo-hanabok`을 사용한다. firebase.json에서 로컬 UI를 켜고 Auth에서 이메일 계정을 만든 뒤 Firestore에 아래 문서를 등록한다. 에뮬레이터용 빌드는 localhost와 127.0.0.1에서만 열린다. 운영용 빌드에는 VITE_FIREBASE_EMULATOR 변수를 제거한다.

## 신뢰 경계와 데이터

한 설치당 전용 Firebase 프로젝트를 가정한다. firestore.rules는 전체 클라이언트 읽기와 쓰기를 거부하므로 다른 서비스와 공유하는 DB에 일괄 적용하면 안 된다. 이메일과 비밀번호는 Firebase Authentication에서 관리한다. 서버는 매 요청의 ID 토큰과 계정 상태를 확인하고 트랜잭션 안에서 users/{Auth UID}를 읽는다.

- 관리자가 등록하는 필수 필드는 고유 양의 정수 id, 문자열 name, 불리언 active다. 사용자 ID는 퇴직 후에도 재사용하지 않는다. 선택 필드는 username, department, chair, staff, superuser, finance다. 권한 플래그는 true일 때만 유효하다. profile은 표시용이다.
- 기안자, 위원장(chair), 재정 담당자(finance)를 각각 등록한다. 위원장 지정은 staff 또는 superuser만 가능하다. 기안자는 자기 결재선에서 승인할 수 없다. 재정 담당자가 예산 초안을 만들고 확정한 뒤 지출을 신청한다.
- approvals와 expenses는 별도 ID를 사용한다. 상신 시 budgets에 예약하고 반려·회수 시 해제한다. 지급은 완료 문서와 연결 지출, 예산, paymentReferences의 참조번호를 검사한다. payments, 예산 집행, 잔액, 참조번호와 audit가 함께 커밋된다. 실제 송금은 수행하지 않는다.
- uploads의 첨부는 5MiB 한도와 조각 순서, 소유자 및 결재 열람 권한을 검사한다. 파일 검역과 미연결 조각의 보관·폐기 정책은 별도 과제다.
- 현재 소규모 설치용이다. 사용자·문서 목록과 일부 변경 요청이 관련 컬렉션 전체를 읽고 숫자 ID 할당이 한 문서에 집중된다. 예산 한 버전과 가져오기 배치 각각이 단일 문서이므로 대형 파일은 분할 저장이 필요하다. 운영 전 부하·비용·백업 복구·감사 보존 검증이 남아 있다.

## Django와 PostgreSQL로 전환할 때

VITE_BACKEND_MODE=django로 build:app을 실행하면 src/host.ts의 동일 출처 세션, CSRF, 결재 게이트웨이, 지급 포트를 사용한다. Django가 로그인 경로와 /api/v1/me/, /api/eapproval/*, /api/v1/erp/*를 제공해야 한다. 지급 대기함, 열람 표시와 이력은 호스트 지원 여부를 확인한다. Office 원본과 제출물 스냅샷은 Firebase ERP 서버에서 제공하지 않는다.

판단 기준은 교차 집계 비용, 참조 무결성, 동시 쓰기 충돌이다. 분석만 필요하면 읽기 전용 집계부터 분리한다. 원장을 이전할 때에는 쓰기를 중지하고 UID와 정수 PK 매핑, 결재-지출 연결, 첨부, 지급 참조번호, 잔액과 감사 합계를 대조한다. PostgreSQL의 외래 키, 참조번호 유일성, 트랜잭션 및 동시 지급 시험을 통과한 후 쓰기 호스트를 하나로 전환한다. 현재 이중 쓰기, 자동 장애 전환, DB 이전은 수행하지 않는다.
