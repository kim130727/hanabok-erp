# 하나복 전자결재 & ERP v0.1.0

[기술 문서](docs/README.md) · [향후 개발](todo/README.md)

React 18과 TypeScript로 구성한 독립 패키지 및 정적 데모. 원본 구현과의 대응은 [이관 목록](docs/MIGRATION_INVENTORY.md)과 [기능 검증표](docs/FEATURE_PARITY.md)에 기록한다.

## 로컬 실행

Node 20.11 및 npm 10에서 검증했다. PowerShell에서 다음 명령을 실행한다.

~~~powershell
npm.cmd ci
npm.cmd run dev
~~~

화면에 표시된 로컬 주소로 접속한다. 데모는 탭 메모리에서 동작한다. 새로고침하면 사용자, 문서, 첨부, 재정 기록이 초기화된다. 실제 회원 정보나 운영 문서를 입력하지 않는다.

1. 기본 재정 담당자로 지급 대기함을 연다. 지출 31번과 결재 77번이 연결되어 있다. 100000원을 확인하면 200000원이 남고, 나머지 금액을 확인하면 대기함이 비고 이력이 두 건으로 늘어난다.
2. 교육부 기안자로 전환한다. 전자결재의 새 지출결의서 또는 재정 ERP의 지출 초안 작성에서 같은 양식을 사용한다. 과목과 금액을 입력하고 초안을 만든 뒤 결재선을 선택해 상신한다.
3. 협의 위원, 1차 결재자, 최종 결재자, 수신 위원 순으로 역할을 바꾼다. 결재함에서 순서와 상태를 확인한다. 반려하면 기안자가 회수 후 재상신할 수 있다. 금액을 바꿀 때는 새 지출을 작성한다. 일반 기안 본문은 지급 자료가 되지 않는다.
4. 재정 담당자 또는 관리자로 예산을 편성하고 헌금, 회계, 은행 대사를 시험한다. Excel 또는 UTF-8 CSV 첫 행에 방향, 분류, 항목, 금액, 산정 근거를 사용한다. 수식은 실행하지 않는다. 오류를 검토하고 초안을 저장한 뒤 확정한다.

## 검증과 빌드

~~~powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run build:demo
npm.cmd run test:browser
npm.cmd pack --dry-run
npm.cmd pack
~~~

브라우저 테스트는 설치된 Chrome과 127.0.0.1의 4197 포트를 사용하고 종료 시 닫는다. Edge 사용 시 환경 변수 BROWSER_CHANNEL을 msedge로 설정한다. Cloudflare Pages 정적 빌드 명령은 npm run build:demo, 출력은 dist-demo이다. 하위 경로도 index.html로 연결하는 SPA 구성을 사용한다. 계정 정보는 포함하지 않는다. 파일을 직접 더블클릭하지 말고 로컬 HTTP 또는 HTTPS에서 실행한다.

## 호스트 통합

npm 패키지에는 dist의 ES 모듈, 타입과 스타일을 포함한다. React와 React DOM은 호스트의 18.3 버전을 공유한다. 호스트 앱에서 @hanabok/erp/style.css를 한 번 불러온다. Tailwind 기본 스타일과 테마 변수가 전역에 적용되므로 호스트 CSS와 대조한다.

~~~tsx
import { ErpWorkspace, apiRequest, connectHost, hostReportUrl } from "@hanabok/erp"
import "@hanabok/erp/style.css"

export async function openErp() {
  const session = await connectHost()
  if (!session.authenticated) throw Error("로그인이 필요합니다.")
  return <ErpWorkspace apiRequest={apiRequest} reportUrl={hostReportUrl} />
}
~~~

- 같은 출처의 Django 세션과 CSRF를 사용한다. 권한은 서버가 다시 검사한다. Mock으로 자동 전환하지 않는다.
- workspace(apiRequest)는 사용자 검색, 결재 현황, 문서 및 작성 양식 상신, 결재 처리, 스냅샷 조회를 제공한다. ApprovalSubmitModal에는 apiRequest를 전달한다.
- Portal은 페이지당 하나의 어댑터를 사용한다. 렌더링 전에 configurePortal(adapter, navigate)를 설정한다. 원본 React의 gateway는 /api/eapproval/ 연산을 전제로 하며 기존 Django의 HTML 경로와 별도다. 호스트에 이 규격이 없다면 기존 Django 화면을 유지하고 Operation을 구현한 뒤 전환한다.
- PaymentQueue에는 PaymentsPort를 주입한다. hostPayments의 대기함 GET은 제안 단계다. 실제 지급 POST를 실행하기 전에 호스트가 목록, 권한, 중복 처리, 잠금과 감사 이력을 검증해야 한다. 실서버 연결이나 배포를 수행하지 않았다.

이관 당시 자료 · [공통 연동 규격](docs/archive/HANABOK_API_CONTRACTS.md) · [인수 지침](docs/archive/HANABOK_ERP_HANDOVER.md) · [버전 정책](docs/archive/HANABOK_VERSION_POLICY.md)

## 독립 웹앱

[Firebase 로컬 실행과 Django 전환](adapters/README.md)을 참고한다. `build:app`은 Firebase를 기본으로 사용하며 기존 `build:demo`는 오프라인 시연용이다.

## Cloudflare Workers 데모

합성 데이터 미리보기용 `wrangler.demo.jsonc`는 `dist-demo/index.html`을 첫 화면과 하위 경로 탐색에 사용한다. `npm run build`로 생성하는 `dist`에는 HTML이 없다. Firebase 앱 `dist-app`은 별도다.

- 저장소 루트에서 빌드 명령은 `npm run build:demo`이다.
- 로컬 확인은 `npx wrangler dev --local --config wrangler.demo.jsonc`로 실행한다.
- 별도 승인 후 Workers Builds의 배포 명령은 `npx wrangler deploy --config wrangler.demo.jsonc`이다. 대상 Worker 이름은 `hanabok-erp`이다. 별도 설정 파일이므로 명령에 `--config`를 포함한다.
- 404가 지속되면 활성 버전의 빌드 로그에서 정적 자산 업로드와 대상 Worker를 확인하고 workers.dev 주소가 활성화되어 있는지 점검한다.

## 새누리3 웹 패키지 출시

공용 업무 포털에서는 `hanabok-os`가 인증과 데이터 연결을 담당한다. ERP는 호스트가 제공한 포트로 기능을 실행한다. 독립 실행용 설정, 데모, 개발 의존성과 Firebase SDK는 출시 패키지에 포함하지 않는다.

- PR과 main에서는 계약 호환성, 테스트, 빌드와 배포 파일 목록을 검사한다.
- 버전을 0.1.0보다 높이고 잠금 파일과 일치시킨 뒤 main에 포함된 커밋에 동일한 안정 태그를 지정한다. 예를 들어 0.1.1에는 `v0.1.1`을 사용한다.
- 태그 검사 후 GitHub Release에 tgz와 `release-manifest.json`을 게시한다. 알림에는 호스트 저장소로 범위를 제한한 GitHub App의 `HANABOK_APP_ID` 변수와 `HANABOK_APP_PRIVATE_KEY` 비밀값이 필요하다. 알림만 실패하면 해당 작업만 재실행한다. 기존 출시 파일은 덮어쓰지 않는다.

독립 ERP의 Firebase 앱과 Functions는 별도 소스에 남는다. 이 출시 과정에서 배포하지 않는다.
