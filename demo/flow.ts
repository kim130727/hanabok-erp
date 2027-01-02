import type { RequestApi } from "../src/workspace";
import { createWorkflow, emptyState } from "../functions/flow";
import type { Member } from "../src/eapproval/api";
export function createDemo(church = "demo") {
  const users: Member[] = [
    "교육부 기안자",
    "협의 위원",
    "1차 결재자",
    "최종 결재자",
    "수신 위원",
    "재정 담당자",
    "관리자",
  ].map((name, i) => ({
    id: i + 1,
    name,
    username: "demo" + (i + 1),
    chair: i > 0 && i !== 5,
    staff: i === 6,
    superuser: i === 6,
  }));

  const state = emptyState();
  state.control={locks:new Set()};
  state.seq = 77;
  state.versions.push({
    id: 1,
    fiscal_year: 2026,
    version_no: 1,
    title: "교육부 본예산",
    status: "ACTIVE",
    status_label: "집행 중",
    lines: ["교재비", "교육 헌금"].map((item_name, i) => ({
      item_name,
      id: i + 1,
      item_code: "B" + (i + 1),
      department_name: "교육부",
      category_name: i ? "헌금" : "교육",
      direction: i ? "INCOME" : "EXPENSE",
      basis_note: i ? "" : "교재 구입",
      amount: 1000000,
      approved_amount: 1000000,
      reserved_amount: 0,
      executed_amount: 0,
      available_amount: 1000000,
    })),
  });
  state.funds.push({
    id: 1,
    code: "EDU",
    name: "교육 기금",
    opening_balance: 0,
    inflow: 0,
    outflow: 0,
    ending_balance: 0,
  });
  state.accounts.push(
    { id: 1, code: "101", name: "예금", account_type: "ASSET" },
    { id: 2, code: "401", name: "헌금수익", account_type: "REVENUE" },
    { id: 3, code: "501", name: "사업비", account_type: "EXPENSE" },
    { id: 4, code: "102", name: "보조 예금", account_type: "ASSET" },
    { id: 5, code: "301", name: "기금 대체", account_type: "EQUITY" },
  );
  let me = users[0];
  const { expenses } = state;
  const workflow = createWorkflow(
    state,
    users,
    () => me,
    () => me.id === 6 || !!me.superuser,
    "교육부",
    true,
  );

  const { compose, record, reserve } = workflow;
  const initial = compose(
    {
      title: "교육부 교재비",
      content: "교재 구입 · 300,000원",
      APPROVE: [4],
      RECEIVE: [6],
    },
    true,
  );
  initial.id = 77;
  initial.lines[0].decision = "APPROVED";
  initial.lines[0].acted_at = new Date().toISOString();
  me = users[3];
  record(initial, "approve");
  expenses.push({
    id: 31,
    title: initial.title,
    department_name: "교육부",
    owner: 1,
    budgetVersion: 1,
    approval_document_id: 77,
    lines: [{ budget_line_id: 1, amount: 300000, memo: "교재" }],
    approved: 300000,
    total_amount: 300000,
    paid_amount: 0,
    remaining_amount: 300000,
    status: "APPROVED",
  });
  reserve(expenses[0]);
  me = users[5];

  let reports:Promise<RequestApi>|undefined;
  let offerings: Promise<RequestApi> | undefined;
  let planning: Promise<RequestApi> | undefined;
  const api: RequestApi = async <T>(path:string, init?:RequestInit) => {
    if(path.startsWith("/api/v1/erp/finance/")){
      const actor=me.id;
      reports??=import("../functions/financeHost").then(({financeHost})=>financeHost(church,state,year=>({
        actor:me.id,view:[4,5,6].includes(me.id)&&year>=2026&&year<=2035,edit:me.id===6,approve:me.id===4,publicOnly:me.id===5
      })));
      const request=await reports;
      if(actor!==me.id)throw Error("역할 변경");
      return request<T>(path,init);
    }
    if(path.startsWith("/api/v1/erp/receipts/") || path.startsWith("/api/v1/erp/offerings/") || path.startsWith("/api/v1/erp/donations")){
      const actor=me.id;
      offerings ??= import("../functions/offeringHost").then(({offeringHost})=>offeringHost(church,state,()=>{
        const id=me.id;
        return {actor:id,rights:{view:[3,4,5,6].includes(id),enter:[3,6].includes(id),
          edit:id===6,refund:id===6,close:[4,6].includes(id)}};
      },scope=>scope===church?[{id:101,name:"합성가"},{id:102,name:"합성가"},{id:103,name:"합성나"}]:[],undefined,()=>({
        actor:me.id,role:me.id===6?"review":me.id===4?"approve":[1,2].includes(me.id)?"self":undefined,
        memberId:me.id===1?101:me.id===2?102:undefined
      })));
      const request=await offerings;
      if(me.id!==actor)throw Error("역할이 변경되었습니다.");
      return request<T>(path,init);
    }
    if (!path.startsWith("/api/v1/erp/planning/")) return workflow.api<T>(path,init);
    const actor = me.id;
    planning ??= import("../functions/budgetHost").then(({planningHost})=>
      planningHost(church,state,()=>({
        actor:me.id, view:true, edit:workflow.finance(), approve:!!(me.chair || me.superuser),
      }),scope=>scope===church?[
        {id:1,name:"교육부",committee:"교육위원회",from:"2026-01-01",to:"2028-12-31"},
        {id:2,name:"다음세대부",committee:"교육위원회",from:"2029-01-01"}
      ]:[]));
    const request = await planning;
    if (actor !== me.id) throw Error("역할이 변경되었습니다.");
    return request<T>(path,init);
  };
  return {
    api,
    portal: <T>(op: string, data?: object) => {
      if (op === "logout") me = users[0];
      return workflow.portal<T>(op, data);
    },
    payments: workflow.payments,
    finance: workflow.finance,
    canOpen: workflow.canOpen,
    get history() {
      return workflow.history;
    },
    users,
    get actor() {
      return me;
    },
    switchUser(id: number) {
      if (!users[id - 1]) throw Error();
      me = users[id - 1];
    },
  };
}
