import { isDeepStrictEqual } from "node:util";
import { createWorkflow, emptyState } from "./domain.mjs";

export class Failure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireValid(ok, message = "요청을 확인하세요.") {
  if (!ok) throw new Failure(400, message);
}
const clean = (value) => JSON.parse(JSON.stringify(value));
const erp = "/api/v1/erp/";
const read =
  /^(?:budgets|expenses|payment-queue|recurring|funds|donations|accounts|journal-entries|bank-reconciliations|budget-imports(?:\/\d+)?)\/$/;
const write =
  /^(?:budgets|budget-versions\/\d+\/approve|expenses(?:\/\d+\/(?:submit|payments))?|recurring(?:\/\d+\/generate)?|funds|donations|accounts|journal-entries(?:\/\d+\/reverse)?|bank-reconciliations|budget-imports(?:\/\d+\/resolve)?)\/$/;
const referenceId = (ref) =>
  "ref-" + Buffer.from(ref.trim()).toString("base64url");
const collections = {
  docs: "approvals",
  expenses: "expenses",
  versions: "budgets",
  history: "payments",
  funds: "funds",
  donations: "donations",
  accounts: "accounts",
  entries: "entries",
  transactions: "transactions",
  schedules: "schedules",
  batches: "imports",
};
const ledgerRoutes = {
  funds: ["funds"],
  donations: ["funds", "donations"],
  accounts: ["accounts"],
  "journal-entries": ["entries", "accounts", "transactions"],
  "bank-reconciliations": ["entries", "transactions"],
  recurring: ["schedules", "versions"],
  "budget-imports": ["batches"],
  budgets: ["versions", "batches"],
  "budget-versions": ["versions", "batches"],
};

export async function execute(db, uid, method, url, body = {}) {
  const [path, query] = url.split("?");
  const post = method === "POST";
  const op = path.match(
    /^\/api\/eapproval\/(me|members|profile|group|list|detail|draft|submit|withdraw|approve|reject|upload|part|download)$/,
  )?.[1];
  const route = path.startsWith(erp) ? path.slice(erp.length) : "";
  const kind = route.split("/")[0];
  const payment = route.endsWith("/payments/");
  const queue = kind === "payment-queue";
  const directory = path === "/api/v1/users/directory/";
  const summary = path === "/api/v1/approvals/summary/";
  requireValid(
    post
      ? op || write.test(route)
      : method === "GET" && (directory || summary || read.test(route)),
  );
  requireValid(
    !post || (body && Object.getPrototypeOf(body) === Object.prototype),
  );
  requireValid(uid && !uid.includes("/") && ![".", ".."].includes(uid));
  return db.runTransaction(async (tx) => {
    const actorRef = db.collection("users").doc(uid);
    const account = (await tx.get(actorRef)).data();
    if (!account?.active)
      throw new Failure(403, "등록된 사용자만 이용할 수 있습니다.");
    const finance = () =>
      account.finance === true || account.superuser === true;
    if (
      (queue ||
        payment ||
        [
          "funds",
          "donations",
          "accounts",
          "journal-entries",
          "bank-reconciliations",
          "budget-imports",
        ].includes(kind) ||
        (post && ["budgets", "recurring"].includes(kind))) &&
      !finance()
    )
      throw new Failure(403, "재정 권한이 필요합니다.");
    const members = (
      await tx.get(db.collection("users").where("active", "==", true))
    ).docs;
    const users = members.map((s) => {
      const { id, name, username, chair, staff, superuser, email, profile } =
        s.data();
      requireValid(
        Number.isSafeInteger(id) && id > 0 && typeof name === "string",
      );
      return clean({
        id,
        name,
        username: username || name,
        chair: chair === true,
        staff: staff === true,
        superuser: superuser === true,
        email,
        profile,
      });
    });
    requireValid(new Set(users.map((u) => u.id)).size === users.length);
    const me = users[members.findIndex((s) => s.id === uid)];
    if (op === "me") return me;
    if (op === "approve" || op === "reject" || op === "withdraw")
      requireValid(typeof (body.comment ?? "") === "string");
    if (["submit", "draft"].includes(op))
      requireValid(typeof (body.content ?? "") === "string");
    if (payment)
      requireValid(
        typeof body.reference_no === "string" &&
          body.reference_no.length <= 128,
      );
    if (post && kind === "bank-reconciliations")
      requireValid(body.reconciled_entry_id === undefined);
    if (
      (post && kind === "expenses" && route.endsWith("/submit/")) ||
      op === "submit"
    ) {
      requireValid(
        Array.isArray(
          (op === "submit" ? body.CONSULT : body.consultant_ids) ?? [],
        ),
      );
      const approvers = op === "submit" ? body.APPROVE : body.approver_ids;
      requireValid(
        Array.isArray(approvers) &&
          approvers.length &&
          !approvers.includes(me.id) &&
          !(op === "submit" ? body.CONSULT : body.consultant_ids)?.includes(
            me.id,
          ),
        "본인을 제외한 결재자를 지정하세요.",
      );
    }
    if (op === "members" || directory) {
      if (!me.staff && !me.superuser)
        for (const u of users)
          if (u !== me) {
            delete u.profile;
            delete u.email;
          }
      if (op === "members") return users;
    }
    if (op === "group" && !me.staff && !me.superuser)
      throw new Failure(403, "관리자 권한이 필요합니다.");
    if (op === "profile")
      requireValid(
        Object.values(body).every(
          (x) => typeof x === "string" && x.length <= 300,
        ),
      );
    const state = emptyState();
    // A payment locks only its expense, approval, budget and matching reference.
    const keys = payment
      ? ["expenses", "docs", "versions", "history"]
      : directory || ["group", "profile", "part", "upload"].includes(op)
        ? []
        : (ledgerRoutes[kind] ??
          (summary || ["list", "detail", "download"].includes(op)
            ? ["docs", "expenses"]
            : [
                "docs",
                "expenses",
                "versions",
                ...(payment || queue ? ["history"] : []),
              ]));
    const before = new Map();
    for (const key of keys) {
      const collection = db.collection(collections[key]);
      let docs;
      if (payment && key !== "history") {
        const expense = state.expenses[0];
        const id =
          key === "expenses"
            ? Number(route.split("/")[1])
            : key === "docs"
              ? expense.approval_document_id
              : expense.budgetVersion;
        requireValid(Number.isSafeInteger(id) && id > 0);
        const snapshot = await tx.get(collection.doc(String(id)));
        requireValid(snapshot.exists && snapshot.get("id") === id);
        docs = [snapshot];
      } else if (payment) {
        const prior = await tx.get(
          db
            .collection("paymentReferences")
            .doc(referenceId(body.reference_no)),
        );
        requireValid(!prior.exists, "중복 참조번호입니다.");
        docs = [];
      } else {
        docs = (await tx.get(collection)).docs;
      }
      state[key] = docs
        .map((s) => {
          before.set(s.ref.path, s.data());
          return s.data();
        })
        .sort((a, b) => b.id - a.id);
    }
    if (op === "approve" || op === "reject") {
      const doc = state.docs.find((d) => d.id === body.id);
      if (
        !doc ||
        doc.created_by_id === me.id ||
        !doc.lines.some((l) => l.active && l.user_id === me.id)
      )
        throw new Failure(403, "현재 결재선의 담당자만 처리할 수 있습니다.");
    }
    const counter = db.doc("meta/sequence");
    if (
      post &&
      ![
        "list",
        "detail",
        "download",
        "part",
        "group",
        "profile",
        "approve",
        "reject",
        "withdraw",
      ].includes(op)
    )
      state.seq = (await tx.get(counter)).get("value") ?? 0;
    const start = state.seq;
    const requestKey =
      body.request_id && (op === "submit" || op === "draft")
        ? me.id + "-" + body.request_id
        : null;
    if (requestKey) {
      requireValid(
        typeof body.request_id === "string" &&
          /^[\w-]{1,128}$/.test(body.request_id),
      );
      const prior = (
        await tx.get(db.collection("requests").doc(requestKey))
      ).data();
      if (prior) return { id: prior.id };
    }
    const chunkSize = 393216;
    if (op === "upload")
      requireValid(
        typeof body.name === "string" &&
          /^[^/\\\x00-\x1f]{1,255}$/.test(body.name) &&
          Number.isSafeInteger(body.size) &&
          body.size >= 0 &&
          body.size <= 5242880,
      );
    if (
      op === "draft" ||
      op === "submit" ||
      op === "part" ||
      op === "download"
    ) {
      const ids =
        op === "part"
          ? [body.upload]
          : op === "download"
            ? [body.id]
            : (body.uploads ?? []);
      requireValid(Array.isArray(ids) && ids.length <= 20);
      for (const raw of ids) {
        const id = Number(raw);
        requireValid(Number.isSafeInteger(id) && id > 0);
        const f = (await tx.get(db.doc("uploads/" + id))).data();
        requireValid(f);
        state.uploads.set(id, f);
        if (op === "part" || op === "download") {
          requireValid(
            Number.isInteger(body.part) &&
              body.part >= 0 &&
              body.part * chunkSize < f.size,
          );
          if (op === "part") {
            requireValid(
              typeof body.payload === "string" && body.payload.length <= 524288,
            );
            const bytes = Buffer.from(body.payload, "base64");
            requireValid(
              bytes.toString("base64") === body.payload &&
                bytes.length ===
                  Math.min(chunkSize, f.size - body.part * chunkSize),
            );
          }
        }
      }
    }
    if (post && kind === "expenses" && route === "expenses/") {
      requireValid(
        Array.isArray(body.lines) &&
          body.lines.length &&
          typeof body.title === "string",
      );
      body = {
        ...body,
        lines: body.lines.map(({ budget_line_id, amount, memo }) => ({
          budget_line_id,
          amount,
          memo: String(memo ?? ""),
        })),
      };
    }
    if (post && kind === "budgets") {
      requireValid(Array.isArray(body.lines) && Number.isInteger(body.year));
      if (body.source_import_batch_id)
        requireValid(
          state.batches.some((b) => b.id === body.source_import_batch_id),
        );
    }
    const flow = createWorkflow(
      state,
      users,
      () => me,
      finance,
      account.department ?? "",
    );
    let result;
    try {
      if (op) result = await flow.portal(op, body);
      else if (queue) {
        const page = Number(new URLSearchParams(query).get("page") ?? 1);
        result = await flow.payments.queue(page);
        result.items = result.items.map((item) => ({
          ...item,
          can_view_document: flow.canOpen(item),
        }));
        result.history = flow.history;
      } else {
        let payload = JSON.stringify(body);
        if (route === "budget-imports/" && post) {
          requireValid(
            typeof body.payload === "string" &&
              body.payload.length <= 13981016 &&
              typeof body.name === "string",
          );
          payload = new FormData();
          payload.set("year", String(body.year));
          payload.set(
            "file",
            new File([Buffer.from(body.payload, "base64")], body.name),
          );
        }
        result = await flow.api(url, { method, body: payload });
      }
    } catch (e) {
      if (e instanceof Failure) throw e;
      throw new Failure(
        e.message === "처리 권한이 없습니다." ? 403 : 400,
        e.constructor === Error
          ? e.message
          : "입력값과 참조 항목을 확인하세요.",
      );
    }
    if (!post) return result;
    if (op === "download") {
      const part = await tx.get(
        db.doc("uploads/" + body.id + "/parts/" + body.part),
      );
      requireValid(part.exists);
      return part.data();
    }
    if (op === "profile")
      tx.update(
        actorRef,
        clean({ name: me.name, email: me.email, profile: me.profile }),
      );
    if (op === "group")
      tx.update(members[users.findIndex((u) => u.id === body.id)].ref, {
        chair: body.appoint,
      });
    if (op === "part") {
      const f = state.uploads.get(+body.upload);
      f.parts[body.part] = true;
      tx.create(
        db.doc("uploads/" + Number(body.upload) + "/parts/" + body.part),
        { payload: body.payload },
      );
    }
    for (const [id, f] of state.uploads) tx.set(db.doc("uploads/" + id), f);
    if (requestKey)
      tx.create(db.collection("requests").doc(requestKey), { id: result.id });
    if (payment) {
      const item = state.history[0];
      // A unique document also protects concurrent requests on different expenses.
      const referenceKey = referenceId(item.reference);
      const referenceRef = db.collection("paymentReferences").doc(referenceKey);
      tx.create(referenceRef, {
        expenseId: item.expenseId,
        reference: item.reference,
      });
      item.id = ++state.seq;
      result = {
        payment: item,
        expense: state.expenses.find((e) => e.id === item.expenseId),
      };
    }
    if (start !== state.seq) tx.set(counter, { value: state.seq });
    const changes = [];
    for (const key of keys)
      for (const row of state[key]) {
        const ref = db.collection(collections[key]).doc(String(row.id));
        const data = clean(row);
        if (isDeepStrictEqual(before.get(ref.path), data)) continue;
        if (key === "versions")
          for (const line of data.lines)
            requireValid(
              Number.isSafeInteger(line.available_amount) &&
                line.available_amount >= 0 &&
                line.reserved_amount >= 0,
            );
        if (key === "funds")
          requireValid(Number.isSafeInteger(data.ending_balance));
        if (before.has(ref.path)) tx.set(ref, data);
        else tx.create(ref, data);
        changes.push(ref.path);
      }
    if (changes.length || !["list", "detail"].includes(op))
      tx.create(db.collection("audit").doc(), {
        uid,
        actorId: me.id,
        path,
        changes,
        target: body.id ?? result?.id ?? null,
        at: new Date(),
      });
    return result;
  });
}
