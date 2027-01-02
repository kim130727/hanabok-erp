import test from "node:test";
import assert from "node:assert/strict";
import Excel from "exceljs";
import { createDemo } from "../demo/flow";
import { emptyState } from "../functions/flow";
import { offeringHost } from "../functions/offeringHost";
import { prefix, net, remaining, type Entry, type Preview, type View } from "../src/offerings";
import type { RequestApi } from "../src/workspace";
import type { Plan } from "../src/budgetPlan";
import { comparisonBook, xlsx } from "./budget-fixture.mjs";

const day = "2027-01-03";
function entry(external: string, amount = 300000, patch: Partial<Entry> = {}): Entry {
  return {
    date: day,
    service: "오전",
    method: "계좌",
    external,
    amount,
    payer: "합성입금",
    anonymous: false,
    ...patch,
  };
}
function client(d = createDemo("A"), church = "A", api = d.api) {
  let sequence = 0;
  const path = (action: string, week = day) => prefix + action + "?church=" + church + "&week=" + week;
  const list = (week = day) => api<View>(path("list", week));
  const send = async (action: string, b: object = {}, week = day) => {
    const revision = (await list(week)).revision;
    return api(path(action, week), {
      method: "POST",
      body: JSON.stringify({ revision, request: "req-" + ++sequence, ...b }),
    });
  };
  const receipt = async (e = entry("a")) => {
    await send("receive", { entries: [e] });
    return (await list()).rows[0].id;
  };
  const preview = (file: File) => {
    const body = new FormData();
    body.set("file", file);
    return api<Preview>(path("preview"), { method: "POST", body });
  };
  const donor = async () => {
    await send("donor", { kind: "교인", memberId: 101 });
    return (await list()).donors[0].id;
  };
  return { list, send, receipt, preview, donor, d, path };
}
const refund = { date: day, amount: 50000, reason: "착오" };
const cash = { cash: 0, bank: 300000 };
test("H04C 01 single receipt, two distributions", async () => {
  const c = client(),
    id = await c.receipt();
  await c.send("allocate", { id, type: "십일조", amount: 200000 });
  assert.equal((await c.list()).summary.unassigned, 100000);
  await c.send("allocate", { id, type: "선교헌금", amount: 100000 });
  const { rows, summary: s } = await c.list();
  assert.deepEqual(
    [rows.length, rows[0].allocations.length, s.gross, s.net, s.allocated, s.unassigned],
    [1, 2, 300000, 300000, 300000, 0],
  );
});
test("H04C 02 anonymous split keeps cash and fund basis", async () => {
  const c = client(),
    id = await c.receipt(entry("s", 500000, { anonymous: true, method: "현금" }));
  await c.send("allocate", { id, type: "감사헌금", amount: 500000, fund: 1 });
  const donor = await c.donor();
  await c.send("split", { id, amount: 100000, donor, reason: "본인 확인" });
  const { rows, summary: s } = await c.list();
  assert.deepEqual(rows.map(net), [400000, 100000]);
  assert.deepEqual(
    [s.cash, s.gross, s.net, s.byFund[1], rows[1].parent, rows[1].donor],
    [500000, 500000, 500000, 500000, id, donor],
  );
  assert.equal(rows[0].receipt, "개인 발급 제외");
  assert.equal(rows[1].receipt, "검토 대기");
});
test("H04C 03 no automatic link for names or relatives, track relinking", async () => {
  const c = client();
  await c.send("receive", {
    entries: [entry("a", 10, { payer: "합성가" }), entry("b", 20, { payer: "가족입금" })],
  });
  const { members, rows } = await c.list();
  assert.equal(members[0].name, members[1].name);
  assert.ok(rows.every((r) => r.status === "확인 대기" && !r.donor));
  const id = rows[1].id,
    donor = await c.donor();
  await c.send("link", { id, donor, status: "확인 완료", reason: "대면 확인" });
  await c.send("link", { id, status: "보류", reason: "재검토" });
  await c.send("donor", { kind: "기업", name: "합성기업" });
  const second = (await c.list()).donors[1].id;
  await c.send("link", { id, donor: second, status: "확인 완료", reason: "증빙 확인" });
  const r = (await c.list()).rows[1];
  assert.deepEqual(
    r.events.map((e) => e.donor),
    [undefined, donor, undefined, second],
  );
  assert.ok(r.events.every((e) => e.actor === 6 && e.at && e.reason));
  assert.equal(r.external, rows[1].external);
});
test("H04C 04 four independent weekly deposits remain", async () => {
  const c = client();
  let total = 0,
    n = 0;
  for (const date of [day, "2027-01-10", "2027-01-17", "2027-01-24"]) {
    await c.send("receive", { entries: [entry("w" + n, 100000, { date })] }, date);
    const v = await c.list(date);
    total += v.summary.net;
    n += v.rows.length;
    assert.equal(v.rows[0].candidates.length, 0);
  }
  assert.deepEqual([total, n], [400000, 4]);
});
test("H04C 05 real workbook preview, concurrent import, digest and external key", async () => {
  const c = client(),
    wb = new Excel.Workbook(),
    sh = wb.addWorksheet("합성");
  sh.addRows([
    ["일자", "예배", "수단", "입금자", "금액", "거래ID"],
    [day, "오전", "계좌", "합성입금", "300,000", "tx"],
  ]);
  const file = await xlsx(wb),
    p = await c.preview(file);
  assert.equal(p.rows[0].source.row, 2);
  assert.equal((await c.list()).rows.length, 0);
  const save = () => c.send("import", { digest: p.digest });
  assert.equal(
    (await Promise.allSettled([save(), save()])).filter((r) => r.status === "fulfilled").length,
    1,
  );
  await assert.rejects(c.preview(file));
  await assert.rejects(save());
  await assert.rejects(c.receipt(entry("tx")));
  assert.equal((await c.list()).rows.length, 1);
  assert.equal((await c.list()).rows[0].source?.digest, p.digest);
  sh.getCell("F2").value = "tx2";
  const other = await c.preview(await xlsx(wb));
  assert.equal(other.rows[0].candidates?.length, 1);
  await c.send("import", { digest: other.digest });
  assert.equal((await c.list()).rows.length, 2);
});
test("H04C 06 partial refund, reversal detail, issued correction and full cancellation", async () => {
  const api = offeringHost(
    "A",
    emptyState(),
    () => ({ actor: 6, rights: { view: true, enter: true, edit: true, refund: true, close: true } }),
    () => [],
    () => "synthetic-issue",
  );
  const c = client(undefined, "A", api),
    id = await c.receipt();
  await c.send("allocate", { id, type: "감사헌금", amount: 280000 });
  await c.send("refund", { id, ...refund });
  const { summary: s, rows } = await c.list();
  assert.deepEqual(
    [s.gross, s.returned, s.net, s.allocated, s.unassigned],
    [300000, 50000, 250000, 250000, 0],
  );
  assert.equal(rows[0].events.at(-1)?.reversed?.[0].amount, 30000);
  assert.equal(rows[0].correction, "synthetic-issue");
  assert.equal(rows[0].receipt, "정정 대기");
  await c.send("refund", { id, ...refund, amount: 250000 });
  assert.equal((await c.list()).summary.net, 0);
});
test("H04C 07 over-allocation, duplicate and concurrent refund", async () => {
  const c = client(),
    id = await c.receipt();
  await assert.rejects(c.send("allocate", { id, type: "감사헌금", amount: 300001 }));
  await assert.rejects(c.send("refund", { id, ...refund, amount: 300001 }));
  const run = () => c.send("refund", { id, ...refund, request: "R" });
  const result = await Promise.allSettled([run(), run()]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(run());
  assert.equal((await c.list()).summary.net, 250000);
});
test("H04C 08 unresolved excluded, other income and purpose pending", async () => {
  const c = client(),
    id = await c.receipt();
  await c.send("allocate", { id, type: "참가비", amount: 100000 });
  await assert.rejects(c.send("allocate", { id, type: "외부전달", amount: 200000 }));
  await c.send("allocate", { id, type: "외부전달", amount: 200000, fund: 1, purpose: "합성용도" });
  const { rows, summary } = await c.list();
  assert.equal(summary.other, 100000);
  assert.equal(rows[0].receipt, "개인 발급 제외");
  await c.send("review", { id, reason: "확인 중" });
  await c.send("close", cash);
  assert.equal((await c.list()).history[0].summary.net, 300000);
});
test("H04C 09 weekly cash, bank, issue and reason controls", async () => {
  const c = client(),
    id = await c.receipt();
  await assert.rejects(c.send("close", cash));
  await c.send("review", { id, reason: "배분 대기" });
  await assert.rejects(c.send("close", { bank: 0, cash: 300000 }));
  await assert.rejects(c.send("close", { bank: 299999, cash: 0 }));
  await c.send("close", cash);
  assert.equal((await c.list()).history[0].rows[0].review?.actor, 6);
});
test("H04C 10 tenant isolation, restricted API, minimum display and grants", async () => {
  const a = client(),
    b = client(createDemo("B"), "B"),
    id = await a.receipt();
  await a.send("type", { name: "장학헌금" });
  assert.ok(!(await b.list()).types.includes("장학헌금"));
  assert.equal((await b.list()).rows.length, 0);
  await assert.rejects(client(a.d, "B").list());
  await assert.rejects(b.send("refund", { id, ...refund }));
  await assert.rejects(a.send("refund", { church: "B", id, ...refund }));
  assert.ok(!JSON.stringify(await a.list()).includes("합성입금"));
  for (const n of [1, 2, 7]) {
    a.d.switchUser(n);
    await assert.rejects(a.list());
    await assert.rejects(a.d.api(a.path("receive"), { method: "POST", body: "{}" }));
  }
  a.d.switchUser(5);
  assert.deepEqual((await a.list()).members, []);
  await assert.rejects(a.send("receive", { entries: [entry("y")] }));
  a.d.switchUser(3);
  await assert.rejects(a.send("refund", { id, ...refund }));
  await assert.rejects(a.send("review", { id, reason: "사유" }));
  await assert.rejects(a.send("close", cash));
  a.d.switchUser(4);
  await assert.rejects(a.send("allocate", { id, type: "십일조", amount: 1 }));
});
test("H04C 11 reopen with reason preserves original snapshot", async () => {
  const c = client(),
    id = await c.receipt();
  await c.send("review", { id, reason: "미확인" });
  await c.send("close", cash);
  const before = (await c.list()).history[0];
  await assert.rejects(c.send("refund", { id, ...refund }));
  await assert.rejects(c.receipt(entry("y")));
  await assert.rejects(c.send("reopen", { reason: "" }));
  await c.send("reopen", { reason: "근거 확인" });
  await c.send("refund", { id, ...refund });
  await c.send("review", { id, reason: "확인 대기" });
  await c.send("close", { cash: 0, bank: 250000 });
  const h = (await c.list()).history;
  assert.equal(h.length, 2);
  assert.deepEqual(h[0].rows, before.rows);
  assert.deepEqual([h[0].summary.net, h[1].summary.net], [300000, 250000]);
});
test("H04C 12 link actual H04B approved version and fund exactly once", async () => {
  const c = client(),
    api = c.d.api;
  const post = <T>(action: string, b: object) =>
    api<T>("/api/v1/erp/planning/" + action + "?year=2027", {
      method: "POST",
      body: b instanceof FormData ? b : JSON.stringify(b),
    });
  const form = new FormData();
  form.set("file", await xlsx(await comparisonBook()));
  const p = await post<{ digest: string }>("preview", form);
  const draft = await post<Plan>("save", { digest: p.digest });
  c.d.switchUser(3);
  const base = await post<Plan>("confirm", { id: draft.id, revision: 1 });
  c.d.switchUser(6);
  const budget = (await c.list()).income.find((b) => b.version === base.versionId)!;
  assert.equal(budget.report, base.lines.find((l) => l.direction === "INCOME")!.report);
  const original = await api("/api/v1/erp/budgets/?version_id=" + base.versionId);
  const id = await c.receipt();
  const allocation = { id, type: "지정헌금", purpose: "모의 지정", fund: 1, budget, amount: 300000 };
  await assert.rejects(c.send("allocate", { ...allocation, budget: { ...budget, version: 0 } }));
  await c.send("allocate", allocation);
  await c.send("refund", { id, ...refund });
  const s = (await c.list()).summary;
  assert.deepEqual(
    [s.net, s.byFund[1], s.byType["지정헌금"], ...Object.values(s.byBudget)],
    [250000, 250000, 250000, 250000],
  );
  assert.equal((await api<any>("/api/v1/erp/funds/")).funds[0].ending_balance, 250000);
  assert.deepEqual(await api("/api/v1/erp/budgets/?version_id=" + base.versionId), original);
});
test("H04C atomic batch, stale write and invalid fields", async () => {
  const c = client();
  for (const patch of [
    { amount: 0 },
    { amount: -1 },
    { amount: 0.1 },
    { amount: Number.MAX_SAFE_INTEGER + 1 },
    { external: "" },
    { payer: "" },
    { service: "" },
    { date: "2027-02-29" },
    { method: "기타" },
  ]) {
    await assert.rejects(
      c.send("receive", { entries: [entry("valid"), { ...entry("bad"), ...patch }] }),
    );
  }
  assert.equal((await c.list()).rows.length, 0);
  const receive = () => c.send("receive", { entries: [entry("same")] });
  assert.equal(
    (await Promise.allSettled([receive(), receive()])).filter((r) => r.status === "fulfilled").length,
    1,
  );
  await assert.rejects(c.send("type", { name: "추가", revision: 0 }), /409/);
  assert.equal(remaining((await c.list()).rows[0]), 300000);
});

test("H04C existing v1 records share the close guard and ledger totals", async () => {
  const c = client();
  const legacy = (key: string) =>
    c.d.api("/api/v1/erp/donations/", {
      method: "POST",
      body: JSON.stringify({
        external: key,
        donated_date: day,
        donor_label: "합성입금",
        method: "계좌",
        allocations: [{ amount: 300000, fund_id: 1 }],
      }),
    });
  await legacy("v1");
  await assert.rejects(legacy("v1"));
  const v = await c.list();
  assert.equal(v.summary.net, 300000);
  assert.equal(v.summary.byFund[1], 300000);
  await c.send("review", { id: v.rows[0].id, reason: "대기" });
  await c.send("close", cash);
  await assert.rejects(legacy("v2"));
  assert.equal((await c.list()).summary.net, 300000);
  c.d.switchUser(7);
  await assert.rejects(legacy("v3"));
  await assert.rejects(c.d.api("/api/v1/erp/donations/"));
});
test("H04C bad workbook rows cannot commit, no cross-actor preview reuse", async () => {
  const c = client(),
    wb = new Excel.Workbook(),
    sh = wb.addWorksheet("합성");
  sh.addRows([
    ["수납일", "예배명", "수납수단", "입금자명", "헌금액", "거래번호"],
    [day, "오전", "계좌", "합성입금", "20,000", "a"],
    [day, "오전", "계좌", "합성입금", "2,00", "b"],
  ]);
  const invalid = await c.preview(await xlsx(wb));
  assert.ok(invalid.rows[1].error);
  await assert.rejects(c.send("import", { digest: invalid.digest }));
  assert.equal((await c.list()).rows.length, 0);
  sh.getCell("E3").value = 20000;
  const p = await c.preview(await xlsx(wb));
  c.d.switchUser(3);
  await assert.rejects(c.send("import", { digest: p.digest }));
  c.d.switchUser(6);
  await c.send("import", { digest: p.digest });
  const { summary: s, rows } = await c.list();
  assert.deepEqual([s.net, rows.length, rows[1].candidates.length], [40000, 2, 1]);
  assert.ok(!JSON.stringify(p).includes("합성입금"));
});
test("H04C external donors, types and non-gift income stay out of personal receipts", async () => {
  const c = client();
  for (const kind of ["방문자", "외부 개인", "기업", "단체"]) {
    await c.send("donor", { kind, name: "합성가" });
  }
  const donors = (await c.list()).donors;
  assert.equal(new Set(donors.map((d) => d.id)).size, 4);
  const id = await c.receipt();
  await c.send("link", { id, donor: donors[0].id, status: "확인 완료", reason: "합성 확인" });
  for (const type of ["참가비", "판매대금", "이자"])
    await c.send("allocate", { id, type, amount: 100000 });
  assert.equal((await c.list()).summary.other, 300000);
  assert.ok((await c.list()).rows[0].allocations.every((a) => a.eligibility === "제외"));
  assert.equal((await c.list()).rows[0].receipt, "개인 발급 제외");
});
