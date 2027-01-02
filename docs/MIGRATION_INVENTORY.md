# 하나복 ERP v0.1.0 이관 목록

원본 C:/projects/saenuree3 읽기 전용. 소스·템플릿·테스트·정적 참조 중심 목록. 백엔드 재현은 데모 범위이며 Python 원본은 모두 호스트에 남긴다. 아래 docs 경로는 이관 당시의 원본 경로다. 현행 문서는 [기술 문서 목록](README.md), 초기 설계는 [이관 자료](archive/README.md)와 saenuree3의 docs에서 확인한다. Git, 비밀값, DB, 업로드, 캐시, 배포 설정, 빌드 결과 및 타 제품 런타임 제외.

|원본|분류|대상 또는 근거|
|---|---|---|
|AGENTS.md|참고용 문서|기존 docs 및 원본 참조|
|backend/approvals/__init__.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/admin.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/apps.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/forms.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/migrations/0001_initial.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/migrations/0002_alter_documentline_options.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/migrations/__init__.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/models.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/notify.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/permissions.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/selectors.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/services.py|Mock API로 대체|demo (실처리는 호스트)|
|backend/approvals/templates/approvals/profile_list.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/approvals/tests.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/urls.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/approvals/views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/__init__.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/admin.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/apps.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/importers.py|Mock API로 대체|demo (실처리는 호스트)|
|backend/erp/migrations/0001_initial.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/migrations/0002_account_donation_donationallocation_journalentry_and_more.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/migrations/__init__.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/models.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/permissions.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/services.py|Mock API로 대체|demo (실처리는 호스트)|
|backend/erp/test_pg_concurrency.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/tests.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/urls.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/erp/views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/static/css/app.css|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/static/css/base.css|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/static/css/doc_create.css|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/static/img/auth_top.png|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/static/img/auth_top1.png|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/static/img/auth_top1_removebg.png|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/static/js/base.js|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/static/js/doc_create.js|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/accounts/login.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/accounts/password_change_done.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/accounts/password_change_form.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/accounts/profile_detail.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/accounts/profile_edit.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/accounts/signup.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/approvals/admin_chair.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/approvals/doc_create.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/approvals/doc_detail.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/approvals/doc_list.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/approvals/doc_redraft.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/approvals/home.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/approvals/profile_list.html|공통 컴포넌트로 분리|src/eapproval (동작 대조)|
|backend/templates/base.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/partials/messages.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/templates/partials/navbar.html|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/__init__.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/admin.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/analytics_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/api_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/approval_bridge.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/approval_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/apps.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/bulletin_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/cors_middleware.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/home_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/management/commands/sync_social_feeds.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/mcp_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/meeting_adapter.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/meeting_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/migrations/0001_initial.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/migrations/0002_documenttemplate_templateversion_documentsubmission.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/migrations/0003_sermon_worshipservice.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/migrations/0004_homepagesection_meetingroom_meeting_notification_and_more.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/migrations/0005_database_storage.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/migrations/__init__.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/models.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/onlyoffice_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/permissions.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/pii_masker.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/services.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/social_sync.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/storage/__init__.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/storage/b2.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/storage/base.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/storage/database.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/storage/factory.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/storage/google_drive.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/storage/local.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/template_engine.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/template_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/test_database_config.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/test_hanabok_contracts.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/tests.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/urls.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|backend/workspace/worship_views.py|Django 호스트에서 유지|서버·권한·회귀 시험|
|contracts/v1/demo.ts|원본 그대로 복사|contracts/v1/demo.ts|
|contracts/v1/ports.ts|원본 그대로 복사|contracts/v1/ports.ts|
|contracts/v1/routes.json|원본 그대로 복사|contracts/v1/routes.json|
|contracts/v1/tsconfig.json|원본 그대로 복사|contracts/v1/tsconfig.json|
|docs/ARCHITECTURE.md|참고용 문서|기존 docs 및 원본 참조|
|docs/CHURCH_COMMUNITY.md|참고용 문서|기존 docs 및 원본 참조|
|docs/CHURCH_DESIGN.md|참고용 문서|기존 docs 및 원본 참조|
|docs/CHURCH_ERP_CHMS_PLAN.md|참고용 문서|기존 docs 및 원본 참조|
|docs/CHURCH_HOME_CMS.md|참고용 문서|기존 docs 및 원본 참조|
|docs/CLOUDFLARE_DEPLOY.md|참고용 문서|기존 docs 및 원본 참조|
|docs/COST_ESTIMATE.md|참고용 문서|기존 docs 및 원본 참조|
|docs/Church Dev Studio 통합 기획서.md|참고용 문서|기존 docs 및 원본 참조|
|docs/DATABASE_SCHEMA.md|참고용 문서|기존 docs 및 원본 참조|
|docs/DECISIONS.md|참고용 문서|기존 docs 및 원본 참조|
|docs/DEPLOYMENT.md|참고용 문서|기존 docs 및 원본 참조|
|docs/DEV_STUDIO.md|참고용 문서|기존 docs 및 원본 참조|
|docs/EAPPROVAL_INTEGRATION.md|참고용 문서|기존 docs 및 원본 참조|
|docs/ELECTRONIC_BULLETIN.md|참고용 문서|기존 docs 및 원본 참조|
|docs/GOOGLE_DRIVE_INTEGRATION.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_API_CONTRACTS.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_ARCHITECTURE.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_ERP_HANDOVER.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_HOST_HANDOVER.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_MEMBERS_HANDOVER.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_OFFICE_HANDOVER.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_PLAN.md|참고용 문서|기존 docs 및 원본 참조|
|docs/HANABOK_VERSION_POLICY.md|참고용 문서|기존 docs 및 원본 참조|
|docs/MCP_ARCHITECTURE.md|참고용 문서|기존 docs 및 원본 참조|
|docs/MEETING_INTEGRATION.md|참고용 문서|기존 docs 및 원본 참조|
|docs/NOTIFICATION_SYSTEM.md|참고용 문서|기존 docs 및 원본 참조|
|docs/OFFICE_ADAPTER.md|참고용 문서|기존 docs 및 원본 참조|
|docs/OPEN_SOURCE_REFERENCES.md|참고용 문서|기존 docs 및 원본 참조|
|docs/OPERATIONS_MANUAL.md|참고용 문서|기존 docs 및 원본 참조|
|docs/PROJECT_VISION.md|참고용 문서|기존 docs 및 원본 참조|
|docs/PUBLIC_CONTENT_POLICY.md|참고용 문서|기존 docs 및 원본 참조|
|docs/REQUIREMENTS.md|참고용 문서|기존 docs 및 원본 참조|
|docs/ROADMAP.md|참고용 문서|기존 docs 및 원본 참조|
|docs/SECURITY.md|참고용 문서|기존 docs 및 원본 참조|
|docs/SOCIAL_INTEGRATION.md|참고용 문서|기존 docs 및 원본 참조|
|docs/STORAGE_ADAPTER.md|참고용 문서|기존 docs 및 원본 참조|
|docs/TEMPLATE_SYSTEM.md|참고용 문서|기존 docs 및 원본 참조|
|docs/TEST_PLAN.md|참고용 문서|기존 docs 및 원본 참조|
|docs/UI_UX_GUIDELINES.md|참고용 문서|기존 docs 및 원본 참조|
|docs/WORSHIP_STUDIO.md|참고용 문서|기존 docs 및 원본 참조|
|docs/genoffice_betteroffice_기능비교 명세.md|참고용 문서|기존 docs 및 원본 참조|
|frontend/package-lock.json|이관 제외|필요 의존성만 별도 설정|
|frontend/package.json|이관 제외|필요 의존성만 별도 설정|
|frontend/src/App.tsx|공통 컴포넌트로 분리|src/components/ApprovalListCard.tsx, ApprovalDashboard.tsx, demo/main.tsx|
|frontend/src/adapters/office/commandAdapter.ts|이관 제외|제품 범위 외|
|frontend/src/adapters/office/rhwpAdapter.ts|이관 제외|제품 범위 외|
|frontend/src/adapters/office/ribbonCommands.ts|이관 제외|제품 범위 외|
|frontend/src/adapters/office/storage.ts|이관 제외|제품 범위 외|
|frontend/src/adapters/office/templateBinder.ts|이관 제외|제품 범위 외|
|frontend/src/adapters/office/types.ts|이관 제외|제품 범위 외|
|frontend/src/api/client.ts|API Adapter로 대체|src/host.ts, src/workspace.ts (결재 관련 메서드 추출)|
|frontend/src/components/ApprovalSubmitModal.tsx|복사 후 독립 프로젝트에 맞게 수정|src/components/ApprovalSubmitModal.tsx|
|frontend/src/components/BulletinCmsWorkspace.tsx|이관 제외|제품 범위 외|
|frontend/src/components/ChurchDataWorkspace.tsx|이관 제외|제품 범위 외|
|frontend/src/components/ConnectionError.tsx|이관 제외|제품 범위 외|
|frontend/src/components/DocxEditorPanel.tsx|이관 제외|제품 범위 외|
|frontend/src/components/HtmlMarkdownEditorPanel.tsx|이관 제외|제품 범위 외|
|frontend/src/components/HwpEditorPanel.tsx|이관 제외|제품 범위 외|
|frontend/src/components/LoginView.tsx|이관 제외|제품 범위 외|
|frontend/src/components/MeetingWorkspace.tsx|이관 제외|제품 범위 외|
|frontend/src/components/OfficeRibbon.tsx|이관 제외|제품 범위 외|
|frontend/src/components/OnlyOfficePanel.tsx|이관 제외|제품 범위 외|
|frontend/src/components/PdfPreviewPanel.tsx|이관 제외|제품 범위 외|
|frontend/src/components/PptxEditorPanel.tsx|이관 제외|제품 범위 외|
|frontend/src/components/PublicChurchHome.tsx|이관 제외|제품 범위 외|
|frontend/src/components/SpreadsheetPanel.tsx|이관 제외|제품 범위 외|
|frontend/src/components/TemplatesWorkspace.tsx|API Adapter로 대체|제출물 상신은 ApprovalSubmitModal, 양식 편집은 호스트|
|frontend/src/components/WorshipStudioWorkspace.tsx|이관 제외|제품 범위 외|
|frontend/src/components/useOfficeFile.ts|이관 제외|제품 범위 외|
|frontend/src/devstudio/DevStudio.tsx|이관 제외|제품 범위 외|
|frontend/src/devstudio/task.ts|이관 제외|제품 범위 외|
|frontend/src/eapproval/Documents.tsx|복사 후 독립 프로젝트에 맞게 수정|src/eapproval/Documents.tsx|
|frontend/src/eapproval/Members.tsx|복사 후 독립 프로젝트에 맞게 수정|src/eapproval/Members.tsx|
|frontend/src/eapproval/Portal.tsx|복사 후 독립 프로젝트에 맞게 수정|src/eapproval/Portal.tsx|
|frontend/src/eapproval/api.ts|복사 후 독립 프로젝트에 맞게 수정|src/eapproval/api.ts|
|frontend/src/eapproval/common.tsx|원본 그대로 복사|src/eapproval/common.tsx|
|frontend/src/features/erp/ErpWorkspace.tsx|복사 후 독립 프로젝트에 맞게 수정|src/features/erp/ErpWorkspace.tsx|
|frontend/src/features/members/MembersWorkspace.tsx|이관 제외|제품 범위 외|
|frontend/src/index.css|공통 컴포넌트로 분리|src/index.css 공통 테마·결재 규칙|
|frontend/src/main.tsx|이관 제외|제품 범위 외|
|frontend/src/types/workspace.ts|공통 컴포넌트로 분리|src/workspace.ts ApprovalSummaryItem|
|frontend/src/vite-env.d.ts|이관 제외|제품 범위 외|
|frontend/tests/devstudio.test.mjs|이관 제외|제품 범위 외|
|frontend/tests/django.test.mjs|Django 호스트에서 유지|라우팅 회귀 시험|
|frontend/tests/hanabok.test.mjs|복사 후 독립 프로젝트에 맞게 수정|tests/hanabok.test.mjs|
|frontend/tests/office.test.mjs|이관 제외|제품 범위 외|
|frontend/vite.config.ts|이관 제외|필요 의존성만 별도 설정|
|frontend/worker/django.mjs|이관 제외|호스트 세션 및 경로 전달 전용|
|products.json|참고용 문서|기존 docs 및 원본 참조|
|scripts/check_hanabok.ps1|이관 제외|제품 범위 외|
|scripts/test_eapproval_gateway.py|Django 호스트에서 유지|PostgreSQL 게이트웨이 검증|
|frontend/public/saenuree3.jpg|이관 제외|교회 고유 식별 이미지 대신 제품명 표시|
|frontend/public/sw.js|이관 제외|호스트 서비스 워커 및 캐시 정책|
|frontend/public/manifest.webmanifest|이관 제외|기존 앱 설치 정보|
|frontend/public/_headers|이관 제외|운영 배포 설정|
|frontend/public/icon.svg|이관 제외|기존 앱 아이콘|
|frontend/public/bulletin.png|이관 제외|주보 이미지|

## 의존성과 연결 경계

- 기존 프로젝트의 backend, contracts, desktop, docs, frontend, logo, scripts, .github 중 결재·재정 UI의 실행에 필요한 소스와 계약만 선택했다. 기존 대상 폴더의 기획 문서는 유지했다. 관계없는 교적 화면, Office Adapter, 데스크톱, 배포 스크립트와 타 제품 리소스는 포함하지 않았다.
- 원본 App의 React.lazy 진입점은 패키지의 ErpWorkspace로 노출한다. 정적 데모는 첫 화면에 ERP를 표시한다. lucide-react 아이콘, Tailwind 4 테마 및 결재 클래스, 로컬 김정철서체 OTF(`font/Kimjungchul_Font/otf/` → `dist/fonts/`, 기본 시작 서체 `KimjungchulGothic`)와 로컬 시스템 폴백 폰트를 사용한다. 라이브러리 빌드(`vite.config.ts`)에서는 CSS 인라인 비대화를 막기 위해 OTF를 `dist/fonts/` 자산으로 분리한다. HWP WASM, 편집 Worker는 불필요하다.
- eapproval/api.ts의 JSZip은 전체 첨부 다운로드 때, ExcelJS는 Excel 처리 때 동적으로 로드한다. CSS는 dist/style.css로 분리한다. 의존성 버전은 package-lock.json에 잠갔다.
- backend/approvals의 selectors, permissions, services와 backend/erp의 services, importers, permissions, views를 대조했다. backend/workspace/approval_bridge.py 및 approval_views.py의 문서·작성 양식 상신, 처리와 스냅샷 경로는 workspace.ts가 담당한다. 실제 감사·잠금·교회 범위는 호스트에 유지한다.
- 새 파일은 src/PaymentQueue.tsx, src/Tools.tsx, src/components/ApprovalDashboard.tsx, src/index.ts, src/host.ts, src/workspace.ts, demo/{main.tsx,flow.ts,ledger.ts,rules.ts}, adapters/{runtime.ts,createRuntime.ts,README.md,firebase/index.ts}, tests/{flow.test.ts,browser.mjs}, 루트 npm·Vite·TypeScript 설정이다. 호스트 테스트를 복제 실행하지 않고 가상 업무 테스트를 작성했다. `adapters/`는 `src/` 패키지(`dist/`)에 포함하지 않으며, Cloudflare + Firebase 임시 백엔드 연동 시 `contracts/v1` 규격을 유지해 `saenuree3` 호스트 통합 호환성을 보존한다.

## 원본 기준값

아래는 이관 시점에 읽은 핵심 원본의 SHA-256이다. 원본 그대로 복사한 파일은 대상과 바이트 단위로 대조했다.

| 경로 | SHA-256 |
|---|---|
|backend/approvals/services.py|e8e822fb8b1b5fac2bec04c4550043e35a5e8d50ece249633dfc5d50ed194753|
|backend/erp/importers.py|fe2179d22c7b1d7a8f62b57ab7bfde0aadd6e1920030d3fbde66dab15b820193|
|backend/erp/services.py|25887cb1879e34e42a252cbb9edbfa4276de99bf74b3735746fb41fa009d29b2|
|backend/erp/views.py|0dbc21536ab832dcd762b884f9dd79640d0aeb0640cd701ef737107c8a6bcf44|
|backend/templates/approvals/admin_chair.html|332db47cd4f407491c91de3756fbdef4b8e8160717bf2d7e9162e93fe85d1ad7|
|backend/templates/approvals/doc_create.html|c7a828cb19ec9fe7de65fcb95ae9d6e6de72f7fef09501738cfedcfd182ecd10|
|backend/templates/approvals/doc_detail.html|cccc6901f36c14dfe816e0968f7230c7c9a6a8e581c5f6ac6d19b7bf78495d42|
|backend/templates/approvals/doc_list.html|6907421c477a1f1673e919a2431f8982294799bf64f82fb462a9cdec08719c33|
|backend/templates/approvals/doc_redraft.html|cda1e63eb37e50144f7a7dae1f3edc70f6bf85f96d9365efa6009a8f190079b5|
|backend/templates/approvals/home.html|71d9baf3501efad5bd4e974b2d948ce59830b766ea91471612cc45e81f5d4aad|
|backend/templates/approvals/profile_list.html|ac8775d3eca0f76979ce2d98357fbfb0958929e2c7b789bcabd15d1cb2de113b|
|backend/workspace/approval_bridge.py|ccbfb2193912d6c6a6e63f52df2b1a0b562d01d3dea08b93664d937cb3c45b1a|
|backend/workspace/approval_views.py|19ff0d9cb62026d8709f41fa3a35ee1b6f59e7cc3ac650b6d527e4643e1ed777|
|contracts/v1/demo.ts|833826b41e1c9f467c6be0bb95a54be000402cf0cefc8a8866205e21745ea31a|
|contracts/v1/ports.ts|4c9a4eb45c5c1737a15f7e3e5fc0ff3b24e67a5a15a6103ea999d49a459f444b|
|contracts/v1/routes.json|5d5239a0f114350f98cda2470f2ae46fd3af54d43e80171eb321f27becac8570|
|contracts/v1/tsconfig.json|3b49f7896612479da06e870661d87128ec7fa763e40bf544afc4c12c183f2a05|
|frontend/src/App.tsx|9d51073ade9f7bb301170dbe1a6b7f744b2a6180a31a56b7b857a2d69894bd5b|
|frontend/src/api/client.ts|bcf3fdc06afb22e6f9c8e6f360c319aa5536abf068cbdcbc2d5636c55d7db473|
|frontend/src/components/ApprovalSubmitModal.tsx|1bbc4c0fdbf5a4433e0b1059009d2da103fe00048cc73024aa7d6b109cdce2b8|
|frontend/src/eapproval/Documents.tsx|76ebd43e5f3afc21502bd38f233e05f11b9187e9510f945377150ab22be618ed|
|frontend/src/eapproval/Members.tsx|bfd3228007163cb57998cc2742140ce7330eaaff65ded3855fd95288bd313b07|
|frontend/src/eapproval/Portal.tsx|cab41fbdac72e17bef025ea004134563e28b259149a2e804e5a3e2cf600eea71|
|frontend/src/eapproval/api.ts|a7357b883f37b0f02ed25c7c9429aad4fec9710c49e8f4f062ca1ff65ea1fca9|
|frontend/src/eapproval/common.tsx|7fe429452fcbb180832bee0b3a3fa27313bcea0bdfa7a587990dc68f1f7c2001|
|frontend/src/features/erp/ErpWorkspace.tsx|928376492ce281c8190242cf965296229dfaa5e9ca6ee32f8f2ff94e37d89464|

## 2026-12-26 · Firebase 단독 호스트

기존 demo/flow.ts, ledger.ts, rules.ts의 업무 규칙을 functions/flow.ts, ledger.ts, rules.ts로 분리했다. 합성 명부·초기 원장·역할 전환은 demo에 남겼다. adapters/app.tsx는 공통 화면, adapters/main.tsx는 Firebase Auth 또는 Django 세션 시작점이다. functions/index.mjs와 store.mjs가 권한, 원장, 감사 저장을 맡는다. firebase.json과 firestore.rules는 전용 프로젝트 기준이다.

루트 개발 의존성에 firebase, esbuild를 추가하고 서버의 firebase-admin, firebase-functions, exceljs는 functions/package-lock.json으로 별도 관리한다. 기존 contracts/v1과 원본 saenuree3는 변경하지 않았다. 문서 중심 흐름과 기존 호스트 계약을 선택 근거로 삼았다. [실행 및 미검증 범위](../adapters/README.md)와 [검증표](FEATURE_PARITY.md)를 참조한다.

## Cloudflare Workers 데모 정적 파일 설정

기본 패키지 빌드에 index.html이 없어 HANABOK_ARCHITECTURE.md의 미리보기 기준에 따라 wrangler.demo.jsonc에서 dist-demo를 지정했다. 로컬 Wrangler 상태는 .gitignore에서 제외한다. Wrangler는 외부 CLI로 사용하며 패키지 의존성, Firebase 앱과 호스트 계약은 그대로다. 2026-12-26 사용자 승인 후 Wrangler 4.172.1로 dist-demo를 기존 hanabok-erp Worker에 수동 배포했다. 자동 빌드 설정은 확인하지 않았다.

## 상단 메뉴 색상 복원

src/index.css의 Tailwind 검색 범위에 adapters/*.tsx를 추가했다. 공통 헤더를 adapters/app.tsx로 이동한 뒤 누락된 배경색과 선택값 색상을 복원했다. 새 의존성이나 계약 변경은 없다. 검증 범위는 FEATURE_PARITY.md에 기록했다.

## 하나복 시안 기반 재정 화면

design/hanabok_design.png를 참고해 adapters/app.tsx의 공통 메뉴와 환경 안내를 두 줄로 분리했다. src/features/erp/ErpWorkspace.tsx와 src/index.css에 예산 버전 배너, 수입·지출·가용 예산 카드와 예약·집행 요약을 적용했다. 시안의 홍보 영역을 업무 정보로 구성하고 문양은 SVG와 CSS로 작성했다. 기존 김정철 고딕 기본값과 서체 선택을 유지했다. 라이브러리 CSS 생성 후 서체 경로가 바뀌도록 vite.config.ts의 번들 처리 순서를 수정했다. UI UX Pro Max는 로컬 디자인 검토용으로 사용했다. 의존성, 권한, 호스트 계약 변경은 없다. 검증 범위는 FEATURE_PARITY.md에 기록했다.

## 2026-12-26 Cloudflare 데모 배포

사용자 승인 후 Workers 설정을 새로고침해 kim130727/hanabok-erp의 main 조회와 기존 저장값 npm run build:demo 및 npx wrangler deploy --config wrangler.demo.jsonc를 확인했다. Git 연결 경고가 사라져 연결을 끊거나 명령을 덮어쓰지 않았다. 원격 main과 일치하는 1463c3c의 dist-demo를 Wrangler 4.172.1로 수동 배포했다. 버전은 26081274-2db3-4f40-b594-50b04cf38da7이다. 의존성, 운영 앱, 계약 변경은 없다.

## 하나복 공식 로고 적용

adapters/app.tsx의 상단 브랜드 로고를 기존 임시 SVG에서 `design/hanabok logo.jpg` 이미지로 교체하고, `src/index.css`에 `.hb-brand-logo` 반응형 크기 규칙(데스크톱 54px, 모바일 46px)을 추가했다. `tests/browser.mjs`에 브랜드 로고 이미지 로드 검증을 추가했다. 새 의존성, 권한, 호스트 계약 변경은 없으며 라이브러리 번들(`dist/`)에는 어댑터 전용 이미지를 포함하지 않는다. 검증 범위는 FEATURE_PARITY.md에 기록했다.

## 지출결의 섹션 열 정렬 개선

`src/features/erp/ErpWorkspace.tsx`의 지출결의·전자결재 연동·지급 확인 섹션에 `.hb-finance` 컨테이너 클래스와 동일한 패딩·테두리를 적용해 상단 예산 요약(`.hb-totals`) 및 예산 관리 섹션과 좌우 열을 일치시켰다. 지출 초안 폼 그리드를 `grid-cols-1 sm:grid-cols-2 lg:grid-cols-5` 및 `col-span-full`로 정리하고 예산 금액 열에 `tabular-nums`를 적용했다. `tests/browser.mjs`에 세 섹션의 좌측 좌표와 너비 일치 검증을 추가했다. 의존성, 권한, 호스트 계약 변경은 없다. 검증 범위는 FEATURE_PARITY.md에 기록했다.

## 브랜드명 변경 및 상단 메뉴 순서 재배치

전 성도가 사용하는 전자결재가 재정위원 중심의 ERP보다 먼저 보이도록 `adapters/app.tsx`의 상단 메뉴 순서를 `전자결재 → 결재함 → 재정 ERP → 지급 대기함`으로 변경하고, 상단 브랜드명과 `index.html` 문서 제목을 `하나복 행정`으로 변경했다. 기존 라우트 경로(`/`, `/summary/`, `/approvals/docs/`, `/payments/`)와 권한·호스트 계약은 유지했다. `tests/browser.mjs`에 브랜드명과 메뉴 순서 검증을 추가했다. 검증 범위는 FEATURE_PARITY.md에 기록했다.

## 2026-12-29 · ERP 웹 패키지 자동 출시

- 기존 업무 기능을 호스트 포트로 제공한다. 새누리3의 인증·권한·DB를 사용하며 제품에서 DB를 이관하거나 배포하지 않는다.
- CI와 안정 태그 출시, 계약 대조, 소비자용 패키지 생성과 호스트 알림을 추가했다. 배포본에는 dist와 소비자용 메타데이터 및 문서만 담는다.
- 로컬에서 npm test 14건, 자동화 테스트 8건, 타입 계약 검사, 라이브러리와 데모 빌드, 미리보기 패키지 생성을 확인했다. ERP 브라우저 시험도 통과했다.
- 원격 태그 게시, GitHub App 알림, 실데이터 연동은 시험하지 않았다.

## 2027-01-02 · 교회 예산·재정 범용화 검토

- [검토서](CHURCH_FINANCE_REVIEW.md)에 예산 양식 9개 시트, 오직재정 공개 도움말, 현재 ERP 화면의 차이와 시범 검증 기준을 정리했다. 기능·의존성·계약 변경은 없다.
- 기존 npm.cmd test, run build, run build:demo, run test:browser, pack --dry-run은 성공했다. 데모 번들 크기 경고가 있었다. 원본 호스트 경로가 없어 원본 지침과 구현은 확인하지 못했다. 실제 양식의 호스트 가져오기와 오직 전표 연동은 미검증이다.
- 추가 검토에서 demo와 functions의 parseSheet를 각각 실행했다. 상세 61개에 각 1만 원을 입력한 메모리 사본에서 후보 138행, 수입·지출 각 0원으로 양식 호환 실패를 확인했다. 운영 호스트와 버전 변경 시 잔액 승계는 미검증이다. 상세 원인과 권한·보고서 점검 항목은 위 검토서에 기록했다.

## H-02 · 2027-01-02

`src/expenseAmounts.ts`는 화면·모의 재정 로직의 금액 규칙을 공유한다. `src/erpReceipt.ts`는 기존 응답과 지출별 상신·지급 결과를 검사한다. 추가 의존성 없음. [합성 검증 결과와 미검증 범위](FEATURE_PARITY.md#h-02--2027-01-02)를 참고한다.

## H-04A · 2027-01-02

- H-02 금액·상신 검사와 공용 `functions/ledger.ts`를 재사용했다. 합성 예산 이관, 회차 산정(`functions/recurring.ts`), 결재·지급 필터와 모의 지급 수단·일자 입력을 추가했다.
- [기존 계약](archive/HANABOK_API_CONTRACTS.md)의 `PaymentsPort`는 유지한다. 확장 기능은 명시적으로 제공하는 포트에서만 사용한다. 지급 결과의 지출 ID·상태·금액·참조번호를 검증한다. 기존 필드가 없는 응답은 성공 처리하지 않으며 호스트 확인이 필요하다.
- 새 의존성 없음. [검증 결과 및 잔여 항목](FEATURE_PARITY.md)과 [기획안](../todo/Hanabok_ERP_Church_Finance_Plan_v1.0.md) 참조. 운영 환경과 실제 지급·결재는 미검증이다.

## H-04B · 2027-01-02

- [기존 원장](../functions/ledger.ts)의 ExcelJS 읽기와 [합성 양식](../tests/budget-fixture.mjs)을 공유한다. [다년도 분석기](../functions/budgetWorkbook.ts)는 원본에 쓰지 않으며 수식은 저장된 결과와 상세 합계를 대조한다. 수식 재계산 엔진 없이 결과 누락·오류는 차단한다.
- [편성 화면](../src/BudgetPanel.tsx)과 [모의 호스트](../functions/budgetHost.ts)는 데모에서 지연 로딩한다. 재정 ERP의 다년도 메뉴에서 편성 연도와 파일을 선택한다. 설정의 sheets에는 시트별 header, item, columns, totals를 지정한다. links의 관리!3 같은 키에 조직·부서·비목·계정·보고서 행을 연결한다. 만원은 소수 넷째 자리까지 원으로 환산한다.
- 확정하면 기존 예산 원장에 집행 버전을 연결한다. 미리보기와 초안은 집행 대상에서 제외한다. 변경 번호와 파일 지문은 모의 호스트 수명 동안 유지된다. 새로고침 후 복구, 서버 트랜잭션과 다른 기기 간 중복 방지는 미검증이다.
- 의존성·v1 계약 변경 없음. 기존 ExcelJS 지연 청크(939,996바이트)가 Vite 크기 경고의 원인이다. 분석기와 편성 화면을 별도 청크로 분리하고 경고 기준을 유지했다. [시험 및 호스트 계약](FEATURE_PARITY.md) 참조.

## H-04C · 헌금 수납·배분·주간 마감

- 데모의 헌금·지정기금 탭에서 [주간 원장](../src/OfferingPanel.tsx)을 연다. 일요일을 주간 시작일로 사용한다. 현금과 계좌의 대조 기준은 각각 반환을 반영한 순수납액이다. 과거 거래의 반환은 원수납 주간을 정정하고 반환일과 사유를 별도 기록한다.
- [모의 호스트](../functions/offeringHost.ts)는 교회별 파일 지문·외부 거래 ID·요청 키·변경 번호를 검사한다. 입금자명·일자·금액 일치는 확인 후보로 남긴다. 동일한 이름과 금액만으로 제거하지 않는다. 반환은 미배분액부터 차감하고 최근 배분부터 되돌린다. 무명 분리에도 같은 순서를 적용한다.
- [파일 읽기](../functions/offeringSheet.ts)는 기존 ExcelJS 지연 로딩을 공유한다. XLSX의 모든 시트 첫 행에 일자, 예배, 수단, 입금자, 금액, 거래ID를 지정한다. 거래번호는 교회 내에서 고유해야 한다. 날짜와 금액을 검증한 후 파일 단위로 등록한다. 실패 시 전체를 보류한다.
- 데모에서 기존 간편 등록과 주간 수납은 같은 원장을 사용한다. v1의 수단·일자·예배 생략 시 기존 형식을 위해 현금·한국 기준 당일·기존 헌금으로 취급한다. 거래 키가 없는 구형 요청은 재전송을 식별할 수 없다. 새 화면은 거래 번호를 요구한다. 운영 v1 포트와 패키지 의존성은 유지했다.
- 합성 교인 조회는 기존 member.id를 사용한다. 실제 Members·은행·발급기관·Firebase 연결은 없다. 저장 수명은 데모 세션에 한정된다. 운영에서는 교회별 권한과 담당 범위, 거래·요청 키의 고유 제약, 마감·기금·반환의 원자적 변경, 기록 보존과 비식별 처리를 호스트에서 보장해야 한다.

## H-04D · 기부금영수증 발급센터 (2027-01-02)

- [화면](../src/ReceiptPanel.tsx)과 [모의 호스트](../functions/receiptHost.ts)를 지연 로딩한다. 기존 H-04C 수납·배분·기금·마감 원장을 읽고 배분별 발급 잔액을 계산한다. 기존 v1 포트와 의존성은 변경하지 않았다.
- 데모에서 주 발급단체로 시작한다. 판정·신청·발급 이전에 원거래를 별도 단체로 배정할 수 있다. 신원 미확인, 구형 요청의 외부 거래 번호 누락, 마감 누락, 미배분과 중복 검토 누락은 보류한다. 참가비·판매대금·이자는 기본 제외한다. 대상 판정에는 담당자 근거가 필요하다.
- 검토 담당 6, 승인 담당 4, 본인 조회 1·2를 별도 권한으로 시험했다. 역할 7은 관리자 직책만으로 발급센터를 열 수 없다. 본인 신청은 기부자와 배분에 연결하고 명의 변경 시 이전 신청과 발급 이력을 다른 사람에게 넘기지 않는다.
- [국세청 제도 안내](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=238907&mi=40251)와 [발급 절차](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=238908)에서 적격단체의 권한, 일괄 처리와 본인 조회를 확인했다. [전자발급 안내](https://www.nts.go.kr/daejeonnts/na/ntt/selectNttInfo.do?mi=5114&nttSn=1354819)의 적용 대상·기한은 운영 확인 사항이다. 3억원 경계 및 개별 단체 적격성을 자동으로 판단하지 않는다.
- 파일과 사본은 법적 효력이 없는 TEST-ONLY/H04D/1 JSON이다. 명세 ID·금액·상태·모의 외부번호로 대조한다. 운영 제출 경로는 없다. 단체·연도별 공식 서식, 외부 번호 검증, 인증, 개인정보 보호 및 보관 정책은 미확정이다. 실서버에서는 영속 감사 이력, 트랜잭션과 교회별 고유 제약, 기기 간 동시성 검증이 필요하다.

## H-04E · 재정 대사와 보고 (2027-01-02)

- [모의 재정 호스트](../functions/financeHost.ts)는 교회별 세션의 H-04A 지급·H-04B 예산·H-04C 수납·H-04D 발급을 읽는다. 확정본에 회기·예산 버전과 주간 마감, 배분·전표·반환 원거래를 보존한다. 유효·처리 중 발급은 별도 참고액이다.
- 기존 데모 회계 원장에 합성 사업비·보조 계좌·대체 계정을 추가했다. 기금 사용은 별도 지출, 외부 대체는 기금 유출, 내부 계좌·기금 이동은 수입·지출 0원으로 시험한다. 미연결 수입과 별도 기금 사용은 집행표의 별도 행으로 표시한다. 교회별 실제 회계 정책과 계정 매핑은 미확정이다.
- 거래일은 주간 원수납의 정정 기준을 따른다. 지급은 지급일 또는 처리일을 비교하고 회기가 다르면 대조 오류로 남긴다. 은행 수납은 같은 외부 키·일자·양의 금액 한 건을 요구한다. 영수증과 헌금, 기금, 전표를 서로 더하지 않는다.
- 월마감은 거래가 있는 월을 순서대로, 연마감은 해당 월의 대조 이후 수행한다. 연말 기금별 확정 잔액을 차기 기초로 조회한다. 이월 전표를 추가 생성하지 않는다. 재개방은 후속 마감부터 별도 담당자가 승인한다. 연도와 발급 기록의 정정은 독립적이다.
- 합성 계정 6은 재정 입력과 재개방 요청, 4는 마감과 재개방 승인, 5는 확정 공개 집계만 조회한다. 회기 범위는 데모에서 2026~2035년이다. 예산은 기존 확정 API를 유지하고 제출·전용·조직 변경을 거친 안은 검토와 승인 근거를 요구한다.
- [보고서](../src/FinancePanel.tsx)는 현재 교회에 고정한다. 기간·부서·기금 선택은 해당 기준을 가진 표에 적용한다. 집행은 기간 거래액, 가용과 예약은 원장 조회 시점의 값이다. 총괄표 영수증 수치는 기간 전체 기준이다. [A4 미리보기](../src/reportExport.ts)는 선택한 표로 별도 인쇄 문서를 만들어 브라우저의 PDF 저장을 사용한다. XLSX는 기존 ExcelJS를 동적 로딩한다.
- 신규 의존성·운영 포트 변경 없음. 저장 및 동시성 보장은 단일 데모 세션에 한정한다. 정책·실서비스·미지원 대사 항목은 [인수 목록](../todo/Hanabok_ERP_Church_Finance_Plan_v1.0.md)에 구분했다.

