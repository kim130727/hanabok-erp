import { check, money } from "./rules";
import { validDay } from "../src/financeDates";
import { weekOf } from "../src/offerings";
import { openPeriod } from "./period";
import type { emptyState } from "./flow";
import type { RequestApi } from "../src/workspace";
import {
  financePath,
  publicReport,
  type Movement,
  type Trace,
  type Budget,
  type Report,
  type BookView,
  type Fund,
} from "../src/financeReport";

type State = ReturnType<typeof emptyState>;
type Snapshot = {
  report: Report;
  active: boolean;
  request?: { actor: number; reason: string };
  reason?: string;
};
type Access = (year: number) => {
  actor: number;
  view: boolean;
  edit: boolean;
  approve: boolean;
  publicOnly: boolean;
};
const clone = structuredClone;
const ym = (y: number, m: number) => (m ? y + "-" + String(m).padStart(2, "0") : String(y));
const total = <T>(rows: T[], get: (r: T) => number) =>
  rows.reduce((s, r) => {
    const n = s + get(r);
    check(Number.isSafeInteger(n), "합계 범위 오류");
    return n;
  }, 0);
function reason(x: unknown) {
  check(typeof x === "string" && x.trim() && x.length <= 160, "처리 근거 필요");
  return x.trim();
}
function journalGroups(traces: Trace[]) {
  const groups = new Map<string, Trace[]>();
  for (const t of traces) {
    const rows = groups.get(t.key) ?? [];
    rows.push(t);
    groups.set(t.key, rows);
  }
  return groups;
}
export function financeHost(church: string, state: State, access: Access): RequestApi {
  const ctl = (state.control ??= { locks: new Set<string>() });
  const closes: Snapshot[] = [],
    moves: Movement[] = [];
  const requests = new Set<string>();
  const active = (year: number, month = 0) =>
    closes.find((s) => s.active && s.report.year === year && s.report.month === month);
  const closed = (y: number, m: number) => ctl.locks.has(ym(y, m));
  function build(year: number, month: number): Report {
    const prefix = ym(year, month);
    const version = state.versions.find((v) => v.fiscal_year === year && v.status === "ACTIVE");
    const budgets: Budget[] = (version?.lines ?? []).map((l) => ({
      id: l.id,
      code: l.item_code,
      direction: l.direction,
      name: l.item_name,
      department: l.department_name,
      org: l.category_name,
      approved: l.approved_amount,
      reserved: l.reserved_amount,
      executed: l.executed_amount,
      available: l.available_amount,
    }));
    const issues: string[] = [],
      all: Trace[] = [],
      cancelable: Report["cancelable"] = [];
    let valid = 0,
      pending = 0,
      bank = 0;
    if (!month && ctl.pending?.has(year)) issues.push("제출·반려된 예산안 처리 필요");
    const prior = active(year - 1)?.report;
    const first = !closes.some((s) => s.active && s.report.year < year && !s.report.month);
    const funds: Fund[] = [
      { id: 0, name: "일반기금", opening: 0 },
      ...state.funds.map((f) => ({ id: f.id, name: f.name, opening: first ? f.opening_balance : 0 })),
    ].map((f) => ({
      ...f,
      opening: prior?.funds.find((old) => old.id === f.id)?.ending ?? f.opening,
      increase: 0,
      incoming: 0,
      used: 0,
      outgoing: 0,
      ending: 0,
    }));
    const giving = ctl.giving?.();
    for (const r of giving?.rows ?? []) {
      if (+r.date.slice(0, 4) !== year) continue;
      const inPeriod = r.date.startsWith(prefix);
      const week = giving!.weeks.find((w) => !w.reopen && w.week === weekOf(r.date));
      if (inPeriod) {
        if (!week) issues.push(r.id + " 주간 마감 누락");
        const amounts = giving!.receipts(r.id);
        valid += amounts.valid;
        pending += amounts.pending;
        if (!r.parent && r.method === "계좌") {
          const tx = state.transactions.filter((t) => t.external_key === r.external);
          if (
            tx.length !== 1 ||
            tx[0].amount !== r.amount ||
            tx[0].tx_date !== r.date ||
            tx[0].reconciled_entry_id
          )
            issues.push(r.id + " 은행 입금 ID·일자·금액 대조 필요");
          else bank += r.amount;
        }
      }
      const source = r.parent ?? r.id;
      const refunds = r.events.filter((e) => e.action === "refund");
      const base = {
        date: r.date,
        source,
        week: week?.revision,
        bank: r.method === "계좌" ? source : undefined,
      };
      let rest = r.amount - r.transferred;
      for (const a of r.allocations) {
        const back = total(refunds, (e) => e.reversed?.find((x) => x.allocation === a.id)?.amount ?? 0);
        const amount = a.amount + back;
        rest -= amount;
        const v = state.versions.find((v) => v.id === a.budget?.version);
        const line = v?.lines.find((l) => l.id === a.budget?.line && l.direction === "INCOME");
        if (a.budget && !line && inPeriod) issues.push(a.id + " 수입 비목 확인");
        const link = {
          ...base,
          allocation: a.id,
          fund: a.fund ?? 0,
          department: line?.department_name ?? "공통",
          version: v?.id,
          line: line?.id,
        };
        if (amount)
          all.push({ ...link, key: "R/" + source, kind: "수납", amount, income: amount, expense: 0 });
        for (const ev of refunds) {
          const n = ev.reversed?.find((x) => x.allocation === a.id)?.amount ?? 0;
          if (n)
            all.push({
              ...link,
              key: "F/" + ev.id,
              kind: "반환",
              amount: n,
              income: -n,
              expense: 0,
              related: "R/" + source,
            });
        }
      }
      if (rest)
        all.push({
          ...base,
          key: "R/" + source,
          kind: "미배분",
          department: "공통",
          fund: 0,
          amount: rest,
          income: rest,
          expense: 0,
        });
      for (const ev of refunds) {
        const amount = ev.amount! - total(ev.reversed ?? [], (x) => x.amount);
        if (amount)
          all.push({
            ...base,
            key: "F/" + ev.id,
            kind: "반환",
            department: "공통",
            fund: 0,
            amount,
            income: -amount,
            expense: 0,
            related: "R/" + source,
          });
      }
    }
    const expected = new Map<string, number>();
    for (const h of state.history) {
      const e = state.expenses.find((e) => e.id === h.expenseId);
      const v = state.versions.find((v) => v.id === e?.budgetVersion);
      if (!e || v?.fiscal_year !== year) continue;
      const day = h.paid_date ?? h.stamp.slice(0, 10);
      const date = day.startsWith(String(year)) ? day : year + "-01-01";
      if (date !== day) issues.push("지출 " + e.id + " 지급일과 회기 확인");
      if (!h.reversed && date.startsWith(prefix) && v === version)
        cancelable.push({ key: h.reference, amount: h.amount });
      for (const p of h.portions ?? []) {
        const l = v.lines.find((l) => l.id === p.line)!;
        const key = "P/" + h.reference;
        const t = {
          date,
          key,
          kind: "지급",
          amount: p.amount,
          income: 0,
          expense: p.amount,
          fund: 0,
          department: l.department_name,
          source: "지출 " + e.id,
          version: v.id,
          line: p.line,
        };
        all.push(t);
        if (h.reversed)
          all.push({
            ...t,
            kind: "지급 취소",
            key: "V/" + h.reference,
            related: key,
            expense: -p.amount,
          });
        else expected.set(l.item_code, (expected.get(l.item_code) ?? 0) + p.amount);
      }
    }
    for (const b of budgets) {
      if (b.direction === "INCOME") {
        b.executed = total(
          all.filter(
            (t) =>
              t.income &&
              t.line &&
              state.versions.find((v) => v.id === t.version)?.lines.find((l) => l.id === t.line)
                ?.item_code === b.code,
          ),
          (t) => t.income,
        );
        b.available = b.approved - b.executed;
        continue;
      }
      const reserved = total(
        state.expenses.filter(
          (e) =>
            e.budgetVersion === version?.id &&
            ["SUBMITTED", "APPROVED", "PARTIALLY_PAID"].includes(e.status),
        ),
        (e) => {
          let paid = e.paid_amount;
          return total(e.lines, (l) => {
            const n = Math.min(paid, l.amount);
            paid -= n;
            return l.budget_line_id === b.id ? l.amount - n : 0;
          });
        },
      );
      if (
        b.reserved !== reserved ||
        b.executed !== (expected.get(b.code) ?? 0) ||
        b.available !== b.approved - b.executed - b.reserved ||
        b.available < 0
      )
        issues.push(b.code + " 예약·지급·가용액 불일치");
      if (!month && b.reserved) issues.push(b.code + " 미지급 예약 잔액");
    }
    for (const m of moves.filter((m) => +m.date.slice(0, 4) === year)) {
      all.push({
        date: m.date,
        key: m.id,
        source: m.id,
        kind: m.kind,
        amount: m.amount,
        income: 0,
        expense: m.kind === "기금 사용" ? m.amount : 0,
        department: "공통",
        fund: m.kind === "계좌 이동" ? 0 : m.from,
        related: m.to === undefined ? undefined : String(m.to),
      });
    }
    // Reconcile the period view with the cumulative budget book by stable
    // item code, including payments made before a supplemental version.
    const traces = all
      .filter((t) => t.date.startsWith(prefix))
      .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
    for (const b of budgets) {
      b.executed = total(
        traces.filter(
          (t) =>
            t.line &&
            state.versions.find((v) => v.id === t.version)?.lines.find((l) => l.id === t.line)
              ?.item_code === b.code,
        ),
        (t) => (b.direction === "INCOME" ? t.income : t.expense),
      );
    }
    for (const direction of ["INCOME", "EXPENSE"]) {
      const value =
        total(traces, (t) => (direction === "INCOME" ? t.income : t.expense)) -
        total(
          budgets.filter((b) => b.direction === direction),
          (b) => b.executed,
        );
      if (value)
        budgets.push({
          id: direction === "INCOME" ? -1 : -2,
          code: "unlinked-" + direction,
          direction,
          name: direction === "INCOME" ? "미연결 수입" : "별도 기금 사용",
          department: "공통",
          org: "공통",
          approved: 0,
          reserved: 0,
          executed: value,
          available: 0,
        });
    }
    for (const f of funds) {
      for (const t of all) {
        if (month && Number(t.date.slice(5, 7)) > month) continue;
        const own = t.fund === f.id;
        const incoming = t.kind === "기금 대체" && Number(t.related) === f.id ? t.amount : 0;
        const outgoing = own && ["기금 대체", "외부 대체"].includes(t.kind) ? t.amount : 0;
        const inc = own ? t.income : 0,
          used = own ? t.expense : 0;
        if (!t.date.startsWith(prefix)) {
          f.opening += inc - used + incoming - outgoing;
          continue;
        }
        f.increase += inc;
        f.used += used;
        f.incoming += incoming;
        f.outgoing += outgoing;
      }
      f.ending = f.opening + f.increase - f.used + f.incoming - f.outgoing;
    }
    let difference = 0,
      entries = 0;
    const groups = journalGroups(traces);
    for (const [key, rows] of groups) {
      const matches = state.entries.filter((e) => e.sourceKey === key && e.status === "POSTED");
      const want = total(rows, (r) => r.amount);
      const actual = total(matches, (e) => e.total_debit);
      difference += Math.abs(want - actual);
      if (matches.length !== 1) issues.push(key + (matches.length ? " 전표 중복" : " 전표 누락"));
      else {
        const e = matches[0];
        if (
          actual !== want ||
          total(e.lines, (l: any) => l.credit) !== want ||
          total(e.lines, (l: any) => l.debit) !== want ||
          e.entry_date !== rows[0].date
        )
          issues.push(key + " 전표 금액·일자 불일치");
        for (const t of rows) t.entry = e.entry_no;
        entries++;
      }
    }
    for (const tx of state.transactions.filter(
      (t) => t.tx_date?.startsWith(prefix) && !t.reconciled_entry_id,
    )) {
      if (
        !giving?.rows.some(
          (r) =>
            r.method === "계좌" &&
            !r.parent &&
            r.external === tx.external_key &&
            r.date === tx.tx_date &&
            r.amount === tx.amount,
        )
      )
        issues.push("은행 #" + tx.id + " 미대사 거래");
    }
    for (const e of state.entries.filter(
      (e) => e.entry_date?.startsWith(prefix) && e.status === "POSTED",
    )) {
      if (!e.sourceKey || !groups.has(e.sourceKey)) issues.push(e.entry_no + " 원거래 미연결");
    }
    const income = total(traces, (t) => t.income),
      expense = total(traces, (t) => t.expense),
      balance = income - expense;
    const fundGap =
      total(funds, (f) => f.ending - f.opening) -
      balance +
      total(
        traces.filter((t) => t.kind === "외부 대체"),
        (t) => t.amount,
      );
    for (const f of funds.filter((f) => f.id !== 0)) {
      const original = state.funds.find((x) => x.id === f.id);
      const received = total(
        (giving?.rows ?? []).flatMap((r) => r.allocations.filter((a) => a.fund === f.id)),
        (a) => a.amount,
      );
      const transferred = total(
        moves.filter((t) => t.kind === "기금 대체" && t.to === f.id),
        (t) => t.amount,
      );
      const spent = total(
        moves.filter((t) => t.kind !== "계좌 이동" && t.from === f.id),
        (t) => t.amount,
      );
      if (original.ending_balance !== original.opening_balance + received + transferred - spent)
        issues.push(f.name + " 기금 원장 잔액 불일치");
    }
    if (fundGap) issues.push("기금 잔액 불일치");
    return {
      church,
      year,
      month,
      edition: 0,
      created: "",
      actor: 0,
      version: version?.id ?? 0,
      budget: total(
        budgets.filter((b) => b.direction === "EXPENSE"),
        (b) => b.approved,
      ),
      budgets,
      traces,
      issues,
      funds,
      income,
      expense,
      balance,
      entries,
      difference,
      fundGap,
      valid,
      pending,
      bank,
      cancelable,
    };
  }
  function handle(url: string, init?: RequestInit) {
    const [path, query] = url.split("?"),
      q = new URLSearchParams(query);
    const y = Number(q.get("year")),
      m = Number(q.get("month") ?? 0);
    check(
      path.startsWith(financePath) &&
        Number.isInteger(y) &&
        y >= 2000 &&
        y <= 2100 &&
        Number.isInteger(m) &&
        m >= 0 &&
        m <= 12,
      "회기·월 확인",
    );
    const rights = access(y);
    check(rights.view && (!q.has("church") || q.get("church") === church));
    const action = path.slice(financePath.length);
    const scope = ym(y, m),
      current = active(y, m);
    const history = closes.filter((s) => s.report.year === y && s.report.month === m);
    if (action === "list" && (init?.method ?? "GET") === "GET") {
      const edition = Number(q.get("edition"));
      const chosen = edition ? history.find((h) => h.report.edition === edition) : current;
      check(!edition || chosen, "확정본 확인");
      if (rights.publicOnly) {
        check(!edition || chosen?.active);
        return { publicOnly: true, published: current ? publicReport(current.report) : undefined };
      }
      const view: BookView = {
        publicOnly: false,
        canEdit: rights.edit,
        canClose: rights.approve,
        current: chosen?.report ?? build(y, m),
        locked: !!current || closed(y, 0),
        reopen: current?.request?.reason,
        history: history.map((h) => ({
          edition: h.report.edition,
          income: h.report.income,
          expense: h.report.expense,
          active: h.active,
          reason: h.reason,
        })),
        carry: active(y - 1) ? total(active(y - 1)!.report.funds, (f) => f.ending) : undefined,
      };
      return view;
    }
    check(!rights.publicOnly && init?.method === "POST");
    const b = JSON.parse(String(init.body ?? "{}"));
    check(b && (!("church" in b) || b.church === church) && (!("year" in b) || b.year === y));
    const request = reason(b.request);
    check(!requests.has(request), "중복 요청");
    const actor = rights.actor;
    if (action === "request" || action === "reopen") {
      check(
        current &&
          (!m ||
            (!closed(y, 0) &&
              !closes.some((s) => s.active && s.report.year === y && s.report.month > m))) &&
          !closes.some((s) => s.active && s.report.year > y),
        "후속 마감부터 재개방하세요.",
      );
      if (action === "request") {
        check(rights.edit && !current.request);
        current.request = { actor, reason: reason(b.reason) };
      } else {
        check(rights.approve && current.request && current.request.actor !== actor);
        current.reason =
          "#" +
          current.request.actor +
          " " +
          current.request.reason +
          " · 승인 #" +
          actor +
          " " +
          reason(b.reason);
        current.active = false;
        ctl.locks.delete(scope);
      }
    } else if (action === "close") {
      check(rights.approve && !current && !closed(y, 0), "마감 권한 또는 중복 확인");
      const report = build(y, m);
      check(!report.issues.length, report.issues.join(" / "));
      if (m) {
        check(
          !closes.some((c) => c.active && c.report.year === y && c.report.month > m),
          "후속 월부터 재개방하세요.",
        );
        for (let month = 1; month < m; month++) {
          if (closed(y, month)) continue;
          check(!build(y, month).traces.length, "이전 거래 월 마감 필요");
        }
      }
      if (!m) {
        check(
          !closes.some((c) => c.report.year === y && c.report.month && !active(y, c.report.month)),
          "재개방한 월을 먼저 마감하세요.",
        );
        const months = new Set(report.traces.map((t) => Number(t.date.slice(5, 7))));
        check(
          [...months].every((n) => closed(y, n)),
          "거래 월의 마감 필요",
        );
        check(!closes.some((s) => s.active && s.report.year > y), "후속 회기 확인");
      }
      report.actor = actor;
      report.created = new Date().toISOString();
      report.edition = history.length + 1;
      closes.push({ report: clone(report), active: true });
      ctl.locks.add(scope);
    } else {
      check(rights.edit && !current && !closed(y, 0));
      const report = build(y, m);
      if (action === "post") {
        const additions: State["entries"] = [];
        for (const [key, rows] of journalGroups(report.traces)) {
          if (state.entries.some((e) => e.sourceKey === key && e.status === "POSTED")) continue;
          const t = rows[0],
            amount = total(rows, (r) => r.amount);
          openPeriod(state, t.date);
          let debit = 1,
            credit = 2;
          if (t.kind === "반환") {
            debit = 2;
            credit = 1;
          }
          if (["지급", "기금 사용"].includes(t.kind)) {
            debit = 3;
            credit = 1;
          }
          if (t.kind === "지급 취소") {
            debit = 1;
            credit = 3;
          }
          if (["외부 대체", "기금 대체"].includes(t.kind)) {
            debit = 5;
            credit = 1;
          }
          if (t.kind === "계좌 이동") {
            debit = Number(t.related);
            credit = moves.find((x) => x.id === key)!.from;
          }
          const id: number = state.entries.length + additions.length + 1;
          additions.push({
            id,
            entry_no: "JE-" + id,
            entry_date: t.date,
            sourceKey: key,
            originalKey: t.related,
            description: t.kind,
            actor,
            total_debit: amount,
            status: "POSTED",
            status_label: "확정",
            lines: [
              { account_id: debit, debit: amount, credit: 0 },
              { account_id: credit, debit: 0, credit: amount },
            ],
          });
        }
        state.entries.unshift(...additions);
      } else if (action === "move") {
        check(validDay(b.date) && b.date.startsWith(scope), "거래일 확인");
        openPeriod(state, b.date);
        const amount = money(b.amount),
          kind = b.kind;
        check(["기금 사용", "기금 대체", "외부 대체", "계좌 이동"].includes(kind), "이동 구분");
        if (kind === "계좌 이동") {
          check(
            b.from !== b.to &&
              [b.from, b.to].every((id) =>
                state.accounts.some((a) => a.id === id && a.account_type === "ASSET"),
              ),
            "계좌 확인",
          );
        } else {
          const fund = report.funds.find((f) => f.id === b.from);
          check(fund && fund.ending >= amount, "기금 잔액 부족");
          if (kind === "기금 대체")
            check(b.from !== b.to && report.funds.some((f) => f.id === b.to), "도착 기금 확인");
        }
        const note = reason(b.reason);
        if (kind !== "계좌 이동") {
          const from = state.funds.find((f) => f.id === b.from);
          const to = kind === "기금 대체" ? state.funds.find((f) => f.id === b.to) : undefined;
          if (from) {
            from.outflow += amount;
            from.ending_balance -= amount;
          }
          if (to) {
            to.inflow += amount;
            to.ending_balance += amount;
          }
        }
        moves.push({
          id: "M/" + (moves.length + 1),
          date: b.date,
          amount,
          kind,
          from: b.from,
          to: b.to,
          actor,
          reason: note,
        });
      } else if (action === "void") {
        const h = state.history.find((h) => h.reference === b.key);
        check(
          h && h.portions && !h.reversed && report.cancelable.some((c) => c.key === b.key),
          "취소 대상 확인",
        );
        const e = state.expenses.find((e) => e.id === h.expenseId)!;
        check(
          state.history.find((x) => x.expenseId === e.id && !x.reversed) === h,
          "최근 지급부터 취소하세요.",
        );
        const v = state.versions.find((v) => v.id === e.budgetVersion)!;
        openPeriod(state, report.traces.find((t) => t.key === "P/" + h.reference)!.date);
        const lines = h.portions.map((p) => ({
          line: v.lines.find((l) => l.id === p.line)!,
          amount: p.amount,
        }));
        check(
          lines.every((x) => x.line.executed_amount >= x.amount),
          "집행액 확인",
        );
        h.reversed = { reason: reason(b.reason), actor, at: new Date().toISOString() };
        for (const { line, amount } of lines) {
          line.executed_amount -= amount;
          line.reserved_amount += amount;
        }
        e.paid_amount -= h.amount;
        e.remaining_amount += h.amount;
        e.status = e.paid_amount ? "PARTIALLY_PAID" : "APPROVED";
      } else throw Error("지원하지 않는 작업");
    }
    requests.add(request);
    return { ok: true };
  }
  return async <T>(url: string, init?: RequestInit) => clone(handle(url, init)) as T;
}
