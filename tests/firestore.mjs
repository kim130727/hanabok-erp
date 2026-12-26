import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execute } from "../functions/store.mjs";
const load = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
const { deleteApp } = load("firebase-admin/app");
const { getFirestore } = load("firebase-admin/firestore");
test("Firestore approval, reservation, audit and concurrent partial payments", async (t) => {
  assert.match(
    process.env.FIRESTORE_EMULATOR_HOST || "",
    /^(127\.0\.0\.1|localhost):8080$/,
  );
  assert.equal(process.env.GCLOUD_PROJECT, "demo-hanabok");
  assert.match(
    process.env.FIREBASE_AUTH_EMULATOR_HOST || "",
    /^(127[.]0[.]0[.]1|localhost):9099$/,
  );
  const { hanabokApi } = await import("../functions/index.mjs");
  const app = load("firebase-admin/app").getApp();
  const db = getFirestore(app);
  t.after(async () => {
    await db.terminate();
    await deleteApp(app);
  });
  for (const id of [1, 2, 3])
    await db.doc("users/u" + id).set({
      id,
      name: "user" + id,
      active: true,
      chair: id === 2,
      finance: id === 3,
    });
  const signup = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-only",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "test@example.invalid",
        password: crypto.randomUUID(),
        returnSecureToken: true,
      }),
    },
  );
  const { localId, idToken } = await signup.json();
  assert.ok(idToken);
  const invoke = async (token) => {
    let status = 200;
    const res = {
      set() {},
      status(n) {
        status = n;
        return this;
      },
      json() {},
    };
    await hanabokApi(
      {
        get: () => token && "Bearer " + token,
        method: "POST",
        path: "/api/eapproval/me",
        url: "/api/eapproval/me",
        body: {},
      },
      res,
    );
    return status;
  };
  assert.equal(await invoke(null), 401);
  assert.equal(await invoke(idToken), 403);
  await db.doc("users/" + localId).set({ id: 5, name: "test", active: true });
  assert.equal(await invoke(idToken), 200);
  const direct = await fetch(
    "http://127.0.0.1:8080/v1/projects/demo-hanabok/databases/(default)/documents/users/u1",
    { headers: { Authorization: "Bearer " + idToken } },
  );
  assert.equal(direct.status, 403);
  const call = (id, path, b) =>
    execute(db, "u" + id, b ? "POST" : "GET", "/api/v1/erp/" + path + "/", b);
  const portal = (id, op, b) =>
    execute(db, "u" + id, "POST", "/api/eapproval/" + op, b);
  await assert.rejects(call(4, "budgets"));
  await portal(1, "profile", { role: "FINANCE", full_name: "user1" });
  await assert.rejects(call(1, "payment-queue"));
  await assert.rejects(portal(2, "group", { id: 1, appoint: true }));
  assert.deepEqual((await call(1, "budgets")).lines, []);
  await call(3, "budgets", {
    year: 2026,
    title: "안",
    lines: [
      {
        item_name: "교육",
        category_name: "교육",
        direction: "EXPENSE",
        amount: 300000,
      },
    ],
  });
  await call(3, "budget-versions/1/approve", {});
  const {
    expenses: [e],
  } = await call(1, "expenses", {
    title: "교재",
    budget_version_id: 1,
    lines: [{ budget_line_id: 1, amount: 300000 }],
  });
  await call(1, "expenses/" + e.id + "/submit", { approver_ids: [2] });
  const {
    expenses: [{ approval_document_id: id }],
  } = await call(1, "expenses");
  assert.notEqual(id, e.id);
  const action = { id, rev: 1 };
  await assert.rejects(portal(1, "approve", action));
  await db.doc("users/u2").update({ chair: false });
  await assert.rejects(portal(2, "approve", action));
  await db.doc("users/u2").update({ chair: true });
  await portal(2, "approve", action);
  await assert.rejects(portal(2, "approve", action));
  const pay = (amount, reference_no) =>
    call(3, "expenses/" + e.id + "/payments", { amount, reference_no });
  const results = await Promise.allSettled([
    pay(100000, "A"),
    pay(100000, "A"),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await call(3, "payment-queue")).remaining_total, 200000);
  await assert.rejects(pay(200001, "B"));
  await pay(200000, "B");
  assert.equal((await call(3, "payment-queue")).count, 0);
  const [line] = (await call(3, "budgets")).lines;
  assert.equal(line.executed_amount, 300000);
  assert.equal(line.reserved_amount, 0);
  assert.equal((await db.collection("payments").get()).size, 2);
  assert.equal(
    (
      await db
        .collection("audit")
        .where("path", "==", "/api/v1/erp/expenses/" + e.id + "/payments/")
        .get()
    ).size,
    2,
  );
  const { id: upload } = await portal(1, "upload", { name: "a.txt", size: 1 });
  await portal(1, "part", { upload, part: 0, payload: "YQ==" });
  const draft = await portal(1, "draft", {
    title: "a",
    uploads: [upload],
    request_id: "r",
  });
  assert.deepEqual(
    await portal(1, "draft", {
      title: "a",
      uploads: [upload],
      request_id: "r",
    }),
    draft,
  );
  await assert.rejects(portal(3, "download", { id: +upload, part: 0 }));
  assert.equal(
    (await portal(1, "download", { id: +upload, part: 0 })).payload,
    "YQ==",
  );

  await call(3, "funds", { code: "F", name: "fund", opening_balance: 0 });
  await call(3, "donations", {
    allocations: [{ fund_id: 1, amount: 700 }],
    is_anonymous: true,
  });
  assert.equal((await call(3, "funds")).funds[0].ending_balance, 700);
  await assert.rejects(call(1, "donations"));
  await assert.rejects(portal(2, "submit", { title: "self", APPROVE: [2] }));
  await call(3, "budget-imports", {
    name: "sample.csv",
    year: 2026,
    payload: Buffer.from("category,item,amount\na,b,700").toString("base64"),
  });
  assert.equal((await call(3, "budget-imports/1")).rows[0].stored_amount, 700);
});
