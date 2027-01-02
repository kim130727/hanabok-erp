import { approvalId, checkDraft, checkExpenseAction } from "../src/erpReceipt";
import test from "node:test";
import assert from "node:assert/strict";
import { createDemo } from "../demo/flow";
import { parseSheet } from "../demo/ledger";
import Excel from "exceljs";
function fixture() {
  const d = createDemo();
  const get = (p: string) => d.api<any>("/api/v1/erp/" + p + "/");
  const post = (p: string, b: any) =>
    d.api<any>("/api/v1/erp/" + p + "/", {
      method: "POST",
      body: JSON.stringify(b),
    });
  const balance = async () => {
    const l = (await get("budgets")).lines[0];
    return [l.reserved_amount, l.executed_amount, l.available_amount];
  };
  return {
    switchUser: d.switchUser,
    portal: d.portal,
    payments: d.payments,
    get,
    post,
    balance,
  };
}
test("31/77 partial, duplicate, excess, final and permission", async () => {
  const d = fixture(),
    p = d.payments;
  assert.deepEqual(await d.balance(), [300000, 0, 700000]);
  for (const n of [0, -1, 300001, 0.5])
    await assert.rejects(p.confirm(31, n, "a"));
  await assert.rejects(p.confirm(77, 1, "bad"));
  await p.confirm(31, 100000, "a");
  assert.deepEqual(await d.balance(), [200000, 100000, 700000]);
  assert.equal((await p.queue(1)).remaining_total, 200000);
  await assert.rejects(p.confirm(31, 1, "a"));
  d.switchUser(3);
  await assert.rejects(p.queue(1));
  await assert.rejects(p.confirm(31, 200000, "b"));
  d.switchUser(6);
  await p.confirm(31, 200000, "b");
  assert.deepEqual(await p.queue(1), {
    count: 0,
    items: [],
    remaining_total: 0,
  });
  assert.deepEqual(await d.balance(), [0, 300000, 700000]);
  assert.equal((await d.get("expenses")).expenses[0].status, "PAID");
});
test("consultation, sequential approval, rejection, withdrawal, resubmission and read", async () => {
  const d = fixture();
  d.switchUser(1);
  const exp = (
    await d.post("expenses", {
      title: "교재",
      budget_version_id: 1,
      lines: [{ budget_line_id: 1, amount: 20000, memo: "책" }],
    })
  ).expenses[0];
  const submit = () =>
    d.post("expenses/" + exp.id + "/submit", {
      consultant_ids: [2],
      approver_ids: [3, 4],
      receiver_ids: [5],
    });
  await submit();
  await assert.rejects(submit());
  const id = (await d.get("expenses")).expenses[0].approval_document_id;
  const detail = () => d.portal<any>("detail", { id });
  const act = async (actor: number, op = "approve", comment = "") => {
    d.switchUser(actor);
    return d.portal(op, { id, rev: (await detail()).rev, comment });
  };
  await assert.rejects(act(3));
  await act(2);
  await assert.rejects(act(4));
  await assert.rejects(act(3, "reject"));
  await act(3, "reject", "수정");
  assert.equal((await d.balance())[0], 300000);
  await act(1, "withdraw");
  await submit();
  await act(1, "withdraw");
  assert.equal((await d.balance())[0], 300000);
  await submit();
  await act(2);
  await act(3);
  await act(4);
  d.switchUser(5);
  assert.equal((await detail()).lines.at(-1).decision, "READ");
  d.switchUser(6);
  await assert.rejects(detail());
  assert.equal((await d.payments.queue(1)).count, 2);
});
test("draft attachments and stale edits, no payment from ordinary documents", async () => {
  const d = fixture();
  d.switchUser(1);
  const { id: upload } = await d.portal<any>("upload", {
    name: "a.txt",
    size: 1,
  });
  await d.portal("part", { upload, part: 0, payload: "YQ==" });
  const draft = await d.portal<any>("draft", {
    title: "300000",
    uploads: [upload],
  });
  const b = {
    id: draft.id,
    rev: 1,
    title: "300000",
    APPROVE: [3],
    remove: [+upload],
  };
  await d.portal("submit", b);
  await assert.rejects(d.portal("draft", b));
  d.switchUser(3);
  await d.portal("approve", { id: draft.id, rev: 2 });
  await assert.rejects(d.portal("download", { id: +upload, part: 0 }));
  d.switchUser(6);
  assert.equal((await d.payments.queue(1)).count, 1);
});
test("budget versions and recurring", async () => {
  const d = fixture();
  const { version: v } = await d.post("budgets", {
    year: 2026,
    title: "안",
    lines: [
      {
        direction: "EXPENSE",
        category_name: "교육",
        item_name: "서적",
        amount: 10000,
      },
    ],
  });
  await d.post("budget-versions/" + v.id + "/approve", {});
  await assert.rejects(d.post("budget-versions/" + v.id + "/approve", {}));
  await d.post("recurring", {
    title: "서적",
    budget_item_id: v.lines[0].id,
    expected_amount: 100,
  });
  const make = () =>
    d.post("recurring/1/generate", { occurrence_date: "2026-12-10" });
  await make();
  await assert.rejects(make());
});
test("donations, accounting, reversal and reconciliation", async () => {
  const d = fixture();
  await d.post("donations", {
    is_anonymous: true,
    allocations: [{ fund_id: 1, amount: 700 }],
  });
  assert.equal((await d.get("funds")).funds[0].ending_balance, 700);
  const journal = (n: number) =>
    d.post("journal-entries", {
      lines: [
        { account_id: 1, debit: 700, credit: 0 },
        { account_id: 2, debit: 0, credit: n },
      ],
    });
  await assert.rejects(journal(1));
  await journal(700);
  await d.post("bank-reconciliations", { amount: 700, external_key: "T" });
  const match = () =>
    d.post("bank-reconciliations", {
      bank_transaction_id: 1,
      journal_entry_id: 1,
    });
  await match();
  await assert.rejects(match());
  await d.post("journal-entries/1/reverse", { reason: "정정" });
  assert.equal(
    (await d.get("journal-entries")).entries[0].lines[0].credit,
    700,
  );
  d.switchUser(2);
  await assert.rejects(d.get("donations"));
  await assert.rejects(d.get("journal-entries"));
});
test("Excel and CSV staging preserves zero, blank and errors", async () => {
  const wb = new Excel.Workbook();
  wb.addWorksheet("수입").addRows([
    ["분류", "항목", "금액"],
    ["a", "b", 0],
    ["", "c", null],
    ["", "d", { formula: "1/0" }],
  ]);
  const { rows, summary } = await parseSheet(
    new File([await wb.xlsx.writeBuffer()], "a.xlsx"),
  );
  assert.equal(rows[0].stored_amount, 0);
  assert.equal(rows[1].stored_amount, null);
  assert.equal(summary.formula_error_count, 1);
  assert.equal(
    (
      await parseSheet(
        new File(['방향,분류,항목,금액\n수입,교육,책,"1,000"'], "a.csv"),
      )
    ).summary.recalculated_income,
    1000,
  );
});
import { workspace } from "../src/workspace";
test("duplicate file, unresolved import and resolution", async () => {
  const d = createDemo();
  const upload = () => {
    const b = new FormData();
    b.append("year", "2026");
    b.append(
      "file",
      new File(["구분,분류,항목,예산\n지출,교육,교재,#REF!"], "a.csv"),
    );
    return d.api("/api/v1/erp/budget-imports/", { method: "POST", body: b });
  };
  await upload();
  await assert.rejects(upload());
  const post = (path: string, data: object) =>
    d.api<any>("/api/v1/erp/" + path + "/", {
      method: "POST",
      body: JSON.stringify(data),
    });
  const { version } = await post("budgets", {
    source_import_batch_id: 1,
    year: 2026,
    lines: [{ item_name: "교재", amount: 0, direction: "EXPENSE" }],
  });
  const approve = () => post("budget-versions/" + version.id + "/approve", {});
  await assert.rejects(approve());
  await post("budget-imports/1/resolve", {
    row_id: 1,
    resolution_note: "확인",
  });
  await approve();
});
test("workspace bridge and snapshot permissions", async () => {
  const d = createDemo(),
    w = workspace(d.api);
  d.switchUser(1);
  const result = await w.submitDocumentForApproval(8, {
    title: "사역안",
    approvers: [3],
    content: "내용",
  });
  const id = result.approval_document.id;
  d.switchUser(6);
  await assert.rejects(w.approvalSnapshots(id));
  d.switchUser(3);
  assert.equal((await w.approvalsSummary()).inbox[0].id, id);
  assert.equal((await w.approvalSnapshots(id)).snapshots[0].document_id, 8);
  assert.equal(
    (await w.actOnApproval(id, "approve")).approval_document.status,
    "COMPLETED",
  );
});

test("draft updates, approved budget immutability and aggregated overspending", async () => {
  const d = fixture();
  const data = {
    year: 2027,
    title: "새 예산",
    lines: [
      {
        direction: "EXPENSE",
        category_name: "교육",
        item_name: "도서",
        amount: 1,
      },
    ],
  };
  const { version: v } = await d.post("budgets", data);
  const edit = () =>
    d.post("budgets", {
      ...data,
      version_id: v.id,
      lines: [{ ...data.lines[0], amount: 10 }],
    });
  assert.equal((await edit()).version.lines[0].amount, 10);
  await d.post("budget-versions/" + v.id + "/approve", {});
  await assert.rejects(edit());
  const e = (
    await d.post("expenses", {
      budget_version_id: v.id,
      title: "도서",
      lines: [6, 5].map((amount) => ({
        budget_line_id: v.lines[0].id,
        amount,
      })),
    })
  ).expenses[0];
  await assert.rejects(
    d.post("expenses/" + e.id + "/submit", { approver_ids: [3] }),
  );
  assert.equal((await d.balance())[0], 0);
});

import { createFirebaseRuntime } from "../adapters/firebase";

test("firebase adapter follows contracts/v1 paths, bearer auth, and excludes role switcher", async () => {
  const calls: { url: string; method: string; auth?: string; body?: string }[] =
    [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      auth: headers.Authorization,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    if (url.includes("/api/v1/erp/payment-queue/")) {
      return new Response(
        JSON.stringify({ items: [], count: 0, remaining_total: 0 }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/v1/erp/expenses/31/payments/")) {
      return new Response(JSON.stringify({
        expense: { id: 31, status: "PARTIALLY_PAID" },
        payment: { expenseId: 31, amount: 100000, reference: "REF-31-A" },
      }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ detail: "권한이 없습니다." }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  };

  const rt = createFirebaseRuntime({
    apiBaseUrl: "https://example.invalid/hanabokApi/",
    getIdToken: async () => "test-token",
    fetchImpl: mockFetch,
  });

  assert.equal(rt.mode, "firebase");
  assert.equal(rt.roleSwitcher, undefined);
  assert.deepEqual(await rt.payments.queue(1), {
    items: [],
    count: 0,
    remaining_total: 0,
  });
  await rt.payments.confirm(31, 100000, "REF-31-A");
  await assert.rejects(rt.portal("summary"), /권한이 없습니다\./);

  assert.deepEqual(calls, [
    {
      url: "https://example.invalid/hanabokApi/api/v1/erp/payment-queue/?page=1",
      method: "GET",
      auth: "Bearer test-token",
      body: undefined,
    },
    {
      url: "https://example.invalid/hanabokApi/api/v1/erp/expenses/31/payments/",
      method: "POST",
      auth: "Bearer test-token",
      body: JSON.stringify({ amount: 100000, reference_no: "REF-31-A" }),
    },
    {
      url: "https://example.invalid/hanabokApi/api/eapproval/summary",
      method: "POST",
      auth: "Bearer test-token",
      body: "{}",
    },
  ]);
});

test("H02: won line totals, inconsistent inputs and exact expense routes", async () => {
  const d = fixture();
  const body = { title:"H02", budget_version_id:1, lines:[
    {budget_line_id:1,amount:"20만원",memo:""},
    {budget_line_id:1,amount:"150,000원",memo:""},
  ] };
  const before = (await d.get("expenses")).expenses;
  const result = await d.post("expenses", body);
  checkDraft(result,350000,before.map((e:{id:number})=>e.id));
  const expense = result.expenses[0];
  assert.equal(expense.total_amount,350000);
  assert.deepEqual(expense.lines.map((l:{amount:number})=>l.amount),[200000,150000]);
  for (const lines of [[],[{}],[{amount:"15,00"}],[{amount:0}]]) {
    await assert.rejects(d.post("expenses",{...body,lines}));
  }
  await assert.rejects(d.post("expenses",{...body,total_amount:5}));
  for (const path of ["expenses/999/payments","expenses/31/x/payments","expenses/31/other"]) {
    await assert.rejects(d.post(path,{amount:10,reference_no:"h02"}));
  }
  assert.equal((await d.get("expenses")).expenses.length,before.length+1);
  const pay = () => d.post("expenses/31/payments",{amount:300000,reference_no:"h02"});
  const receipt = await pay();
  await checkExpenseAction(async () => { throw Error("unexpected fallback"); },receipt,31,
    {amount:300000,reference:"h02",paidBefore:0});
  await assert.rejects(pay());
  assert.equal((await d.get("expenses")).expenses.length,before.length+1);
});

test("H02: approval needs a document, legacy submit must be verifiable", async () => {
  for (const result of [{}, {ok:true}, {id:0}, {status:"UNSUPPORTED",id:1}, {id:1,ok:false}]) {
    assert.throws(() => approvalId(result,true));
  }
  assert.equal(approvalId({approval_document:{id:9}}),9);
  const d = fixture();
  d.switchUser(1);
  const body = {title:"H02",content:"test",APPROVE:[3],CONSULT:[],RECEIVE:[],request_id:"h02"};
  const draft = await d.portal<any>("draft",body);
  assert.equal(approvalId(await d.portal<any>("draft",body),true),draft.id);
  const id = (await d.post("expenses",{ title:"H02",budget_version_id:1,
    lines:[{budget_line_id:1,amount:5000,memo:""}] })).expenses[0].id;
  const submit = () => d.post("expenses/"+id+"/submit",{approver_ids:[3],consultant_ids:[],receiver_ids:[]});
  const lookup = async () => d.get("expenses");
  await assert.rejects(checkExpenseAction(lookup,{},id));
  const response = await submit();
  assert.ok(approvalId(response)>0);
  await checkExpenseAction(lookup,{},id);
  await assert.rejects(submit());
  await assert.rejects(checkExpenseAction(lookup,{status:"UNSUPPORTED"},id));
});

import {churchBudget} from "./budget-fixture.mjs";
test("H04A: nine sheets, 61 detail rows, no aggregate duplication, import only once", async () => {
  const file = await churchBudget();
  const d = createDemo();
  const upload = () => {
    const form = new FormData();
    form.set("year","2027");
    form.set("file",file);
    return d.api<any>("/api/v1/erp/budget-imports/",{method:"POST",body:form});
  };
  const {batch} = await upload();
  const rows = batch.rows.filter((r:any)=>!r.is_subtotal);
  assert.equal(rows.length,61);
  assert.ok(rows.every((r:any)=>r.stored_amount===10000));
  const {recalculated_income:income,recalculated_expense:expense} = batch.summary;
  assert.deepEqual([income,expense,income+expense,income-expense],[80000,530000,610000,-450000]);
  const sum = (check:(r:any)=>boolean) => rows.filter(check).reduce((n:number,r:any)=>n+r.stored_amount,0);
  assert.equal(sum(r=>["월세","관리비"].includes(r.item_name)),20000);
  assert.equal(sum(r=>r.category_name==="교육1"),60000);
  assert.equal(sum(r=>r.category_name==="교육2"),70000);
  assert.equal(batch.summary.missing_income_subtotal,true);
  assert.equal(batch.summary.income_difference,30000);
  await assert.rejects(upload(),/동일/);
  const save = () => d.api<any>("/api/v1/erp/budgets/",{method:"POST",body:JSON.stringify({
    year:2027,source_import_batch_id:batch.id,title:"합성",lines:rows.map((r:any)=>({...r,amount:r.stored_amount})),
  })});
  const {version} = await save();
  await assert.rejects(save(),/이미/);
  const again = await d.api<any>("/api/v1/erp/budgets/?version_id="+version.id);
  await assert.rejects(d.api("/api/v1/erp/budget-versions/"+version.id+"/approve/",{method:"POST"}),/원본 합계/);
  assert.equal(again.lines.length,61);
  assert.equal(again.lines.reduce((s:number,l:any)=>s+l.amount,0),610000);
});

test("H04A: subtotal, parent, zero, blank, malformed comma and formula errors", async () => {
  const csv = '분류,항목,금액\n교육,,30000\n교육,계,30000\n교육,교재,"10,000"\n교육,미입력,\n교육,영,0\n교육,오류,"1,00"\n교육,수식,#REF!';
  const {rows,summary} = await parseSheet(new File([csv],"test.csv"));
  assert.equal(summary.recalculated_expense,10000);
  assert.deepEqual(rows.filter(r=>!r.is_subtotal).map(r=>r.stored_amount),[10000,null,0,null,null]);
  assert.equal(summary.formula_error_count,2);
});

test("H04A: recurring periods, concurrent retries, inactive and end boundary", async () => {
  const d = fixture();
  const contract = {title:"합성",budget_item_id:1,expected_amount:100,start_date:"2028-01-31",cycle:"MONTHLY",end_date:"2028-03-31"};
  const register = (patch={})=>d.post("recurring",{...contract,...patch});
  const make = (id:number,occurrence_date:string)=>d.post("recurring/"+id+"/generate",{occurrence_date});
  for (const patch of [{cycle:"BAD"},{start_date:""},{start_date:"2027-02-29"},{end_date:"2027-12-01"}])
    await assert.rejects(register(patch));
  const {schedule} = await register();
  const results = await Promise.allSettled([make(schedule.id,"2028-02-29"),make(schedule.id,"2028-02-29")]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  for(const day of ["2028-02-29","2028-02-28","2028-01-30","2028-04-30","2028-02-30",""])
    await assert.rejects(make(schedule.id,day));
  await make(schedule.id,"2028-03-31");
  for(const patch of [{status:"CANCELLED"},{active:false},{is_active:false}]){
    const r = await register(patch);
    await assert.rejects(make(r.schedule.id,"2028-01-31"));
  }
  for(const [cycle,start_date,valid,off] of [
    ["WEEKLY","2028-01-31","2028-02-07","2028-02-06"],
    ["QUARTERLY","2028-01-31","2028-04-30","2028-02-29"],
    ["YEARLY","2028-02-29","2029-02-28","2029-03-01"],
  ]){
    const {schedule:s} = await register({cycle,start_date,end_date:null});
    await make(s.id,valid);
    await assert.rejects(make(s.id,off));
  }
  assert.equal((await d.get("recurring")).schedules[0].occurrences.length,2);
  const old = await d.post("recurring",{title:"기존",expected_amount:100,budget_item_id:1});
  await make(old.schedule.id,"2027-04-10");
  await assert.rejects(make(old.schedule.id,"2027-04-11"));
  d.switchUser(1);
  await assert.rejects(make(schedule.id,"2028-01-31"));
  await assert.rejects(d.get("recurring"));
});

import { checkPaymentReceipt, emptyFilter, matchesApproval } from "../src/paymentReview";
test("H04A: final approval filters, input validation, partial retry, complete and isolated records", async () => {
  const a = createDemo(), b = createDemo();
  const port = a.payments;
  const initial = await port.reviewQueue(1, emptyFilter);
  const day = initial.items[0].approved_on!;
  assert.match(day,/^\d{4}-\d\d-\d\d$/);
  const filter = {from:day,to:day,department:"교육부"};
  const docs = await a.portal<any[]>("list");
  assert.ok(docs.some(d=>d.expenseId===31 && matchesApproval(d,filter)));
  assert.equal((await port.reviewQueue(1,filter)).remaining_total,300000);
  for(const change of [{department:"없는 부서"},{from:"",to:"2000-01-01"},{from:"2099-01-01",to:""}]){
    const page = await port.reviewQueue(1,{...filter,...change});
    assert.deepEqual([page.items.length,page.count,page.remaining_total],[0,0,0]);
  }
  for (const from of ["2027-02-29","invalid","2099-01-01"]) {
    await assert.rejects(port.reviewQueue(1,{...filter,from}));
  }
  const details = {method:"계좌이체",paid_date:day};
  for(const patch of [{method:""},{method:"unknown"},{paid_date:""},{paid_date:"2000-01-01"},{paid_date:"2027-02-29"}]){
    await assert.rejects(port.confirmReviewed(31,100000,"first",{...details,...patch}));
  }
  assert.equal(a.history.length,0);
  await assert.rejects(port.confirmReviewed(77,100000,"bad-id",details));
  const pay = () => port.confirmReviewed(31,100000,"first",details);
  const replies = await Promise.allSettled([pay(),pay()]);
  assert.equal(replies.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(a.history.length,1);
  assert.deepEqual([a.history[0].method,a.history[0].paid_date],["계좌이체",day]);
  assert.equal((await port.reviewQueue(1,filter)).remaining_total,200000);
  assert.equal(b.history.length,0);
  assert.equal((await b.payments.reviewQueue(1,filter)).remaining_total,300000);
  a.switchUser(3);
  await assert.rejects(port.reviewQueue(1,filter));
  await assert.rejects(port.confirmReviewed(31,200000,"last",details));
  assert.throws(()=>a.history);
  a.switchUser(6);
  await port.confirmReviewed(31,200000,"last",{...details,method:"현금"});
  await assert.rejects(port.confirmReviewed(31,1,"different",details));
  assert.equal(a.history.length,2);
  assert.equal((await port.reviewQueue(1,filter)).count,0);
  const records = await a.api<any>("/api/v1/erp/expenses/");
  assert.deepEqual(records.expenses.map((e:any)=>[e.id,e.approval_document_id,e.status]),[[31,77,"PAID"]]);
});

test("H04A: draft, pending, rejected and withdrawn expenses are never payable",async()=>{
  const d = fixture();
  d.switchUser(1);
  const e = (await d.post("expenses",{title:"합성",budget_version_id:1,lines:[{budget_line_id:1,amount:1000}]})).expenses[0];
  const denied = async (ref:string) => {
    d.switchUser(6);
    await assert.rejects(d.payments.confirm(e.id,1,ref));
    assert.equal((await d.payments.queue(1)).count,1);
    d.switchUser(1);
  };
  await denied("draft");
  const {approval_document_id:id} = await d.post("expenses/"+e.id+"/submit",{approver_ids:[3],consultant_ids:[],receiver_ids:[]});
  await denied("pending");
  d.switchUser(3);
  await d.portal("reject",{id,rev:(await d.portal<any>("detail",{id})).rev,comment:"합성 반려"});
  await denied("rejected");
  await d.portal("withdraw",{id,rev:(await d.portal<any>("detail",{id})).rev});
  await denied("withdrawn");
});
test("H04A: no success with a missing or mismatched host receipt",()=>{
  const expense = {id:31,status:"PAID"},payment={amount:10,reference:"r",expenseId:31};
  for(const result of [{ok:true},{expense},{payment},{expense,payment,status:"UNSUPPORTED"},
      {expense,payment:{...payment,expenseId:77}},{expense:{...expense,status:"REJECTED"},payment},
      {expense,payment:{...payment,amount:11}},{expense,payment:{...payment,reference:"x"}}]){
    assert.throws(()=>checkPaymentReceipt(result,31,10,"r"));
  }
  checkPaymentReceipt({expense,payment},31,10,"r");
});

import { comparisonBook, xlsx } from "./budget-fixture.mjs";
import { inspectWorkbook, wonCell } from "../functions/budgetWorkbook";
import { planningHost } from "../functions/budgetHost";
import { emptyState } from "../functions/flow";
import { change, headings, report, standardTemplate, sum, type PlanList, type Preview, type Plan } from "../src/budgetPlan";
import type { RequestApi } from "../src/workspace";

function budgetClient(api: RequestApi, year=2027, church="demo") {
  const path=(action:string)=>"/api/v1/erp/planning/"+action+"?year="+year+"&church="+church;
  const post=<T=Plan>(action:string,payload:object) => api<T>(path(action),{
    method:"POST",body:payload instanceof FormData?payload:JSON.stringify(payload),
  });
  return {post,list:()=>api<PlanList>(path("list")),upload:(file:File)=>{
    const body=new FormData();body.set("file",file);return post<Preview>("preview",body);
  }};
}
test("H04B: real 9-sheet XLSX and all four totals reconcile in two fiscal years",async()=>{
  for (const year of [2027,2029]) {
    const book=await comparisonBook(year);
    const file=await xlsx(book), before=await file.arrayBuffer();
    const p=await inspectWorkbook(file,year,standardTemplate,"synthetic");
    assert.deepEqual(p.errors,[]);
    assert.deepEqual(await file.arrayBuffer(),before);
    assert.equal(p.sheets.length,9);
    assert.equal(p.lines.length,61);
    assert.equal(p.checks.length,80);
    assert.ok(p.checks.every(c=>Object.values(c.difference).every(n=>n===0)));
    assert.ok(p.sheets.every(s=>s.title.includes(String(year)) && s.merges.length));
    assert.ok(p.sheets.slice(1).every(s=>s.formulas.length===1));
    assert.equal(p.sheets.find(s=>s.name==="교육")?.unit,"만원");
    assert.deepEqual(sum(p.lines.filter(l=>l.direction==="INCOME")),
      {closed:8000,previous:16000,forecast:24000,budget:80000});
    assert.deepEqual(sum(p.lines.filter(l=>l.direction==="EXPENSE")),
      {closed:53000,previous:106000,forecast:159000,budget:530000});
    assert.deepEqual(sum(p.lines),{closed:61000,previous:122000,forecast:183000,budget:610000});
    assert.equal(headings(year).previous,year-1+" 예산");
    const line=p.lines.find(l=>l.key==="교육!4")!;
    assert.deepEqual([line.closed,line.actual,line.forecast,line.previous,line.budget],[1000,1500,3000,2000,10000]);
    assert.deepEqual(change(line),{delta:8000,rate:"400.00%"});
    assert.equal(change({...line,previous:0}).rate,"신규");
    assert.equal(change({...line,previous:0,budget:0}).rate,"변동 없음");
    assert.equal(report(p.lines).find(r=>r.name.endsWith("월세관리비"))?.budget,20000);
    assert.equal(report(p.lines).reduce((n,r)=>n+r.budget,0),610000);
    assert.ok((await inspectWorkbook(file,year+1,standardTemplate,"x")).errors.length);
  }
});

test("H04B: exact conversion, blank, zero and rejected results block saves",async()=>{
  assert.equal(wonCell("1,200.0001","만원"),12000001);
  assert.equal(wonCell(0,"원"),0);
  assert.equal(wonCell("","원"),null);
  for(const value of [-1,"1,00","0.00001",Infinity,"1e5","9007199254740992"])
    assert.throws(()=>wonCell(value,"만원"));
  assert.throws(()=>wonCell("1","천원"));
  const book=await comparisonBook();
  book.getWorksheet("관리").getCell("F3").value=null;
  book.getWorksheet("관리").getCell("F4").value=0;
  book.getWorksheet("관리").getCell("F5").value=-1;
  book.getWorksheet("관리").getCell("F6").value={formula:"1/0",result:{error:"#DIV/0!"}};
  book.getWorksheet("관리").getCell("F7").value={formula:"1+1"};
  book.getWorksheet("관리").getCell("B8").value="관리비";
  book.getWorksheet("기타").getCell("A1").value="단위: 천원";
  book.getWorksheet("재정").getCell("B4").value=null;
  const d=budgetClient(createDemo().api);
  const p=await d.upload(await xlsx(book));
  assert.equal(p.lines.find(l=>l.key==="관리!3")!.budget,null);
  assert.equal(p.lines.find(l=>l.key==="관리!4")!.budget,0);
  for(const reason of ["미입력","금액","수식","중복","단위","비목 누락","대조 오류"])
    assert.ok(p.errors.some(e=>e.includes(reason)),reason);
  await assert.rejects(d.post("save",{digest:p.digest}));
  assert.equal((await d.list()).plans.length,0);
});

test("H04B: custom columns, reference rows, department and account mapping",async()=>{
  const book=new Excel.Workbook(), sheet=book.addWorksheet("부서표");
  sheet.addRows([["부서 입력 (단위: 만원)"],["사업","편성","전년","결산","예상"],
    ["A","0.0001",0,0,0],["부서 집계","0.0001",0,0,0],["참고",10,0,0,0]]);
  const file=await xlsx(book);
  const template=structuredClone(standardTemplate);
  template.sheets["부서표"]={header:2,item:"A",columns:{closed:"D",previous:"C",forecast:"E",budget:"B"},
    totals:{4:"합계",5:"제외"},organization:"교육위원회"};
  template.links["부서표!3"]={department:"교육2",account:"임차료",report:"시설"};
  const p=await inspectWorkbook(file,2028,template,"x");
  assert.deepEqual(p.errors,[]);
  assert.equal(p.lines.length,1);
  assert.deepEqual([p.lines[0].budget,p.lines[0].department,p.lines[0].account],[1,"교육2","임차료"]);
  template.sheets["부서표"].item="B";
  assert.ok((await inspectWorkbook(file,2028,template,"x")).errors.length);
});

test("H04B: concurrent imports and confirmation, reservations, snapshots, edits and copies",async()=>{
  const demo=createDemo("a"), api=demo.api, client=budgetClient(api,2027,"a");
  const file=await xlsx(await comparisonBook());
  const attempts=await Promise.allSettled([client.upload(file),client.upload(file)]);
  assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);
  const p=(attempts.find(x=>x.status==="fulfilled") as PromiseFulfilledResult<Preview>).value;
  assert.deepEqual(p.errors,[]);
  assert.equal((await client.list()).pending?.digest,p.digest);
  const legacy=new FormData();
  legacy.set("year","2027");legacy.set("file",file);
  await assert.rejects(api("/api/v1/erp/budget-imports/",{method:"POST",body:legacy}),/동일/);
  p.lines[0].budget=1;
  const create=()=>client.post("save",{digest:p.digest});
  const draft=await create();
  await assert.rejects(create());
  await assert.rejects(client.upload(file));
  assert.deepEqual(sum(draft.lines),{closed:61000,previous:122000,forecast:183000,budget:610000});
  const initial={id:draft.id,revision:1};
  const edit=(changes:object[])=>client.post("edit",{...initial,reason:"합성 조정",changes});
  await assert.rejects(edit([{key:"관리!3",budget:1},{key:"관리!4",budget:-1}]));
  assert.deepEqual((await client.list()).plans[0],draft);
  const updated=await edit([{key:"관리!3",budget:12000}]);
  await assert.rejects(edit([{key:"관리!3",budget:0}]),/409/);
  assert.equal(updated.events[1].changes[0].before.budget,10000);
  const confirm=()=>client.post("confirm",{id:draft.id,revision:2});
  await assert.rejects(confirm(),/권한/);
  demo.switchUser(3);
  await assert.rejects(edit([{key:"관리!3",budget:0}]),/권한/);
  const results=await Promise.allSettled([confirm(),confirm()]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  const original=(await client.list()).plans[0];
  assert.equal(original.status,"CONFIRMED");
  const get=async(id:number)=>api<any>("/api/v1/erp/budgets/?version_id="+id);
  const ledger=await get(original.versionId!);
  assert.equal(ledger.lines.reduce((n:number,l:any)=>n+l.amount,0),612000);
  demo.switchUser(6);
  const base={id:original.id,revision:original.revision};
  await assert.rejects(client.post("edit",{...base,reason:"수정",changes:[{key:"관리!3",budget:0}]}));
  const config=await client.list();
  config.template.links["관리!3"]={department:"새 조직",item:"새 월세",account:"새 계정"};
  await client.post("template",{template:config.template,revision:config.templateRevision});
  await assert.rejects(client.post("template",{template:config.template,revision:config.templateRevision}),/409/);
  const next=budgetClient(api,2028,"a");
  const copy=await next.post("copy",base);
  const rent=copy.lines.find(l=>l.key==="관리!3")!;
  assert.deepEqual([rent.item,rent.department,rent.previous,rent.budget,rent.forecast],["새 월세","새 조직",12000,12000,null]);
  assert.equal((await next.list()).plans.length,1);
  await assert.rejects(next.post("copy",base));
  await assert.rejects(next.post("edit",{...base,reason:"다른 연도",changes:[]}));
  const supplement=await client.post("supplement",base);
  const revised=await client.post("edit",{id:supplement.id,revision:1,reason:"증액",changes:[{key:"관리!3",budget:15000}]});
  demo.switchUser(3);
  const confirmed=await client.post("confirm",{id:revised.id,revision:2});
  assert.equal(confirmed.kind,"SUPPLEMENT");
  assert.equal(sum(confirmed.lines).budget,615000);
  assert.equal((await get(confirmed.versionId!)).lines.reduce((n:number,l:any)=>n+l.amount,0),615000);
  assert.deepEqual((await client.list()).plans[0],original);
  assert.deepEqual((await get(original.versionId!)).lines,ledger.lines);
  assert.equal((await next.list()).plans.length,1);
});

test("H04B: bound church, year and role cannot be replaced in direct API calls",async()=>{
  const a=createDemo("a"),b=createDemo("b");
  const ca=budgetClient(a.api,2027,"a"),cb=budgetClient(b.api,2027,"b");
  const template=structuredClone(standardTemplate);
  template.name="가상 교회 A";
  await ca.post("template",{template,revision:1});
  assert.equal((await ca.list()).template.name,template.name);
  assert.equal((await cb.list()).template.name,standardTemplate.name);
  await assert.rejects(budgetClient(a.api,2027,"b").list());
  await assert.rejects(ca.post("template",{church:"b",template,revision:2}));
  const file=await xlsx(await comparisonBook());
  const prepared=await ca.upload(file);
  await assert.rejects(cb.post("save",{digest:prepared.digest}));
  const plan=await ca.post("save",{digest:prepared.digest});
  await assert.rejects(cb.post("edit",{id:plan.id,revision:1,changes:[]}));
  assert.equal((await cb.list()).plans.length,0);
  a.switchUser(1);
  assert.equal((await ca.list()).plans.length,1);
  await assert.rejects(ca.post("template",{template,revision:2,approve:true}));
  await assert.rejects(ca.upload(file));
  await assert.rejects(ca.post("confirm",{id:plan.id,revision:1}));
  const scoped=planningHost("c",emptyState(),year=>({actor:1,view:year===2028,edit:true,approve:false}));
  await assert.rejects(budgetClient(scoped,2027,"c").list());
  await assert.rejects(budgetClient(scoped,2027,"c").upload(file));
  assert.equal((await budgetClient(scoped,2028,"c").list()).plans.length,0);
});

import { approvalFields } from "../src/paymentReview";
test("H04B: OS H02 timestamps, department keys and incompatible receipts",()=>{
  const data={departmentId:"education",approvalStatus:"APPROVED",approvedAt:"2027-01-01T15:01:00Z",
    paidAt:"2027-01-05T01:23:00Z",status:"PAID",amount:100,paidAmount:100};
  assert.deepEqual(approvalFields(data),{department_id:"education",approved_on:"2027-01-02"});
  assert.ok(matchesApproval(approvalFields(data),{...emptyFilter,department:"education"}));
  assert.throws(()=>checkPaymentReceipt({code:"UNSUPPORTED",expense:{id:31,status:"PAID"},
    payment:{amount:100,reference:"ref",expenseId:31}},31,100,"ref"));
  for(const patch of [{approvalStatus:"REJECTED"},{approvedAt:undefined},{approvedAt:"2027-02-29T00:00:00Z"}])
    assert.equal(approvalFields({...data,...patch}).approved_on,undefined);
  for (const result of [{expense:data},{error:"거부"},{code:"UNSUPPORTED"},{ok:true}])
    assert.throws(()=>checkPaymentReceipt(result,31,100,"ref"));
});

test("H04B: reject missing summary and verify source row reconciliation",async()=>{
  const book=await comparisonBook();
  const file=await xlsx(book);
  const d=budgetClient(createDemo().api);
  const p=await d.upload(file);
  assert.deepEqual(p.errors,[]);
  for (const [sheet,row,n] of [["수입예산",12,8],["관리",10,7],["교육",16,13],
    ["예산안 총괄표",11,8],["예산안 총괄표",12,2],["예산안 총괄표",18,7],
    ["예산안 총괄표",56,6],["예산안 총괄표",64,7],["예산안 총괄표",72,53],["예산안 총괄표",73,-45]] as const) {
    const ref=p.checks.find(c=>c.sheet===sheet && c.row===row)!;
    assert.deepEqual(ref.original,ref.calculated);
    assert.equal(ref.original.budget,10000*n,sheet+"!"+row);
  }
  await d.post("cancel",{digest:p.digest});
  await assert.rejects(d.post("save",{digest:p.digest}));
  assert.equal((await d.upload(file)).digest,p.digest);
  await d.post("cancel",{digest:p.digest});
  book.removeWorksheet(book.worksheets[0].id);
  const bad=await d.upload(await xlsx(book));
  assert.ok(bad.errors.includes("예산 총괄표 누락"));
  await assert.rejects(d.post("save",{digest:bad.digest}));
});

test("H04B: pending reservations and execution floor protect active version on failed supplements",async()=>{
  const state=emptyState();
  const apiForCopy=planningHost("demo",state,()=>({actor:7,view:true,edit:true,approve:true}));
  const client=budgetClient(apiForCopy);
  const p=await client.upload(await xlsx(await comparisonBook()));
  const draft=await client.post("save",{digest:p.digest});
  const base=await client.post("confirm",{id:draft.id,revision:1});
  const sup=await client.post("supplement",{id:base.id,revision:2});
  const current=state.versions.find(v=>v.id===base.versionId)!;
  const rent=current.lines.find(l=>l.item_code==="관리!3")!;
  rent.reserved_amount=1000;
  const confirm=(revision:number)=>client.post("confirm",{id:sup.id,revision});
  await assert.rejects(confirm(1),/미지급/);
  rent.reserved_amount=0;
  rent.executed_amount=1000;
  const edit=(revision:number,budget:number)=>client.post("edit",{id:sup.id,revision,reason:"합성",changes:[{key:"관리!3",budget}]});
  await edit(1,999);
  await assert.rejects(confirm(2),/집행액/);
  assert.equal(current.status,"ACTIVE");
  assert.equal((await client.list()).plans[1].status,"DRAFT");
  await edit(2,11000);
  const approved=await confirm(3);
  assert.equal(current.status,"CLOSED");
  const after=state.versions.find(v=>v.id===approved.versionId)!.lines.find(l=>l.item_code==="관리!3")!;
  assert.equal(after.available_amount,10000);
  assert.equal(after.executed_amount,1000);
  const next=budgetClient(apiForCopy,2028);
  await assert.rejects(next.post("copy",{id:base.id,revision:2}),/409/);
  const copied=await next.post("copy",{id:approved.id,revision:approved.revision});
  assert.equal(copied.lines.find(l=>l.key==="관리!3")!.actual,1000);
});
