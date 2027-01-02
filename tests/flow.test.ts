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
      return new Response(JSON.stringify({ ok: true }), {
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
