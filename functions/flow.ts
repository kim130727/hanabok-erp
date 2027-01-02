import {openPeriod,openYear} from "./period";
import { approvalFields, checkFilter, matchesApproval, checkPaymentInput, type PaymentInput, type ReviewPort } from "../src/paymentReview";
import { expenseAmounts } from "../src/expenseAmounts";
import { status } from "../src/eapproval/api";
import type { Detail, Member, Role, Operation } from "../src/eapproval/api";
import type { Payable } from "../contracts/v1/ports";
import type { RequestApi } from "../src/workspace";
import { ledger } from "./ledger";
import { check, money } from "./rules";
const now = () => new Date().toISOString();
type Expense = Omit<Payable, "status" | "approval_document_id"> & {
  status: string;
  approval_document_id: number | null;
  owner: number;
  budgetVersion: number;
  description?: string;
  lines: { budget_line_id: number; amount: number; memo: string }[];
  approved?: number;
  approvedLines?:string;
};

export function emptyState() {
  return {
    seq: 0,
    docs: [] as Detail[],
    expenses: [] as Expense[],
    uploads: new Map<
      number,
      {
        name: string;
        size: number;
        parts: string[];
        owner: number;
        bound?: boolean;
      }
    >(),
    requests: new Map<string, number>(),
    snapshots: new Map<number, object>(),
    history: [] as {
      portions?:{line:number;amount:number}[];
      reversed?:{actor:number;reason:string;at:string};
      expenseId: number;
      title: string;
      amount: number;
      reference: string;
      stamp: string;
      method?: string;
      paid_date?: string;
    }[],
    ...({
      versions: [],
      funds: [],
      donations: [],
      entries: [],
      transactions: [],
      schedules: [],
      batches: [],
      accounts: [],
    } as import("./ledger").LedgerState),
  };
}
export function createWorkflow(
  state: ReturnType<typeof emptyState>,
  users: Member[],
  actor: () => Member,
  finance: () => boolean,
  department: string,
  allowOverride = false,
) {
  const { docs, expenses, uploads, requests, history, snapshots } = state;
  const refs = new Set(history.map((h) => h.reference));
  const book = ledger(finance, state, department);
  function active(d: Detail) {
    const pending = d.lines.filter((l) => l.decision === "PENDING");
    const consult = pending.filter((l) => l.role === "CONSULT");
    const next = consult.length
      ? consult
      : pending.filter((l) => l.role === "APPROVE").slice(0, 1);
    d.lines.forEach(
      (l) =>
        (l.active =
          ["SUBMITTED", "IN_PROGRESS"].includes(d.status) && next.includes(l)),
    );
    d.current_line_order = next[0]?.order || 0;
    if (!next.length && ["SUBMITTED", "IN_PROGRESS"].includes(d.status))
      d.status = "COMPLETED";
  }
  function visible(d: Detail) {
    return (
      actor().superuser ||
      d.created_by_id === actor().id ||
      d.lines.some((l) => l.user_id === actor().id)
    );
  }
  function approvalDay(d?: Detail) {
    if (d?.status !== "COMPLETED") return undefined;
    const stamps = d.lines.filter(l => l.role === "APPROVE" && l.decision === "APPROVED" && l.acted_at)
      .map(l => Date.parse(l.acted_at!));
    const last = Math.max(...stamps);
    return Number.isFinite(last)
      ? approvalFields({approvedAt:new Date(last).toISOString(),approvalStatus:"APPROVED"}).approved_on
      : undefined;
  }
  function view(d: Detail) {
    check(visible(d));
    return structuredClone({
      ...d,
      expenseId: expenses.find((x) => x.approval_document_id === d.id)?.id,
      approved_on: approvalDay(d),
      department_name: expenses.find(x => x.approval_document_id === d.id)?.department_name,
      owner: d.created_by_id === actor().id,
      pending: d.lines.some(
        (l) =>
          l.active &&
          ((allowOverride && actor().superuser) || l.user_id === actor().id),
      ),
      received:
        d.status === "COMPLETED" &&
        d.lines.some((l) => l.role === "RECEIVE" && l.user_id === actor().id),
    });
  }
  function record(d: Detail, action: string, note = "") {
    d.rev++;
    d.updated_at = now();
    d.history.unshift({
      action,
      stamp: d.updated_at,
      name: actor().name,
      note,
    });
    active(d);
  }
  function compose(data: any, submit: boolean, old?: Detail) {
    const lines: Detail["lines"] = [];
    for (const role of ["CONSULT", "APPROVE", "RECEIVE"] as Role[]) {
      for (const id of new Set<number>(data[role] || [])) {
        const u = users.find((u) => u.id === id);
        check(
          u && (role === "RECEIVE" || u.chair),
          "위원장 자격을 확인하세요.",
        );
        lines.push({
          id: ++state.seq,
          role,
          user_id: id,
          name: u.name,
          order: lines.length + 1,
          comment: "",
          active: false,
          acted_at: null,
          decision: "PENDING",
        });
      }
    }
    check(
      data.title?.trim() &&
        (!submit || lines.some((l) => l.role === "APPROVE")),
      "제목과 결재자가 필요합니다.",
    );
    const files = (old?.files || []).filter(
      (f) => !data.remove?.includes(f.id),
    );
    for (const id of data.uploads || []) {
      const f = uploads.get(+id);
      check(
        f?.owner === actor().id &&
          !f.bound &&
          f.parts.length === Math.ceil(f.size / 393216),
      );
      f.bound = true;
      files.push({ id: +id, name: f.name, size: f.size });
    }
    const d: Detail = {
      id: old?.id ?? ++state.seq,
      created_at: old?.created_at || now(),
      created_by: actor().name,
      created_by_id: actor().id,
      updated_at: now(),
      title: data.title,
      content: data.content || "",
      status: submit ? "SUBMITTED" : "DRAFT",
      current_line_order: 0,
      pending: false,
      received: false,
      attached: !!files.length,
      owner: true,
      files,
      lines,
      rev: old?.rev || 0,
      history: old?.history || [],
    };
    record(d, submit ? "submit" : "draft");
    if (old) Object.assign(old, d);
    else docs.unshift(d);
    return d;
  }
  const fingerprint=(e:Expense)=>JSON.stringify([e.title,e.department_name,e.budgetVersion,e.lines,e.total_amount]);
  const fiscal=(e:Expense)=>state.versions.find(v=>v.id===e.budgetVersion)!.fiscal_year;
  function reserve(e: Expense) {
    openYear(state,fiscal(e));
    e.approvedLines=fingerprint(e);
    const totals = new Map<number, number>();
    for (const l of e.lines)
      totals.set(
        l.budget_line_id,
        (totals.get(l.budget_line_id) || 0) + money(l.amount),
      );
    for (const [id, n] of totals)
      check(book.line(id).available_amount >= n, "가용 예산이 부족합니다.");
    for (const [id, n] of totals) book.line(id).reserved_amount += n;
  }
  function release(e: Expense) {
    for (const l of e.lines)
      book.line(l.budget_line_id).reserved_amount -= l.amount;
  }
  function submitExpense(e: Expense, b: any) {
    for (const l of e.lines) book.validate(e.budgetVersion, l.budget_line_id);
    check(e.owner === actor().id && e.status === "DRAFT");
    const old = docs.find((d) => d.id === e.approval_document_id);
    reserve(e);
    try {
      const d = compose(
        {
          title: e.title,
          content: e.lines
            .map(
              (l) =>
                book.line(l.budget_line_id).item_name +
                " · " +
                l.amount.toLocaleString() +
                "원 " +
                l.memo,
            )
            .join("\n"),
          CONSULT: b.consultant_ids,
          APPROVE: b.approver_ids,
          RECEIVE: b.receiver_ids,
        },
        true,
        old,
      );
      e.approval_document_id = d.id;
      e.status = "SUBMITTED";
    } catch (err) {
      release(e);
      throw err;
    }
  }
  const portal: Operation = async <T>(op: string, data: any = {}) => {
    function run(): unknown {
      const d = docs.find((x) => x.id === data.id),
        e = expenses.find((x) => x.approval_document_id === data.id);
      switch (op) {
        case "me":
          return actor();
        case "members":
          return users;
        case "profile":
          actor().profile = data;
          actor().name = data.full_name || actor().name;
          actor().email = data.email;
          return actor();
        case "password":
          throw Error("비밀번호 변경은 호스트에서만 가능합니다.");
        case "logout":
          return;
        case "group":
          check(actor().chair || actor().staff || actor().superuser);
          const target = users.find((u) => u.id === data.id);
          check(target && typeof data.appoint === "boolean");
          target.chair = data.appoint;
          return;
        case "list":
          return docs.filter(visible).map(view);
        case "upload":
          uploads.set(++state.seq, {
            name: data.name,
            size: data.size,
            parts: [],
            owner: actor().id,
          });
          return { id: String(state.seq) };
        case "part": {
          const f = uploads.get(+data.upload);
          check(
            f?.owner === actor().id && !f.bound && data.part === f.parts.length,
          );
          f.parts[data.part] = data.payload;
          return;
        }
        case "download":
          check(
            docs.some(
              (x) => visible(x) && x.files.some((f) => f.id === data.id),
            ),
          );
          return { payload: uploads.get(data.id)?.parts[data.part] };
        case "draft":
        case "submit": {
          const key = actor().id + "-" + data.request_id;
          if (data.request_id && requests.has(key))
            return { id: requests.get(key) };
          if (data.id != null)
            check(
              d &&
                d.created_by_id === actor().id &&
                d.rev === data.rev &&
                d.status === "DRAFT",
            );
          if (e) {
            check(d && data.id === d.id);
            check(op === "submit", "지출 초안은 재정 화면에서 상신하세요.");
            submitExpense(e, {
              consultant_ids: data.CONSULT,
              approver_ids: data.APPROVE,
              receiver_ids: data.RECEIVE,
            });
            return { id: d!.id };
          }
          const result = compose(data, op === "submit", d);
          if (data.request_id) requests.set(key, result.id);
          return { id: result.id };
        }
      }
      check(d && visible(d));
      if (op === "detail") {
        for (const l of d.lines)
          if (
            d.status === "COMPLETED" &&
            l.role === "RECEIVE" &&
            l.user_id === actor().id &&
            l.decision === "PENDING"
          ) {
            l.decision = "READ";
            l.acted_at = now();
          }
        return view(d);
      }
      check(d.rev === data.rev, "문서가 변경되었습니다. 다시 열어주세요.");
      if(e) {openYear(state,fiscal(e));if(op==="approve")check(e.approvedLines===fingerprint(e),"원본이 변경되어 재검토가 필요합니다.");}
      if (op === "withdraw") {
        check(
          d.created_by_id === actor().id &&
            ["REJECTED", "SUBMITTED", "IN_PROGRESS"].includes(d.status),
        );
        if (e) {
          if (e.status === "SUBMITTED") release(e);
          e.status = "DRAFT";
        }
        d.status = "DRAFT";
        for (const l of d.lines)
          Object.assign(l, {
            decision: "PENDING",
            acted_at: null,
            comment: "",
          });
      } else {
        const l = d.lines.find(
          (l) =>
            l.active &&
            (l.user_id === actor().id || (allowOverride && actor().superuser)),
        );
        check(
          (actor().chair || actor().superuser) &&
            l &&
            (op === "approve" || op === "reject"),
        );
        check(
          op !== "reject" || data.comment?.trim(),
          "반려 사유를 입력하세요.",
        );
        l.decision = op === "approve" ? "APPROVED" : "REJECTED";
        l.acted_at = now();
        l.comment = data.comment || "";
        d.status = op === "reject" ? "REJECTED" : "IN_PROGRESS";
      }
      record(d, op, data.comment);
      if (e && d.status === "REJECTED") {
        release(e);
        e.status = "REJECTED";
      }
      if (e && String(d.status) === "COMPLETED") {
        e.status = "APPROVED";
        e.approved = e.total_amount;
      }
      return view(d);
    }
    return run() as T;
  };
  const payable = (e: Expense) =>
    ["APPROVED", "PARTIALLY_PAID"].includes(e.status) &&
    e.remaining_amount > 0 &&
    (!e.approvedLines||e.approvedLines===fingerprint(e)) &&
    e.approved === e.total_amount &&
    e.paid_amount + e.remaining_amount === e.total_amount &&
    docs.some(
      (d) => d.id === e.approval_document_id && d.status === "COMPLETED",
    );
  const payments: Required<ReviewPort> = {
    async reviewQueue(page, filter) {
      check(finance());
      checkFilter(filter);
      check(Number.isSafeInteger(page) && page > 0);
      const all = expenses.filter(payable).map(e => ({
        ...e, approved_on: approvalDay(docs.find(d => d.id === e.approval_document_id)),
      }));
      const items = all.filter(e => matchesApproval(e, filter));
      return {
        count: items.length,
        remaining_total: items.reduce((sum, e) => sum + e.remaining_amount, 0),
        items: structuredClone(items.slice((page - 1) * 25, page * 25)) as Payable[],
        departments: [...new Set(all.map(e => e.department_name))],
      };
    },
    async queue(page) {
      check(finance());
      check(Number.isInteger(page) && page > 0, "페이지 번호를 확인하세요.");
      const items = expenses.filter(payable);
      return {
        count: items.length,
        remaining_total: items.reduce((a, e) => a + e.remaining_amount, 0),
        items: structuredClone(
          items.slice((page - 1) * 25, page * 25),
        ) as Payable[],
      };
    },
    async confirm(id, n, ref) { settle(id, n, ref); },
    async confirmReviewed(id, n, ref, input) {
      check(finance());
      const e = expenses.find(x => x.id === id);
      check(e && payable(e), "승인된 지급 대상이 아닙니다.");
      const approved = approvalDay(docs.find(d => d.id === e.approval_document_id));
      check(approved, "최종 승인일을 확인할 수 없습니다.");
      checkPaymentInput(input, approved);
      const payment = settle(id, n, ref, input);
      return { ...payment, method: input.method, paid_date: input.paid_date };
    },
  };
  function settle(id: number, n: number, ref: string, input?: PaymentInput) {
    check(finance());
    money(n);
    check(typeof ref === "string" && Number.isSafeInteger(id) && id > 0);
    ref = ref.trim();
    check(ref.trim() && !refs.has(ref), "중복 또는 빈 참조번호입니다.");
    const e = expenses.find((x) => x.id === id);
    check(
      e && payable(e) && n <= e.remaining_amount,
      "승인 상태와 잔액을 확인하세요.",
    );
    const paidDay=input?.paid_date??now().slice(0,10);
    openYear(state,fiscal(e));openPeriod(state,paidDay);
    if(!paidDay.startsWith(String(fiscal(e))))openPeriod(state,fiscal(e)+"-01-01");
    const portions:{line:number;amount:number}[]=[];
    let skip = e.paid_amount,
      left = n;
    for (const l of e.lines) {
      const used = Math.min(skip, l.amount);
      skip -= used;
      const amount = Math.min(left, l.amount - used);
      left -= amount;
      if(amount) portions.push({line:l.budget_line_id,amount});
    }
    check(!left&&portions.every(p=>book.line(p.line).reserved_amount>=p.amount),"예약 원장 불일치");
    for(const p of portions){
      const line=book.line(p.line);
      line.executed_amount+=p.amount;
      line.reserved_amount-=p.amount;
    }
    refs.add(ref);
    e.paid_amount += n;
    e.remaining_amount -= n;
    e.status = e.remaining_amount ? "PARTIALLY_PAID" : "PAID";
    const payment = {
      portions,
      ...(input && { method: input.method, paid_date: input.paid_date }),
      expenseId: id,
      title: e.title,
      amount: n,
      reference: ref,
      stamp: now(),
    };
    history.unshift(payment);
    return payment;
  }

  const api: RequestApi = async <T>(url: string, init?: RequestInit) => {
    const path = url.split("?")[0].replace("/api/v1/erp/", ""),
      id = Number(path.split("/")[1]);
    const body =
      init?.body instanceof FormData
        ? init.body
        : JSON.parse(String(init?.body || "{}"));
    const route = url.split("/");
    if (route[3] === "approvals") {
      if (route[4] === "summary") {
        const items = docs
          .filter(visible)
          .map((d) => ({ ...view(d), status_label: status[d.status] }));
        return {
          inbox: items.filter((d) => d.pending),
          my_documents: items.filter((d) => d.owner),
          received: items.filter((d) => d.received),
          completed: items.filter((d) => d.status === "COMPLETED"),
          rejected: items.filter((d) => d.status === "REJECTED"),
          legacy_links: {
            new_document: "/approvals/new/",
            docs: "/approvals/docs/",
          },
        } as T;
      }
      const d = docs.find((x) => x.id === +route[4]);
      check(d && visible(d));
      if (route[5] === "snapshots")
        return {
          approval_document_id: d.id,
          status: d.status,
          status_label: status[d.status],
          snapshots: snapshots.has(d.id)
            ? [structuredClone(snapshots.get(d.id))]
            : [],
        } as T;
      if (route[5] === "action") {
        check(
          ["approve", "reject", "withdraw"].includes(body.action),
          "재기안은 문서 편집기에서 진행하세요.",
        );
        await portal(body.action, {
          id: d.id,
          rev: d.rev,
          comment: body.comment,
        });
        return {
          approval_document: {
            id: d.id,
            title: d.title,
            status: d.status,
            status_label: status[d.status],
          },
        } as T;
      }
    }
    if (
      ["documents", "submissions"].includes(route[3]) &&
      route[5] === "submit-approval"
    ) {
      const bytes = new TextEncoder().encode(JSON.stringify(body));
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const d = compose(
        {
          title: body.title,
          content: body.content || body.note,
          APPROVE: body.approvers,
          CONSULT: body.consultants,
          RECEIVE: body.receivers,
        },
        true,
      );
      const snapshot = {
        id: ++state.seq,
        document_id: +route[4],
        document_title: d.title,
        version_number: 1,
        is_approval_snapshot: true,
        content_sha256: Array.from(new Uint8Array(digest), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join(""),
        file_size: bytes.length,
        snapshot_json: body,
        note: body.note || "",
        created_at: d.created_at,
      };
      snapshots.set(d.id, structuredClone(snapshot));
      return {
        approval_document: {
          id: d.id,
          title: d.title,
          status: d.status,
          status_label: status[d.status],
          detail_url: "/approvals/" + d.id + "/",
        },
        snapshot,
        submission_status: "SUBMITTED",
      } as T;
    }
    if (url.split("?")[0] === "/api/v1/users/directory/")
      return {
        users: users.map((u) => ({
          ...u,
          is_chair: u.chair,
          display_name: u.name,
        })),
      } as T;
    if (path === "expenses/") {
      if (init?.method === "POST") {
        check(typeof body.title === "string" && body.title.trim() && Array.isArray(body.lines));
        const { total, lines } = expenseAmounts(body);
        for (const l of lines) book.validate(body.budget_version_id, l.budget_line_id);
        money(total);
        expenses.unshift({
          id: ++state.seq,
          title: body.title,
          department_name: department,
          budgetVersion: body.budget_version_id,
          description: String(body.description ?? ""),
          owner: actor().id,
          lines,
          approval_document_id: null,
          total_amount: total,
          paid_amount: 0,
          remaining_amount: total,
          status: "DRAFT",
        });
      }
      return {
        expenses: expenses
          .filter((e) => finance() || actor().chair || actor().id === e.owner)
          .map((e) => ({
            ...e,
            lines: structuredClone(e.lines),
            status_label: labels[e.status],
            can_view_document: docs.some(
              (d) => d.id === e.approval_document_id && visible(d),
            ),
            approval_status: docs.find((d) => d.id === e.approval_document_id)
              ?.status,
          })),
      } as T;
    }
    if (path.startsWith("expenses/")) {
      check(init?.method === "POST" && /^expenses\/[1-9]\d*\/(payments|submit)\/$/.test(path), "지원되지 않는 요청");
      const expense = expenses.find(e => e.id === id);
      check(expense, "지출 대상을 찾을 수 없습니다.");
      if (path.endsWith("payments/")) {
        const payment = body.method !== undefined || body.paid_date !== undefined
          ? await payments.confirmReviewed(id, body.amount, body.reference_no, body)
          : settle(id, body.amount, body.reference_no);
        return structuredClone({ expense, payment }) as T;
      }
      submitExpense(expense, body);
      return { approval_document_id: expense.approval_document_id } as T;
    }
    return (await book.handle(
      url,
      body,
      init?.method === "POST",
      actor().chair,
    )) as T;
  };
  const labels: Record<string, string> = {
    DRAFT: "초안",
    APPROVED: "승인",
    SUBMITTED: "상신",
    REJECTED: "반려",
    PARTIALLY_PAID: "부분 지급",
    PAID: "지급 완료",
  };

  return {
    compose,
    record,
    reserve,
    api,
    portal,
    payments,
    finance,
    canOpen: (p: Payable) =>
      docs.some((d) => d.id === p.approval_document_id && visible(d)),
    get history() {
      check(finance());
      return structuredClone(history);
    },
  };
}
