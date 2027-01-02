import test from "node:test";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { createDemo } from "../demo/flow";
import { financeHost } from "../functions/financeHost";
import { emptyState } from "../functions/flow";
import { rollup, financePath, reportTable, titles, type BookView } from "../src/financeReport";
import { workbook } from "../src/reportExport";
import { prefix, type View } from "../src/offerings";
import { base, format, type Center } from "../src/receiptCenter";
import { comparisonBook, xlsx } from "./budget-fixture.mjs";
import type { Plan, Preview } from "../src/budgetPlan";

const year = 2029,
  date = "2029-01-07",
  secret = "SYNTH_PRIVATE";
function fixture() {
  const d = createDemo("A"),
    api = d.api;
  let sequence = 0;
  const user = (id: number) => d.switchUser(id);
  const post = <T = any>(url: string, b: object) =>
    api<T>(url, { method: "POST", body: b instanceof FormData ? b : JSON.stringify(b) });
  const path = (a: string, m = 0, y = year) => financePath + a + "?church=A&year=" + y + "&month=" + m;
  const view = (m = 0, y = year, edition = 0) =>
    api<BookView>(path("list", m, y) + "&edition=" + edition);
  const report = async (m = 0, y = year, edition = 0) => (await view(m, y, edition)).current!;
  const cmd = (a: string, b: object = {}, m = 0, y = year) =>
    post(path(a, m, y), { request: "r" + ++sequence, ...b });
  const close = async (m = 0) => {
    user(4);
    await cmd("close", {}, m);
    user(6);
  };
  const week = (a: string) => prefix + a + "?week=" + date;
  const weekly = async (a: string, b: object = {}) =>
    post(week(a), {
      revision: (await api<View>(week("list"))).revision,
      request: "w" + ++sequence,
      ...b,
    });
  async function receive(refund = 0, bank = false, fund = 1) {
    await weekly("donor", { kind: "교인", memberId: 101 });
    await weekly("receive", {
      entries: [
        {
          date,
          service: secret,
          payer: secret,
          method: bank ? "계좌" : "현금",
          amount: 300000,
          anonymous: false,
          external: secret,
        },
      ],
    });
    const v = await api<View>(week("list")),
      id = v.rows[0].id;
    for (const [amount, type] of [
      [200000, "십일조"],
      [100000, "선교헌금"],
    ])
      await weekly("allocate", { id, type, amount, fund });
    await weekly("link", { id, status: "확인 완료", reason: secret, donor: v.donors[0].id });
    if (refund)
      await weekly("refund", {
        id,
        amount: refund,
        date,
        reason: secret,
        allocation: (await api<View>(week("list"))).rows[0].allocations[1].id,
      });
    await weekly("close", { cash: bank ? 0 : 300000 - refund, bank: bank ? 300000 - refund : 0 });
    return id;
  }
  const budget = (a: string, b: object) => post<Plan>("/api/v1/erp/planning/" + a + "?year=" + year, b);
  const upload = async (b: Excel.Workbook, plan?: string) => {
    const f = new FormData();
    f.set("file", await xlsx(b));
    if (plan) f.set("plan", plan);
    return post<any>("/api/v1/erp/planning/" + (plan ? "compare" : "preview") + "?year=" + year, f);
  };
  async function setup() {
    const p: Preview = await upload(await comparisonBook(year));
    assert.deepEqual(p.errors, []);
    const dr = await budget("save", { digest: p.digest });
    await budget("edit", {
      id: dr.id,
      revision: 1,
      changes: [{ key: "관리!3", budget: 500000 }],
      reason: "기초",
    });
    user(3);
    const confirmed = await budget("confirm", { id: dr.id, revision: 2 });
    user(6);
    return confirmed;
  }
  const move = (kind: string, amount = 100000, from = 1, to = 0) =>
    cmd("move", { kind, date, amount, from, to, reason: secret });
  async function complete() {
    await cmd("post");
    await close(1);
    await close();
  }
  return {
    user,
    d,
    api,
    post,
    view,
    report,
    cmd,
    close,
    receive,
    budget,
    upload,
    setup,
    move,
    complete,
    weekly,
  };
}
test("H04E 01 partial, simultaneous duplicate and reservation floor", async () => {
  const c = fixture();
  const pay = () => c.d.payments.confirm(31, 100000, "P1");
  const results = await Promise.allSettled([pay(), pay()]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const r = await c.report(0, 2026),
    b = r.budgets[0];
  assert.deepEqual([b.approved, b.reserved, b.executed, b.available], [1000000, 200000, 100000, 700000]);
  await assert.rejects(c.d.payments.confirm(31, 200001, "P2"));
});
test("H04E 02 final settlement, reversal, no double deduction", async () => {
  const c = fixture();
  await c.d.payments.confirm(31, 100000, "P1");
  await c.d.payments.confirm(31, 200000, "P2");
  const b = (await c.report(0, 2026)).budgets[0];
  assert.deepEqual([b.executed, b.reserved, b.available], [300000, 0, 700000]);
  const cancel = () => c.cmd("void", { key: "P2", reason: "취소" }, 0, 2026);
  await cancel();
  await assert.rejects(cancel());
  await c.cmd("post", {}, 0, 2026);
  const r = await c.report(0, 2026);
  assert.equal(r.expense, 100000);
  assert.equal(r.budgets[0].available, 700000);
  assert.equal(r.entries, 3);
});
test("H04E 03 split, bank match and source journal", async () => {
  const c = fixture();
  const id = await c.receive(0, true);
  const r = await c.report();
  assert.equal(r.income, 300000);
  assert.equal(r.traces.length, 2);
  assert.equal(r.traces[0].source, id);
  assert.ok(r.issues.some((x) => x.includes("은행")));
  await c.post("/api/v1/erp/bank-reconciliations/", {
    external_key: secret,
    tx_date: date,
    amount: 300000,
  });
  await c.cmd("post");
  const v = await c.report();
  assert.equal(v.bank, 300000);
  assert.deepEqual(v.issues, []);
  assert.equal(v.entries, 1);
});
test("H04E 04 refund in ledger, fund, journal, summary, original source", async () => {
  const c = fixture();
  await c.receive(50000);
  await c.cmd("post");
  const r = await c.report();
  assert.deepEqual(
    [r.income, r.funds[1].ending, r.fundGap, r.difference, r.entries],
    [250000, 250000, 0, 0, 2],
  );
  assert.ok(r.traces.some((t) => t.kind === "반환" && t.related && t.week && t.allocation));
  assert.equal(reportTable(r, 0).rows[0][1], 250000);
});
test("H04E 05 existing valid and pending receipts never become additional revenue", async () => {
  const c = fixture();
  await c.receive();
  const path = (a: string) => base + a + "?year=2029";
  const get = () => c.api<Center>(path("list"));
  let n = 0;
  const send = async (a: string, b: object) =>
    c.post(path(a), { ...b, request: "rr" + ++n, revision: (await get()).revision });
  await send("config", {
    name: "합성",
    manager: "합성",
    rule: "TEST",
    form: format,
    verified: true,
    proof: secret,
  });
  for (const l of (await get()).items)
    await send("review", { key: l.key, status: "대상", reason: secret });
  const [x, y] = (await get()).items;
  await send("migrate", {
    key: x.key,
    amount: 200000,
    channel: "전자",
    external: secret,
    proof: secret,
  });
  c.user(4);
  await send("approve", { key: y.key, amount: 100000 });
  const r = await c.report();
  assert.deepEqual([r.valid, r.pending, r.income], [200000, 100000, 300000]);
});
test("H04E 06 opening, designated receipt, use and external transfer", async () => {
  const c = fixture();
  await c.post("/api/v1/erp/funds/", { name: "지정", code: "F2", opening_balance: 1000000 });
  await c.receive(0, false, 2);
  await c.move("기금 사용", 200000, 2);
  await c.move("외부 대체", 100000, 2);
  await c.cmd("post");
  const r = await c.report(),
    f = r.funds[2];
  assert.deepEqual(
    [f.opening, f.increase, f.used, f.outgoing, f.ending, r.fundGap],
    [1000000, 300000, 200000, 100000, 1000000, 0],
  );
});
test("H04E 07 interfund conservation", async () => {
  const c = fixture();
  await c.receive();
  await c.move("기금 대체");
  const r = await c.report();
  assert.deepEqual([r.funds[0].ending, r.funds[1].ending, r.fundGap, r.expense], [100000, 200000, 0, 0]);
});
test("H04E 08 account transfers excluded from revenue and expense", async () => {
  const c = fixture();
  await c.move("계좌 이동", 100000, 1, 4);
  await c.cmd("post");
  const r = await c.report();
  assert.deepEqual([r.income, r.expense, r.entries, r.fundGap], [0, 0, 1, 0]);
});
test("H04E 09 transfer preserves approval basis, rejection and resubmission", async () => {
  const c = fixture(),
    original = await c.setup();
  const before = (await c.report()).budget;
  let p = await c.budget("supplement", original);
  const apply = async (a: string, extra: object = {}) =>
    (p = await c.budget(a, { id: p.id, revision: p.revision, reason: "합성 근거", ...extra }));
  const shift = { from: "관리!3", to: "관리!4", amount: 200000 };
  await apply("transfer", shift);
  await apply("submit", { unit: "관리" });
  assert.ok((await c.report()).issues.some((t) => t.includes("처리 필요")));
  await assert.rejects(apply("transfer", shift));
  c.user(3);
  await assert.rejects(apply("confirm"));
  await apply("reject");
  c.user(6);
  await apply("submit", { unit: "관리" });
  c.user(3);
  await apply("review");
  await apply("confirm");
  c.user(6);
  const r = await c.report();
  assert.equal(r.budget, before);
  assert.equal(r.budgets.find((l) => l.code === "관리!3")?.approved, 300000);
  assert.equal(r.budgets.find((l) => l.code === "관리!4")?.approved, 210000);
  assert.equal(p.review?.status, "승인");
});
test("H04E 10 organization dates, previous confirmed snapshot, changed XLSX diff", async () => {
  const c = fixture();
  const original = await c.setup();
  await c.close(1);
  const before = await c.report(1),
    book = await comparisonBook(year);
  book.getWorksheet("관리")!.getCell("F4").value = 12000;
  const diff = await c.upload(book, original.id);
  assert.ok(diff.changes.some((d: any) => d.key === "관리!4" && d.after.budget === 12000));
  let p = await c.budget("supplement", original);
  const act = async (a: string, b: object = {}) =>
    (p = await c.budget(a, { id: p.id, revision: p.revision, reason: "개편", ...b }));
  await assert.rejects(act("organize", { key: "관리!3", unit: 1, date: "2029-02-01" }));
  await act("organize", { key: "관리!3", unit: 2, date: "2029-02-01" });
  await act("submit", { unit: "다음세대부" });
  c.user(3);
  await act("review");
  await act("confirm");
  c.user(6);
  assert.equal((await c.report()).budgets.find((l) => l.code === "관리!3")?.department, "다음세대부");
  assert.deepEqual(await c.report(1), before);
});
test("H04E 11 idempotent posting and unique closures and carry", async () => {
  const c = fixture();
  await c.receive();
  await Promise.all([c.cmd("post"), c.cmd("post")]);
  assert.equal((await c.report()).entries, 1);
  await c.close(1);
  c.user(4);
  await assert.rejects(c.cmd("close", {}, 1));
  await c.close();
  c.user(4);
  await assert.rejects(c.cmd("close"));
  assert.equal((await c.view()).history.length, 1);
  assert.equal((await c.view(0, 2030)).carry, 300000);
});
test("H04E 12 closed month blocks entries and intake via direct requests", async () => {
  const c = fixture();
  await c.receive();
  await c.cmd("post");
  await c.close(1);
  await assert.rejects(c.weekly("reopen", { reason: "변경" }));
  await assert.rejects(c.move("기금 사용"));
  await assert.rejects(
    c.post("/api/v1/erp/journal-entries/", {
      entry_date: date,
      lines: [
        { account_id: 1, debit: 1, credit: 0 },
        { account_id: 2, credit: 1, debit: 0 },
      ],
    }),
  );
  await assert.rejects(
    c.post("/api/v1/erp/bank-reconciliations/", { tx_date: date, external_key: "new", amount: 20 }),
  );
});
test("H04E 13 year correction needs two actors and retains closed edition", async () => {
  const c = fixture();
  await c.receive();
  await c.complete();
  const old = await c.report();
  for (const m of [0, 1]) {
    await c.cmd("request", { reason: "조정" }, m);
    await assert.rejects(c.cmd("reopen", { reason: "승인" }, m));
    c.user(4);
    await c.cmd("reopen", { reason: "승인" }, m);
    c.user(6);
  }
  await c.move("기금 사용", 50000);
  await c.complete();
  const next = await c.report();
  assert.equal(next.edition, 2);
  assert.equal(next.balance, 250000);
  assert.deepEqual(await c.report(0, year, 1), old);
});
test("H04E 14 next opening equals prior closing per fund", async () => {
  const c = fixture();
  await c.receive();
  await c.move("기금 대체");
  await c.complete();
  assert.deepEqual(
    (await c.report(0, 2030)).funds.map((f) => f.opening),
    (await c.report()).funds.map((f) => f.ending),
  );
});
test("H04E 15 same edition across all eight tables", async () => {
  const c = fixture();
  await c.setup();
  await c.receive(50000);
  await c.complete();
  const r = await c.report();
  const tables = titles.map((_, i) => reportTable(r, i));
  assert.ok(tables.every((t) => t.caption.includes("확정 1")));
  assert.equal(tables[0].rows[0][1], 250000);
  assert.equal(
    tables[1].rows.reduce((s, r) => s + Number(r[3]), 0),
    250000,
  );
  assert.equal(tables[7].rows[0][1], 250000);
  assert.equal(
    tables[2].rows
      .filter((_, i) => r.budgets[i].direction === "EXPENSE")
      .reduce((s, row) => s + Number(row[2]), 0),
    r.budget,
  );
  assert.equal(
    tables[3].rows.reduce((s, row) => s + Number(row[2]), 0),
    r.budget,
  );
  assert.equal(tables[4].rows[1][5 + 1], 250000);
  assert.equal(tables[5].rows[0][1], 250000);
  assert.equal(tables[6].rows[1][1], 250000);
});
test("H04E 16 public API and XLSX contain only approved aggregate fields", async () => {
  const c = fixture();
  await c.receive(0, true);
  await c.post("/api/v1/erp/bank-reconciliations/", {
    external_key: secret,
    tx_date: date,
    amount: 300000,
  });
  c.user(5);
  assert.equal((await c.view()).published, undefined);
  c.user(6);
  await c.complete();
  c.user(5);
  const v = await c.view();
  assert.deepEqual(Object.keys(v).sort(), ["publicOnly", "published"]);
  assert.deepEqual(Object.keys(v.published!).sort(), [
    "balance",
    "budget",
    "edition",
    "expense",
    "income",
    "month",
    "year",
  ]);
  assert.throws(() => reportTable(v.published!, 1));
  const bytes = await workbook(reportTable(v.published!, 7));
  const zip = await JSZip.loadAsync(bytes);
  const contents = await Promise.all(Object.values(zip.files).map((f) => f.async("string")));
  assert.doesNotMatch(
    contents.join(""),
    /SYNTH_PRIVATE|hidden="1"|state="hidden"|veryHidden|R\/A-|JE-|<formula|<f>/i,
  );
  const book = new Excel.Workbook();
  await book.xlsx.load(bytes);
  assert.equal(book.worksheets.length, 1);
  assert.equal(book.worksheets[0].state, "visible");
  assert.equal(book.creator, "ERP");
});
test("H04E 17 direct and cross-tenant grants, fiscal boundary", async () => {
  const c = fixture();
  await assert.rejects(c.api(financePath + "list?church=B&year=2029"));
  await assert.rejects(c.view(0, 2025));
  await assert.rejects(c.view(13));
  await assert.rejects(c.cmd("post", { church: "B" }));
  for (const n of [1, 2, 3, 7]) {
    c.user(n);
    await assert.rejects(c.view());
  }
  c.user(5);
  await assert.rejects(c.cmd("post"));
  await assert.rejects(c.cmd("close"));
});
test("H04E 18 reproducible A4 source and XLSX after close", async () => {
  const c = fixture();
  await c.receive(50000);
  await c.complete();
  for (const [index, title] of titles.entries()) {
    const a = reportTable(await c.report(), index),
      b = reportTable(await c.report(0, year, 1), index);
    assert.deepEqual(a, b);
    for (const t of [a, b]) {
      const file = new Excel.Workbook();
      await file.xlsx.load(await workbook(t));
      const s = file.worksheets[0];
      assert.equal(s.name, title);
      assert.equal(s.pageSetup.paperSize, 9);
      assert.deepEqual(
        s
          .getSheetValues()
          .slice(4)
          .map((x: any) => x.slice(1)),
        t.rows,
      );
    }
  }
});
test("H04E missing, altered and duplicate postings block close", async () => {
  const state = emptyState();
  const api = financeHost("test", state, () => ({
    actor: 6,
    view: true,
    edit: true,
    approve: true,
    publicOnly: false,
  }));
  let n = 0;
  const send = (a: string, b: object = {}) =>
    api(financePath + a + "?year=2029&month=1", {
      method: "POST",
      body: JSON.stringify({ request: "r" + ++n, ...b }),
    });
  await assert.rejects(
    send("move", { kind: "계좌 이동", amount: 2, date, from: 1, to: 2, reason: "test" }),
  );
  state.accounts.push({ id: 1, account_type: "ASSET" }, { id: 2, account_type: "ASSET" });
  await send("move", { kind: "계좌 이동", amount: 100, date, from: 1, to: 2, reason: "test" });
  await assert.rejects(send("close"), /누락/);
  await send("post");
  state.entries[0].total_debit = 99;
  await assert.rejects(send("close"), /불일치/);
  state.entries.push(structuredClone(state.entries[0]));
  await assert.rejects(send("close"), /중복/);
});
test("H04E one budget, donation, payment and public annual report agree", async () => {
  const c = fixture();
  const plan = await c.setup();
  const r = await c.report(),
    line = r.budgets.find((b) => b.code === "관리!3")!;
  c.user(1);
  const expense = (
    await c.post("/api/v1/erp/expenses/", {
      title: "합성 교재비",
      budget_version_id: plan.versionId,
      lines: [{ budget_line_id: line.id, amount: 100000, memo: secret }],
    })
  ).expenses[0];
  const doc = await c.post("/api/v1/erp/expenses/" + expense.id + "/submit/", {
    approver_ids: [3],
    consultant_ids: [],
    receiver_ids: [],
  });
  c.user(3);
  const id = doc.approval_document_id;
  const detail = await c.d.portal<any>("detail", { id });
  const approve = () => c.d.portal("approve", { id, rev: detail.rev });
  assert.equal(
    (await Promise.allSettled([approve(), approve()])).filter((t) => t.status === "fulfilled").length,
    1,
  );
  c.user(6);
  await c.d.payments.confirmReviewed(expense.id, 100000, "T-100", { method: "현금", paid_date: date });
  await c.receive(50000, false, undefined);
  await c.complete();
  const result = await c.report();
  assert.deepEqual(
    [result.difference, result.fundGap, result.income, result.expense, result.balance],
    [0, 0, 250000, 100000, 150000],
  );
  for (const [direction, value] of [
    ["INCOME", 250000],
    ["EXPENSE", 100000],
  ]) {
    assert.equal(
      result.budgets.filter((b) => b.direction === direction).reduce((s, b) => s + b.executed, 0),
      value,
    );
  }
  assert.deepEqual(rollup(result.traces, true), [{ date, income: 250000, expense: 100000 }]);
  assert.deepEqual(rollup(result.traces, false), [{ date, income: 250000, expense: 100000 }]);
  c.user(5);
  assert.equal((await c.view()).published!.balance, 150000);
});
test("H04E transaction ID and fund balances on guarded repeated movement", async () => {
  const c = fixture();
  await c.receive();
  const run = () =>
    c.cmd("move", {
      kind: "기금 사용",
      amount: 100000,
      from: 1,
      date,
      request: "fixed",
      reason: "합성",
    });
  await run();
  await assert.rejects(run());
  const f = (await c.api<any>("/api/v1/erp/funds/")).funds[0];
  assert.equal(f.ending_balance, 200000);
  assert.equal((await c.report()).funds[1].ending, 200000);
  await assert.rejects(c.move("기금 사용", 200001));
});
