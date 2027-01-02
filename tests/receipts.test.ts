import test from "node:test";
import assert from "node:assert/strict";
import { createDemo } from "../demo/flow";
import { base, format, totals, type Center } from "../src/receiptCenter";
import { prefix, type View } from "../src/offerings";

const day = "2027-01-03";
const evidence = { reason: "모의 근거", proof: "TEST-EVIDENCE" };
const policy = {
  ...evidence,
  name: "합성 단체",
  manager: "담당 6",
  verified: true,
  rule: "TEST-2027",
  form: format,
};
const review = { status: "대상", ...evidence };
function fixture(church = "A") {
  const d = createDemo(church);
  let seq = 0;
  const actor = (id: number) => d.switchUser(id);
  const weekly = (a: string) => prefix + a + "?week=" + day;
  const ledger = () => d.api<View>(weekly("list"));
  const send = async (action: string, body: object = {}) => {
    actor(6);
    return d.api(weekly(action), {
      method: "POST",
      body: JSON.stringify({ ...body, revision: (await ledger()).revision, request: "L" + ++seq }),
    });
  };
  const url = (action: string, year = 2027) => base + action + "?year=" + year + "&church=" + church;
  const list = (year = 2027) => d.api<Center>(url("list", year));
  const post = async (action: string, b: object = {}) => {
    const revision = (await list()).revision;
    return d.api<any>(url(action), {
      method: "POST",
      body: JSON.stringify({ revision, request: "R" + ++seq, ...b }),
    });
  };
  async function seed(
    amounts = [300000],
    opts: {
      types?: string[];
      anonymous?: boolean;
      unlinked?: boolean;
      split?: boolean;
      legacy?: boolean;
    } = {},
  ) {
    await send("donor", { kind: "교인", memberId: 101 });
    const donor = (await ledger()).donors[0].id;
    const entries = amounts.map((amount, i) => ({
      date: day,
      amount,
      anonymous: !!opts.anonymous,
      external: "TX" + i,
      service: "합성",
      method: "계좌",
      payer: "가족명의",
    }));
    if (opts.legacy)
      await d.api("/api/v1/erp/donations/", {
        method: "POST",
        body: JSON.stringify({
          donated_date: day,
          donor_label: "가상",
          allocations: [{ fund_id: 1, amount: amounts[0] }],
        }),
      });
    else await send("receive", { entries });
    const rows = (await ledger()).rows;
    for (const [i, r] of rows.entries()) {
      const id = r.id;
      if (!opts.legacy)
        await send("allocate", {
          id,
          amount: opts.split ? 200000 : r.amount,
          type: opts.types?.[i] ?? "십일조",
        });
      if (opts.split) await send("allocate", { id, amount: 100000, type: "선교헌금" });
      if (!opts.anonymous && !opts.unlinked)
        await send("link", { id, donor, status: "확인 완료", ...evidence });
      if (r.candidates.length || opts.anonymous || opts.unlinked)
        await send("review", { id, ...evidence });
    }
    const total = amounts.reduce((n, a) => n + a, 0);
    await send("close", { cash: opts.legacy ? total : 0, bank: opts.legacy ? 0 : total });
    await post("config", policy);
    return { id: rows[0].id, donor };
  }
  const judge = async () => {
    actor(6);
    for (const l of (await list()).items)
      if (!l.blocked && l.amount) await post("review", { key: l.key, ...review });
  };
  const approve = async () => {
    actor(4);
    for (const l of (await list()).items)
      if (l.available) await post("approve", { key: l.key, amount: l.available });
  };
  async function pack() {
    actor(6);
    const { id: batch } = await post("generate");
    const result = await post("download", { batch });
    const blob = new Blob([result.text], { type: "application/json" });
    const doc = JSON.parse(await blob.text());
    assert.equal(doc.format, format);
    assert.ok(!result.text.includes("가족명의"));
    await post("wait", { batch });
    for (const row of doc.rows) {
      row.status = "성공";
      row.external = "X" + row.id;
    }
    return doc;
  }
  const result = (doc: object) => post("results", { text: JSON.stringify(doc) });
  const finish = async () => {
    await judge();
    await approve();
    const doc = await pack();
    await result(doc);
    return doc.rows[0].id;
  };
  return { d, actor, send, ledger, list, url, post, seed, judge, approve, pack, result, finish };
}
async function annual() {
  const c = fixture();
  await c.seed([6480000, 100000], { types: ["십일조", "참가비"] });
  await c.judge();
  const key = (await c.list()).items[0].key;
  await c.post("migrate", { key, channel: "종이", amount: 2000000, external: "OLD", ...evidence });
  return { c, key };
}
test("H04D 01 annual gross, other income, valid and available", async () => {
  const { c } = await annual();
  const s = totals((await c.list()).items);
  assert.deepEqual(
    [s.amount, s.excluded, s.target, s.hold, s.valid, s.pending, s.available],
    [6580000, 100000, 6480000, 0, 2000000, 0, 4480000],
  );
});
test("H04D 02 reservations reduce available", async () => {
  const { c, key } = await annual();
  c.actor(4);
  await c.post("approve", { key, amount: 480000 });
  const s = totals((await c.list()).items);
  assert.equal(s.pending, 480000);
  assert.equal(s.available, 4000000);
});
test("H04D 03 split allocation cap and explicit refund destination", async () => {
  const c = fixture(),
    { id } = await c.seed([300000], { split: true });
  await c.finish();
  const v = await c.list();
  assert.equal(totals(v.items).valid, 300000);
  await c.send("reopen", evidence);
  const b = { id, amount: 50000, date: day, ...evidence };
  await assert.rejects(c.send("refund", b));
  await c.send("refund", { ...b, allocation: v.items[0].key });
  assert.deepEqual(
    (await c.list()).items.map((i) => i.amount),
    [150000, 100000],
  );
});
test("H04D 04 confirmed partial correction, cancellation and immutable original", async () => {
  const c = fixture(),
    { id } = await c.seed();
  const receipt = await c.finish();
  await c.send("reopen", evidence);
  await c.send("refund", { id, amount: 50000, date: day, ...evidence });
  await c.send("close", { cash: 0, bank: 250000 });
  const r = (await c.list()).items[0];
  assert.equal(r.status, "정정 대기");
  assert.equal(r.valid, 300000);
  assert.equal(r.returns.length, 1);
  await c.judge();
  const change = { id: receipt, amount: 250000, kind: "정정", ...evidence };
  await c.post("change", change);
  await assert.rejects(c.post("change", change));
  c.actor(4);
  await c.post("resolve", { id: receipt, confirmed: true, ...evidence });
  assert.equal((await c.list()).items[0].valid, 250000);
  await assert.rejects(c.post("resolve", { id: receipt, confirmed: true, ...evidence }));
  c.actor(6);
  await c.post("change", { ...change, kind: "취소" });
  c.actor(4);
  await c.post("resolve", { id: receipt, confirmed: true, ...evidence });
  const v = await c.list();
  assert.equal(v.items[0].valid, 0);
  assert.equal(v.issues[0].original, 300000);
  assert.equal(v.issues[0].phase, "취소");
});
test("H04D 05 split only identified part", async () => {
  const c = fixture(),
    { id, donor } = await c.seed([500000], { anonymous: true });
  await c.send("reopen", evidence);
  await c.send("split", { id, amount: 100000, donor, ...evidence });
  await c.send("review", { id, ...evidence });
  await c.send("close", { cash: 0, bank: 500000 });
  await c.judge();
  const s = totals((await c.list()).items);
  assert.deepEqual([s.amount, s.target, s.hold], [500000, 100000, 400000]);
});
test("H04D 06 unresolved family or identical names never match", async () => {
  const c = fixture();
  await c.seed([100, 100], { unlinked: true });
  assert.ok((await c.list()).items.every((l) => l.blocked && !l.available && !l.donor));
  c.actor(1);
  assert.equal((await c.list()).items.length, 0);
});
test("H04D 07 independent application and withdrawal", async () => {
  const c = fixture();
  await c.seed();
  const id = await c.finish(),
    before = await c.ledger();
  c.actor(1);
  const key = (await c.list()).items[0].key;
  await c.post("apply", { key });
  c.actor(6);
  await c.post("application", { key, status: "보완 요청", reason: "이름 확인" });
  c.actor(1);
  assert.equal((await c.list()).items[0].message, "이름 확인");
  await c.post("apply", { key });
  c.actor(6);
  await c.post("application", { key, status: "처리 완료", ...evidence });
  c.actor(1);
  await c.post("withdraw", { key });
  const v = await c.list();
  assert.equal(v.items[0].application, "미신청");
  assert.equal(v.issues[0].id, id);
  c.actor(6);
  assert.deepEqual(await c.ledger(), before);
});
test("H04D 08 simultaneous approval and idempotent replay", async () => {
  const c = fixture();
  await c.seed();
  await c.judge();
  c.actor(4);
  const key = (await c.list()).items[0].key;
  const go = (request: string) => c.post("approve", { request, key, amount: 300000 });
  const attempts = await Promise.allSettled([go("a"), go("b")]);
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
  await go(attempts[0].status === "fulfilled" ? "a" : "b");
  assert.equal((await c.list()).issues.length, 1);
});
test("H04D 09 result replay adds zero receipts", async () => {
  const c = fixture();
  await c.seed();
  await c.judge();
  await c.approve();
  const doc = await c.pack();
  assert.equal((await c.result(doc)).updated, 1);
  assert.equal((await c.result(doc)).updated, 0);
  assert.equal(totals((await c.list()).items).valid, 300000);
});
test("H04D 10 only explicit failures retry, reconcile unknown manually", async () => {
  const c = fixture();
  await c.seed(Array(10).fill(100));
  await c.judge();
  await c.approve();
  const doc = await c.pack();
  for (const [n, r] of doc.rows.entries())
    if (n >= 7) {
      r.status = n === 9 ? "미확인" : "오류";
      r.external = "";
    }
  await c.result(doc);
  const v = await c.list();
  assert.deepEqual(
    ["발급 완료", "오류", "결과 대기"].map((s) => v.issues.filter((i) => i.phase === s).length),
    [7, 2, 1],
  );
  await c.approve();
  const second = await c.pack();
  assert.equal(second.count, 2);
  assert.equal(second.total, 200);
  await c.post("manual", { ...doc.rows[9], status: "성공", external: "CHECKED", ...evidence });
  assert.equal(totals((await c.list()).items).valid, 800);
});
test("H04D 11 migration external uniqueness and over-issuance", async () => {
  const c = fixture();
  await c.seed();
  await c.judge();
  const key = (await c.list()).items[0].key;
  const m = { key, amount: 150000, channel: "종이", external: "P1", ...evidence };
  await c.post("migrate", m);
  await assert.rejects(c.post("migrate", m));
  await c.post("migrate", { ...m, channel: "전자", external: "E1" });
  c.actor(4);
  await assert.rejects(c.post("approve", { key, amount: 1 }));
});
test("H04D 12 copies have no effect on totals", async () => {
  const c = fixture();
  await c.seed();
  const id = await c.finish();
  const before = totals((await c.list()).items);
  c.actor(1);
  assert.match((await c.post("copy", { id })).text, /테스트용/);
  assert.deepEqual(totals((await c.list()).items), before);
});
test("H04D 13 church, year, approval and self isolation", async () => {
  const c = fixture(),
    other = fixture("B");
  await c.seed();
  const id = await c.finish();
  assert.equal((await other.list()).items.length, 0);
  assert.equal((await c.list(2028)).items.length, 0);
  await assert.rejects(c.d.api(other.url("list")));
  const key = (await c.list()).items[0].key;
  await assert.rejects(c.post("approve", { key, amount: 1 }));
  c.actor(4);
  await assert.rejects(c.post("review", { key, ...review }));
  c.actor(2);
  assert.equal((await c.list()).items.length, 0);
  await assert.rejects(c.post("copy", { id }));
  await assert.rejects(c.post("apply", { key }));
  c.actor(7);
  await assert.rejects(c.list());
});
test("H04D 14 changes after approval require re-review", async () => {
  const c = fixture(),
    { id } = await c.seed();
  await c.judge();
  await c.approve();
  await c.send("reopen", evidence);
  await c.send("refund", { id, date: day, amount: 100, ...evidence });
  await c.send("close", { cash: 0, bank: 299900 });
  await assert.rejects(c.post("generate"));
  const l = (await c.list()).items[0];
  assert.equal(l.status, "재검토");
  assert.equal(l.decision, "보류");
});
test("H04D 15 absent legacy transaction key or ambiguous reply cannot issue", async () => {
  const c = fixture();
  await c.seed([100], { legacy: true });
  const l = (await c.list()).items[0];
  assert.equal(l.blocked, true);
  await assert.rejects(c.post("review", { key: l.key, ...review }));
  const d = fixture();
  await d.seed();
  await d.judge();
  await d.approve();
  const doc = await d.pack();
  doc.rows[0].external = "";
  await assert.rejects(d.result(doc));
  assert.equal((await d.list()).items[0].pending, 300000);
  await assert.rejects(d.post("generate"));
});
test("H04D invalid credentials, formats and mismatched results fail atomically", async () => {
  const c = fixture();
  await c.seed([100, 200]);
  for (const override of [{ verified: false }, { form: "unknown" }]) {
    await c.post("config", { ...policy, ...override });
    await c.judge();
    await assert.rejects(c.approve());
    c.actor(6);
  }
  await c.post("config", policy);
  await c.judge();
  await c.approve();
  const doc = await c.pack();
  doc.rows[1].external = doc.rows[0].external;
  await assert.rejects(c.result(doc));
  doc.rows[1].amount = 0;
  await assert.rejects(c.result(doc));
  assert.equal(totals((await c.list()).items).valid, 0);
});

test("H04D re-open and refund invalidate an unsubmitted batch", async () => {
  const c = fixture();
  const { id } = await c.seed([120, 160]);
  await c.judge();
  await c.approve();
  c.actor(6);
  const { id: batch } = await c.post("generate");
  await c.send("reopen", evidence);
  await c.send("refund", { id, date: day, amount: 120, ...evidence });
  await c.send("close", { cash: 0, bank: 160 });
  await assert.rejects(c.post("download", { batch }));
  const v = await c.list();
  assert.equal(totals(v.items).pending, 0);
  assert.ok(v.items.every((i) => i.status === "재검토"));
});
test("H04D changed member identity, original preserved, full refund clears after confirmed cancellation", async () => {
  const c = fixture(),
    { id, donor } = await c.seed();
  const receipt = await c.finish();
  await c.send("reopen", evidence);
  await c.send("donor", { kind: "교인", memberId: 102 });
  const next = (await c.ledger()).donors[1].id;
  c.actor(1);
  await c.post("apply", { key: (await c.list()).items[0].key });
  await c.send("link", { id, donor: next, status: "확인 완료", ...evidence });
  await c.send("close", { cash: 0, bank: 300000 });
  c.actor(2);
  const moved = await c.list();
  assert.equal(moved.items[0].application, "미신청");
  assert.equal(moved.issues.length, 0);
  assert.equal(moved.items[0].valid, 0);
  await c.judge();
  await c.post("change", { id: receipt, kind: "정정", amount: 300000, ...evidence });
  c.actor(4);
  await c.post("resolve", { id: receipt, confirmed: true, ...evidence });
  const changed = (await c.list()).issues[0];
  assert.deepEqual([changed.originalDonor, changed.donor], [donor, next]);
  c.actor(1);
  assert.equal((await c.list()).items.length, 0);
  await c.send("reopen", evidence);
  await c.send("refund", { id, date: day, amount: 300000, ...evidence });
  await c.send("close", { cash: 0, bank: 0 });
  assert.equal((await c.ledger()).rows[0].correction, receipt);
  await c.post("change", { id: receipt, kind: "취소", ...evidence });
  c.actor(4);
  await c.post("resolve", { id: receipt, confirmed: true, ...evidence });
  c.actor(6);
  assert.equal((await c.ledger()).rows[0].correction, undefined);
  assert.equal(totals((await c.list()).items).valid, 0);
});
test("H04D issuer assignment partitions a receipt and its allocations", async () => {
  const c = fixture();
  await c.seed([300000], { split: true });
  const key = (await c.list()).items[0].key;
  await c.post("assign", { key, to: "SECOND", ...evidence });
  assert.equal((await c.list()).items.length, 0);
  const second = await c.d.api<Center>(c.url("list") + "&issuer=SECOND");
  assert.equal(totals(second.items).amount, 300000);
  assert.equal(second.policies.length, 0);
});
