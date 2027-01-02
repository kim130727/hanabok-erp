# 하나복 전자결재 & ERP — OS MCP·에이전트 연동 기술명세서 v1.0

> 상태: 초안 (OS MCP/에이전트 팀 협의용)  
> 대상 저장소: `hanabok-erp`  
> 관련 문서: [MCP 아키텍처 원칙](archive/MCP_ARCHITECTURE.md) · [공통 아키텍처](archive/HANABOK_ARCHITECTURE.md) · [공통 API 규격 v1](archive/HANABOK_API_CONTRACTS.md) · [ERP 개발 지침](archive/HANABOK_ERP_HANDOVER.md)

---

## 1. 목적과 범위

이 문서는 하나복 OS(호스트) 측에서 개발하는 **MCP(Model Context Protocol) 서버 및 자동화 에이전트**가 `hanabok-erp`(전자결재 & ERP) 영역과 안전하게 연동되기 위한 기술 규격, 책임 경계, 도메인 불변식, UI 핸드오프(Human-in-the-Loop) 및 검증 기준을 정의한다.

- **핵심 원칙**: `hanabok-erp`는 재사용 가능한 React UI와 호스트 어댑터 패키지이며, **AI·MCP 기능이 비활성화된 환경에서도 모든 핵심 업무가 100% 독립 동작**해야 한다.
- **범위 제외**: MCP 서버 런타임 구현, LLM 모델 선택·프롬프트 운영, Django DB 트랜잭션·권한 구현, 원격 배포 설정은 OS(호스트) 책임으로 이 문서의 구현 범위에서 제외한다.

---

## 2. 아키텍처 및 책임 경계 (OS vs ERP)

```mermaid
flowchart TB
    User["사용자 (교역자·재정담당·결재권자)"]

    subgraph os["하나복 OS / 호스트 (Django + Worker)"]
        Agent["OS 자동화 에이전트"]
        MCP["MCP 서버 (Tool 노출·마스킹)"]
        Auth["인증·서버 권한 검사·감사 로그"]
        Core["업무 서비스 · DB · 예산/지급 트랜잭션"]
        Agent --> MCP
        MCP --> Auth
        Auth --> Core
    end

    subgraph erp["hanabok-erp 패키지 (React UI + 어댑터)"]
        UI["ERP / 전자결재 화면\n(ErpWorkspace, PaymentQueue, Portal)"]
        Review["AI 초안 검토 · 확정 UI (HITL)"]
        Ports["contracts/v1 포트 & 호스트 어댑터\n(src/host.ts, src/workspace.ts)"]
        UI --> Ports
        Review --> Ports
    end

    User --> UI
    User --> Agent
    Agent -. "초안 / 작업 제안 전달\n(AgentHandoff)" .-> Review
    Ports --> Auth
```

### 책임 매트릭스

| 영역 | OS(호스트) 책임 | ERP(`hanabok-erp`) 책임 |
|---|---|---|
| **인증·권한** | 세션/CSRF 검증, `is_chair`·`can_confirm_payment`·`can_act_on_line` 등 매 요청 서버 재검사 | 서버 응답(401/403)에 따른 UI 상태 표시만 담당. `Profile.role`·클라이언트 `roles`로 권한 판정 금지 |
| **MCP 서버 & 에이전트** | MCP 서버 호스팅, 도구 등록, PII/재정 민감정보 마스킹, 에이전트 오케스트레이션 | MCP 서버를 직접 구동하지 않음. 필요한 경우 호스트가 주입하는 포트 인터페이스만 소비 |
| **트랜잭션·멱등성** | 예산 예약, 동시 지급/중복 결재 방지, `reference_no` 중복 차단, DB 저장 | 0원·음수·초과액 사전 입력 차단, 요청 중 재클릭 방지, 불확실한 응답 시 자동 재시도 금지 |
| **사용자 검토(HITL)** | 에이전트 제안(Proposal) 생성·보관·만료 관리 | 에이전트 초안을 화면에 열어 사용자가 수정·확정·거부할 수 있는 검토 UI 제공 |
| **감사(Audit)** | 최종 실행 주체(`actor_user_id`), 대상 ID, 시각, 결과, 에이전트 보조 여부 기록 | 감사 로그 원문 저장이나 우회 경로 제공 금지 |
| **독립 개발·데모** | 호스트 통합 계약 테스트 수행 | `demo/`에 합성 에이전트 제안 어댑터를 분리 구현. 운영 번들(`src/`)에서 `demo/` 참조 금지 |

---

## 3. 작업 권한 등급 및 자동화 허용 범위

재정과 전자결재는 금전 사고 및 권한 오남용 위험이 크므로, 모든 ERP 관련 MCP 도구를 3단계 등급으로 분류한다.

| 등급 | 성격 | 에이전트 단독 실행 | 필수 통제 | 대상 예시 |
|---|---|---|---|---|
| **Tier 1 (조회)** | 읽기 전용 | 허용 | 현재 로그인 사용자 범위의 서버 권한 필터링 + PII/민감정보 마스킹 | 지급 대기함 요약, 예산 잔액 조회, 결재함 상태·스냅샷 메타 조회, 사용자 디렉터리 조회 |
| **Tier 2 (초안 준비)** | 비확정 초안/제안 생성 | 초안 저장·전달까지만 허용 | 확정 전 반드시 ERP UI에서 사용자 검토·수정 | 영수증/요청 기반 지출결의서 초안 생성, 예산 항목 매핑 제안, 결재선 추천, 지급 확인 초안 준비 |
| **Tier 3 (고권한 확정)** | 금전·결재 상태 전이 | **절대 금지** | ERP UI의 명시적 사용자 확인 + 서버 측 권한·순서·멱등성 재검증 | 결재 승인·반려·회수·재기안, 지출 상신, 실제 지급 확인(`confirm`), 헌금/예산 확정 |

---

## 4. ERP 도메인 불변식 (에이전트·MCP 필수 준수 규칙)

OS 에이전트와 MCP 도구는 아래 도메인 규칙을 위반하는 요청이나 추론을 생성해서는 안 된다.

1. **식별자 엄격 분리**
   - `doc_id`(편집 문서), `approval_document_id`(결재 문서), `expense_id`(지출 신청), `user.id`(계정), `department.id`(업무 부서)는 서로 다른 PK다.
   - 에이전트가 `approval_document_id`를 `expense_id` 자리에 전달하거나 역으로 혼용해서는 안 된다.
2. **금액 표현 및 추출 금지**
   - 모든 금액은 **원 단위 정수(integer)**로 처리한다. 소수점, 통화 기호, 문자열 포맷을 API 입력으로 사용하지 않는다.
   - 일반 결재 문서 본문 텍스트에서 금액을 임의로 추출해 지출·지급으로 변환하지 않는다. 지출 신청은 반드시 지출결의 구조(`budget_version_id`, `department_id`, `lines[{budget_line_id, amount}]`)를 따른다.
3. **상신 경로별 필드명 구분**
   - 문서/제출물 결재 상신(`/api/v1/documents/{doc_id}/submit-approval/`, `/api/v1/submissions/{id}/submit-approval/`): `consultants`, `approvers`, `receivers`
   - ERP 지출 상신(`/api/v1/erp/expenses/{expense_id}/submit/`): `consultant_ids`, `approver_ids`, `receiver_ids`
   - 두 경로 모두 `user.id` 배열을 전달하되, 필드명을 혼동하지 않는다.
4. **지급 확인 안전성과 멱등성**
   - 지급 금액은 `0 < amount <= remaining_amount` 범위만 허용한다(0원·음수·초과액 거부).
   - 동일 지급 요청의 재시도에는 **동일한 `reference_no`**를 유지한다.
   - `5xx` 또는 네트워크 단절로 처리 여부가 불확실할 때 **에이전트가 자동 재시도해서는 안 된다.** 반드시 최신 지급 대기함·집행 내역을 재조회한 뒤 사용자에게 판단을 넘긴다.
5. **민감정보·개인정보 보호**
   - 헌금자 상세 내역, 교인 개인정보(연락처·생년월일·주소), 목회 상담·기도 제목, 첨부 파일 원문은 기본 외부 AI 전송 대상에서 제외한다.
   - 요약·분류가 필요한 경우 OS MCP 계층에서 PII 마스킹을 선행하며, 첨부 파일 열람은 호스트 권한이 허용된 범위로 제한한다.
6. **승인 스냅샷 불변성**
   - 결재 상신 시 생성된 스냅샷의 바이트와 `content_sha256`은 이후 원본이 수정되더라도 변경되지 않아야 하며, 에이전트는 스냅샷을 덮어쓸 수 없다.

---

## 5. MCP 도구 카탈로그 제안 (ERP & 전자결재)

아래 목록은 OS MCP 서버가 ERP 도메인을 노출할 때 기준으로 삼는 도구 설계안이다. 실제 HTTP 경로는 [routes.json](../contracts/v1/routes.json)과 [HANABOK_API_CONTRACTS.md](archive/HANABOK_API_CONTRACTS.md)를 따른다.

### 5.1 Tier 1 — 조회 전용 도구

| MCP 도구명 | 매핑 호스트 API | 주요 입력 | 반환 요약 | 비고 |
|---|---|---|---|---|
| `erp_payment_queue_list` | `GET /api/v1/erp/payment-queue/?page=` | `page` (선택: `department_id`) | `items`, `count`, `remaining_total` | `can_confirm_payment` 권한자만 조회 가능 |
| `erp_budget_list` | `GET /api/v1/erp/budgets/` | `year`, `department_id` | 예산 버전·항목별 편성/집행/잔액 | 지출 초안 작성 시 항목 매핑 근거로 사용 |
| `erp_expense_list` | `GET /api/v1/erp/expenses/` | `status`, `department_id`, `q` | 지출 목록 (`expense_id`, `approval_document_id` 분리 포함) | 상세 증빙·첨부 원문은 제외 |
| `approval_summary_get` | `GET /api/v1/approvals/summary/` | 없음 (현재 세션 기준) | `inbox`, `my_documents`, `received`, `completed`, `rejected` | 건수 요약·독촉 대상 식별 |
| `approval_snapshots_get` | `GET /api/v1/approvals/{approval_id}/snapshots/` | `approval_id` | 스냅샷 버전·해시·메타데이터 | 원문 바이트 직접 반환 금지 |
| `user_directory_list` | `GET /api/v1/users/directory/` | `q` (선택) | `id`, `display_name`, `is_chair` | 결재선 추천용. 이메일·연락처 등 민감정보 제외 |

### 5.2 Tier 2 — 초안·제안 준비 도구 (UI 핸드오프 전제)

| MCP 도구명 | 역할 | 결과물 | 주의사항 |
|---|---|---|---|
| `erp_expense_draft_prepare` | 예산 항목·금액·부서를 매핑해 지출결의서 초안 생성 | `AgentProposal(type="EXPENSE_DRAFT")` | DB 확정·결재 상신 금지. ERP 지출 작성 폼으로 핸드오프 |
| `erp_payment_confirm_prepare` | 승인된 지출 건에 대해 부분/전액 지급 확인 초안 준비 | `AgentProposal(type="PAYMENT_CONFIRM")` | `expense_id`, `amount`, `reference_no` 검증 후 `PaymentQueue` 확인 모달로 핸드오프 |
| `approval_draft_prepare` | 일반 결재 초안 및 결재선(협의·결재·수신) 추천 | `AgentProposal(type="APPROVAL_DRAFT")` | 금액 추출·지출 자동 연결 금지 |

### 5.3 Tier 3 — 에이전트 직접 호출 금지 작업

다음 경로는 MCP 도구로 직접 커밋 실행하지 않으며, 반드시 ERP UI의 사용자 확인 후 호스트 어댑터([src/host.ts](../src/host.ts), [src/workspace.ts](../src/workspace.ts))를 통해 실행한다.

- `POST /api/v1/erp/expenses/{expense_id}/submit/` (지출 상신)
- `POST /api/v1/erp/expenses/{expense_id}/payments/` (지급 확인)
- `POST /api/v1/approvals/{approval_id}/action/` (`approve`, `reject`, `withdraw`, `redraft`)
- `POST /api/v1/documents/{doc_id}/submit-approval/` 및 `/api/v1/submissions/{id}/submit-approval/`

---

## 6. Agent → ERP UI 핸드오프 규격 및 계약 확장안

기존 `contracts/v1/ports.ts`의 `HostContext`, `PaymentsPort`는 하위 호환성을 유지한다. OS 에이전트 연동이 활성화될 때만 아래 선택적 포트(`AgentHandoffPort`)를 호스트가 주입하는 구조를 제안한다.

### 6.1 제안 타입 (계약 확장안 — 호스트 합의 후 `contracts/v1/` 반영)

```ts
export type AgentProposalKind =
  | "EXPENSE_DRAFT"
  | "PAYMENT_CONFIRM"
  | "APPROVAL_DRAFT";

export interface AgentProposalBase {
  proposal_id: string;
  kind: AgentProposalKind;
  title: string;
  rationale: string; // 에이전트가 이 초안을 제안한 근거 요약
  created_at: string;
  expires_at?: string;
}

export interface ExpenseDraftProposal extends AgentProposalBase {
  kind: "EXPENSE_DRAFT";
  payload: {
    budget_version_id: number;
    department_id: number;
    title: string;
    lines: Array<{ budget_line_id: number; amount: number; memo?: string }>;
    suggested_consultant_ids?: number[];
    suggested_approver_ids?: number[];
    suggested_receiver_ids?: number[];
  };
}

export interface PaymentConfirmProposal extends AgentProposalBase {
  kind: "PAYMENT_CONFIRM";
  payload: {
    expense_id: number;
    approval_document_id: number;
    amount: number;
    reference_no: string;
  };
}

export interface ApprovalDraftProposal extends AgentProposalBase {
  kind: "APPROVAL_DRAFT";
  payload: {
    title: string;
    content: string;
    suggested_consultants?: number[];
    suggested_approvers?: number[];
    suggested_receivers?: number[];
  };
}

export type AgentProposal =
  | ExpenseDraftProposal
  | PaymentConfirmProposal
  | ApprovalDraftProposal;

export interface AgentHandoffPort {
  listPending(): Promise<AgentProposal[]>;
  dismiss(proposalId: string, reason?: string): Promise<void>;
  markApplied(proposalId: string, resultEntityId: number): Promise<void>;
}
```

### 6.2 ERP UI 구현 요구사항

1. **선택적 렌더링**: `AgentHandoffPort`가 전달되지 않으면 AI/제안 관련 UI는 렌더링하지 않으며 기존 ERP·전자결재 화면과 100% 동일하게 동작한다.
2. **명확한 출처 표시**: 에이전트가 채운 폼·모달에는 `AI 초안` 배지와 `rationale`(제안 근거)을 표시해 사용자가 출처를 인지할 수 있게 한다.
3. **사용자 편집권과 최종 확인**:
   - 지출결의 초안(`EXPENSE_DRAFT`)은 기존 ‘새 지출결의서’ / `ErpWorkspace` 입력 폼에 프리필(prefill)되며, 사용자가 금액·예산 항목·결재선을 수정한 뒤 직접 저장/상신한다.
   - 지급 확인 제안(`PAYMENT_CONFIRM`)은 `PaymentQueue`의 지급 확인 모달을 열고 최신 잔액(`remaining_amount`)과 제안 금액을 대조 표시한다. 금액 초과·0원·음수·이미 완료된 건이면 즉시 차단한다.
4. **상태 동기화**: 확정 완료 후에는 대기함 합계·목록을 재조회하고, 호스트에 `markApplied(proposal_id, entity_id)`를 알려 동일 제안이 중복 노출되지 않도록 한다.
5. **계정 전환 시 초기화**: `HostContext.user`가 바뀌면 캐시된 제안 목록과 열린 검토 모달 상태를 즉시 비운다.

---

## 7. 오류 처리 및 감사 연계

| HTTP 상태 | 의미 | ERP UI 및 에이전트 처리 원칙 |
|---|---|---|
| `400` | 업무 규칙·입력 형식 오류 (초과 지급, 중복 `reference_no`, 잘못된 예산 항목 등) | 서버 `detail` 메시지를 그대로 표시하고 사용자가 수정하도록 안내 |
| `401` | 세션 만료·미인증 | 재인증 유도, 에이전트 제안 캐시 정리 |
| `403` | 권한 없음 또는 CSRF 실패 | 접근 제한 안내 (HTML 응답 가능성 고려). 권한 우회 재시도 금지 |
| `404` | 대상 없음 또는 교회 범위 외 | 제안 무효화(`dismiss`) 안내 |
| `409` | 상태 충돌 (예산 부족, 이미 승인/지급 완료, 버전 불일치) | 최신 목록·상세를 재조회해 현재 상태를 표시하고 초안 자동 재적용 금지 |
| `5xx` / 단절 | 서버 오류·타임아웃 (처리 여부 불확실) | **자동 재시도 금지**. 최신 지급·결재 내역을 먼저 조회한 뒤 재시도 여부 결정 |

---

## 8. 데모(`demo/`) 및 검증 전략

운영 번들(`src/`)과 독립적으로, `demo/` 환경에 합성 `createAgentHandoffDemo()` 어댑터를 추가해 실제 LLM·OS 없이도 아래 시나리오를 자동 테스트(`npm.cmd test`, `npm.cmd run test:browser`)로 검증한다.

1. **AI 미연결 회귀 테스트**: `AgentHandoffPort` 없이 기존 `PaymentQueue`, `ErpWorkspace`, `Portal`이 동일하게 동작하는지 확인.
2. **지출결의 초안 핸드오프**: 에이전트 초안 열기 → 금액/예산 항목 수정 → 상신 전 필수 입력·필드명(`approver_ids`) 검증.
3. **지급 확인 핸드오프**:
   - 승인액 30만 원 건에 대해 10만 원 부분 지급 제안 → 확인 후 잔액 20만 원 유지 확인.
   - 초과액(예: 25만 원) 또는 중복 `reference_no` 제안 시 UI 차단 확인.
4. **오류·권한 경계**:
   - 권한 없음(`403`), 상태 충돌(`409`), 네트워크 단절(`5xx`) 시 자동 재시도가 발생하지 않고 안전 안내가 표시되는지 확인.
5. **번들 분리 검증**: `npm.cmd run build` 및 `npm.cmd pack --dry-run` 결과물에 `demo/` 코드나 가상 제안 데이터가 포함되지 않는지 확인.

---

## 9. 단계별 구현 로드맵 및 OS 팀 협의 체크리스트

### 단계별 로드맵

- **Phase 1 — 조회 MCP 정합성 확인 (OS 주도, ERP 협조)**
  - Tier 1 조회 API(`payment-queue`, `budgets`, `expenses`, `approvals/summary`, `users/directory`) 응답 스키마와 마스킹 규칙 확정.
- **Phase 2 — 초안 핸드오프 계약 및 ERP 검토 UI (`contracts/v1` + `src/` + `demo/`)**
  - `AgentProposal` / `AgentHandoffPort` 계약을 호스트와 합의 후 `contracts/v1/ports.ts`에 반영.
  - `PaymentQueue` 및 `ErpWorkspace`에 선택적 제안 수신·검토 모달 구현 및 `demo/` 시나리오 검증.
- **Phase 3 — 호스트 통합 및 감사 검증 (`saenuree3` 호스트)**
  - 실제 Django 권한, 동시 지급 방지, `origin="agent_assisted"` 감사 로그, 409/5xx 복구 시나리오를 호스트 통합 테스트로 검증.

### OS 팀과 사전 확정할 사항

- [ ] OS 에이전트가 생성한 `AgentProposal`의 저장 위치(Django DB vs 세션/캐시) 및 만료 시간(TTL) 정책
- [ ] OS → ERP 화면 진입 방식(딥링크 쿼리 파라미터 예: `?proposal=<id>` vs 호스트 Shell 사이드패널 콜백)
- [ ] 지급 확인 제안 시 `reference_no` 생성 규칙(OS가 멱등 키를 발급할지, ERP UI가 발급할지)
- [ ] 감사 로그에 기록할 에이전트 메타데이터 스키마(`proposal_id`, `agent_run_id` 등)
- [ ] 재정 상세·헌금·교인 정보에 대한 MCP 계층 PII 마스킹 필드 목록
