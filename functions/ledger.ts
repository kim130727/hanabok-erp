import {openPeriod,openYear,type Control} from "./period";
import { generate, validateTerm } from "./recurring";
import { cycles } from "../src/financeDates";
import { check, money } from "./rules";
import type { BudgetLineItem } from "../src/features/erp/ErpWorkspace";
export type Row = {
  item_name: string;
  category_name: string;
  amount: number | null;
  direction: "EXPENSE" | "INCOME";
  basis_note: string;
};
export async function readBudgetBook(file: File) {
  const { Workbook } = (await import("exceljs")).default;
  const wb = new Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  return wb;
}

export async function parseSheet(file: File) {
  check(
    file.size <= 10485760 && /\.(xlsx|csv)$/i.test(file.name),
    "10MB 이하의 Excel 또는 CSV 파일을 선택하세요.",
  );
  const rows: any[] = [];
  let incomeTotal: number | null = null;
  let missingIncomeSubtotal = false;
  const aggregate = /^(?:계|소계|합계|총계|총합계|누계|사례비총액|수입지출차액)$|(?:소계|합계|총계)$/;
  const compact = (s = "") => s.replace(/\s+/g, "");
  const add = (name: string, data: string[][], template = false) => {
    const sheet = compact(name);
    if (/총괄표|총괄예산|예산총괄/.test(sheet)) return;
    const income = /수입|income/i.test(sheet);
    const header = data.findIndex(cells => cells?.some(x => /^(비목|세목|항목|계정(과목)?|세부(항목)?|item)$/i.test(compact(x))));
    const h = data[header < 0 ? 0 : header] ?? [];
    const col = (re: RegExp, fallback: number) => {
      const index = h.findIndex(x => re.test(compact(x)));
      return index < 0 ? fallback : index;
    };
    const itemIndex = col(/비목|세목|항목|계정|세부|item/i, template && income ? 0 : 1);
    const amountIndex = template ? (income ? 4 : 5) : col(/예산|금액|편성|amount/i, 2);
    const categoryIndex = col(/분류|관항|부서|위원회|category/i, 0);
    const directionIndex = col(/구분|방향|유형|direction/i, -1);
    const noteIndex = col(/근거|비고|note/i, template ? -1 : 3);
    let category = "";
    data.forEach((cells, index) => {
      const row = index + 1;
      if (index <= (template ? 1 : Math.max(0, header))) return;
      const item = cells[itemIndex]?.trim() ?? "";
      const raw = cells[amountIndex]?.trim() ?? "";
      const invalid = !!raw && (!/^(?:\d+|\d{1,3}(?:,\d{3})+)\s*원?$/.test(raw) ||
        !Number.isSafeInteger(Number(raw.replace(/[,원]/g, ""))));
      const value = invalid || !raw ? null : Number(raw.replace(/[,원]/g, ""));
      if (template && income && row === 6) {
        missingIncomeSubtotal = value === null;
        return;
      }
      if (template && income && row >= 12) {
        if (row === 12) incomeTotal = value;
        return;
      }
      if (template && /재정/.test(sheet) && row >= 18) return;
      const label = cells[categoryIndex]?.trim();
      if (label && !aggregate.test(compact(label))) category = label;
      if (!item) return; // group heading without an item
      const subtotal = (template && !income && /^(관리|재정|선교|가족|예배|교육[12]?|기타)위원회$/.test(compact(item))) || aggregate.test(compact(item)) ||
        (categoryIndex !== itemIndex && aggregate.test(compact(label)));
      const error = invalid || (!template && cells.some(x => /^#(REF!|VALUE!|DIV\/0!|N\/A)/.test(x)));
      const section = template && /교육/.test(sheet) ? (row <= 8 ? "교육1" : "교육2") : name;
      rows.push({
        id: rows.length + 1,
        sheet_name: name,
        source_row: row,
        item_name: item,
        category_name: template ? section : category,
        direction: income || (!template && /수입|income/i.test(category + (cells[directionIndex] ?? "")))
          ? "INCOME" : "EXPENSE",
        stored_amount: error ? null : value,
        basis_note: cells[noteIndex] || "",
        has_formula_error: error,
        is_subtotal: subtotal,
        resolved: false,
      });
    });
  };
  if (file.name.toLowerCase().endsWith(".csv")) {
    const data: string[][] = [];
    let row: string[] = [],
      v = "",
      quoted = false;
    const text = (await file.text()) + "\n";
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') {
          v += '"';
          i++;
        } else quoted = !quoted;
      } else if (!quoted && (c === "," || c === "\n")) {
        row.push(v.trim());
        v = "";
        if (c === "\n") {
          data.push(row);
          row = [];
        }
      } else v += c;
    }
    check(!quoted, "CSV 따옴표를 확인하세요.");
    add(file.name, data);
  } else {
    const wb = await readBudgetBook(file);
    // Recognize the documented layout by its sheets, never by a filename alone.
    const church = ["총괄", "수입예산", "관리", "재정", "선교", "가족", "예배", "교육", "기타"]
      .every(label => wb.worksheets.some(s => compact(s.name).includes(label)));
    wb.eachSheet((sheet) => {
      if (/총괄/.test(sheet.name)) return;
      const data: string[][] = [];
      sheet.eachRow((r) => {
        const cells: string[] = [];
        r.eachCell({ includeEmpty: true }, (c, i) => {
          cells[i - 1] =
            c.formula && c.result == null
              ? "#REF!"
              : String(c.result ?? c.text ?? "");
        });
        data[r.number - 1] = cells;
      });
      const template = church && /수입예산|관리|재정|선교|가족|예배|교육|기타/.test(compact(sheet.name));
      if (template && /수입/.test(compact(sheet.name)) && !data[5]) missingIncomeSubtotal = true;
      add(sheet.name, data, template);
    });
  }
  check(rows.length, "가져올 항목이 없습니다.");
  const total = (dir: string) =>
    rows.reduce(
      (a, r) =>
        a + (r.direction === dir && !r.is_subtotal ? r.stored_amount || 0 : 0),
      0,
    );
  return {
    rows,
    summary: {
      recalculated_income: total("INCOME"),
      recalculated_expense: total("EXPENSE"),
      formula_error_count: rows.filter((r) => !r.is_subtotal && r.has_formula_error).length,
      missing_income_subtotal: missingIncomeSubtotal,
      income_difference: incomeTotal === null ? null : total("INCOME") - incomeTotal,
    },
  };
}

export interface LedgerState {
  control?:Control;
  planningImports?: Set<string>;
  versions: {
    id: number;
    fiscal_year: number;
    title: string;
    version_no: number;
    status: string;
    status_label: string;
    lines: BudgetLineItem[];
    source?: number;
    planId?: string;
  }[];
  funds: any[];
  donations: any[];
  entries: any[];
  transactions: any[];
  schedules: any[];
  batches: any[];
  accounts: any[];
}
export function ledger(
  finance: () => boolean,
  state: LedgerState,
  department: string,
) {
  const {
    versions,
    funds,
    donations,
    entries,
    transactions,
    schedules,
    batches,
    accounts,
  } = state;
  let serial = Math.max(
    0,
    ...versions.flatMap((v) => v.lines.map((l) => l.id)),
  );
  function balance(l: BudgetLineItem) {
    Object.defineProperty(l, "available_amount", {
      enumerable: true,
      configurable: true,
      get() {
        return l.approved_amount - l.reserved_amount - l.executed_amount;
      },
    });
    return l;
  }
  versions.forEach((v) => v.lines.forEach(balance));
  function lineFrom(r: Row): BudgetLineItem {
    check(
      ["EXPENSE", "INCOME"].includes(r.direction) &&
        r.item_name.trim() &&
        (r.amount === null ||
          (Number.isSafeInteger(r.amount) && r.amount >= 0)),
      "예산 항목과 금액을 확인하세요.",
    );
    return balance({
      item_name: r.item_name,
      amount: r.amount,
      category_name: r.category_name,
      direction: r.direction,
      basis_note: r.basis_note ?? "",
      id: ++serial,
      item_code: "B" + serial,
      department_name: department,
      approved_amount: r.amount ?? 0,
      reserved_amount: 0,
      executed_amount: 0,
      available_amount: 0,
    });
  }
  const byId = (id: number) => versions.find((v) => v.id === id)!;
  const line = (id: number) =>
    versions.flatMap((v) => v.lines).find((l) => l.id === id)!;
  async function handle(url: string, b: any, post: boolean, chair: boolean) {
    const [route, key, action] = url
        .split("?")[0]
        .replace("/api/v1/erp/", "")
        .split("/"),
      id = Number(key);
    const manage = finance();
    if (route === "budgets" && !post) {
      const v =
        byId(Number(url.split("version_id=")[1])) ||
        versions.find((v) => v.status === "ACTIVE") ||
        versions[0];
      return structuredClone({
        versions,
        lines: v?.lines ?? [],
        selected_version_id: v?.id ?? null,
        permissions: {
          can_create_expense: true,
          can_manage_budget: manage,
          can_approve_budget: manage || chair,
          can_confirm_payment: manage,
        },
      });
    }
    if (route === "budget-versions" && post && action === "approve") {
      const v = byId(id);
      check((manage || chair) && v.status === "DRAFT");
      openYear(state,Number(v.fiscal_year));
      check(!versions.some(item=>item.fiscal_year===Number(v.fiscal_year) && item.status==="ACTIVE" && item.planId),
        "다년도 확정본 변경은 추경으로 진행하세요.");
      const batch = batches.find((b) => b.id === v.source);
      check(
        !batch?.rows.some(
          (r: any) => r.has_formula_error && !r.resolved && !r.is_subtotal,
        ),
        "미해결 수식 오류가 있습니다.",
      );
      check(!batch?.summary?.income_difference,
        "수입 상세와 원본 합계가 다릅니다. 원자료를 대조한 뒤 수정본을 이관하세요.");
      for (const old of versions)
        if (old.fiscal_year === v.fiscal_year && old.status === "ACTIVE")
          Object.assign(old, { status: "CLOSED", status_label: "종료" });
      v.status = "ACTIVE";
      v.status_label = "집행 중";
      return { version: v };
    }
    check(manage);
    if (route === "recurring" && !post) return { schedules: structuredClone(schedules) };
    switch (route) {
      case "budgets": {
        openYear(state,Number(b.version_id?byId(b.version_id)?.fiscal_year:b.year));
        serial = Math.max(serial,...versions.flatMap(v=>v.lines.map(l=>l.id)));
        check(b.lines.length, "예산 과목이 필요합니다.");
        if (b.source_import_batch_id != null) {
          const source = batches.find(x => x.id === b.source_import_batch_id);
          check(source && !b.version_id && (source.year == null || source.year === b.year), "이관 내역과 회계연도를 확인하세요.");
          check(!versions.some(v => v.source === source.id), "이미 예산안으로 저장한 이관 자료입니다.");
        }
        if (b.version_id) {
          const draft = byId(b.version_id);
          check(draft?.status === "DRAFT", "확정 예산은 변경할 수 없습니다.");
          const updates = b.lines.map(lineFrom);
          for (const next of updates) {
            const existing = draft.lines.find(
              (l) =>
                l.direction === next.direction &&
                l.item_name === next.item_name &&
                l.category_name === next.category_name,
            );
            if (existing) {
              existing.amount = next.amount;
              existing.approved_amount = next.approved_amount;
              existing.basis_note = next.basis_note;
            } else draft.lines.push(next);
          }
          return { version: draft };
        }
        const version: LedgerState["versions"][number] = {
          id: versions.length + 1,
          fiscal_year: Number(b.year),
          title: b.title,
          status: "DRAFT",
          status_label: "초안",
          version_no: versions.length + 1,
          lines: b.lines.map(lineFrom),
        };
        if (b.source_import_batch_id) version.source = b.source_import_batch_id;
        versions.unshift(version);
        return { version };
      }
      case "budget-imports": {
        if (id) {
          const batch = batches.find((r) => r.id === id);
          if (action === "resolve") {
            check(b.resolution_note.trim());
            Object.assign(
              batch.rows.find((r: any) => r.id === b.row_id),
              { resolved: true, resolution_note: b.resolution_note },
            );
          }
          return { batch, rows: batch.rows };
        }
        if (!post) return { batches };
        const file = b.get("file") as File;
        const parsed = await parseSheet(file);
        const key =
          (Number(b.get("year")) || b.get("year")) +
          "-" +
          Array.from(
            new Uint8Array(
              await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
            ),
          ).join(".");
        check(
          !state.planningImports?.has(key) && !batches.some((x) => x.key === key),
          "동일한 예산 파일이 이미 등록되었습니다.",
        );
        const batch = {
          id: batches.length + 1,
          key,
          filename: file.name,
          year: Number(b.get("year")) || null,
          ...parsed,
        };
        batches.unshift(batch);
        return { batch };
      }
      case "recurring": {
        if (action === "generate") {
          check(Number.isSafeInteger(id) && id > 0, "계약 ID 오류");
          return generate(schedules.find(s => s.id === id), b.occurrence_date);
        }
        check(!key && !action, "지원하지 않는 정기지출 요청입니다.");
        check(line(b.budget_item_id)?.direction === "EXPENSE", "지출 항목을 확인하세요.");
        check(typeof b.title === "string" && b.title.trim(), "건명이 필요합니다.");
        money(b.expected_amount);
        const cycle = validateTerm(b);
        const schedule = {
          ...b, id: schedules.reduce((max, s) => Math.max(max, s.id), 0) + 1,
          cycle_label: cycles[cycle], occurrences: [],
        };
        schedules.push(schedule);
        return structuredClone({ schedules, schedule });
      }
      case "funds":
        if (post) {
          check(!state.control?.locks.size || b.opening_balance===0,"마감 후 기초잔액 변경 불가");
          check(Number.isSafeInteger(b.opening_balance));
          check(!funds.some((f) => f.code === b.code), "중복 기금 코드");
          funds.push({
            ...b,
            id: funds.length + 1,
            inflow: 0,
            outflow: 0,
            ending_balance: b.opening_balance,
          });
        }
        return { funds: structuredClone(funds) };
      case "donations":
        if (post) {
          const allocations = b.allocations.map((r: any) => {
            const fund = funds.find((f) => f.id === r.fund_id);
            check(fund, "기금을 선택하세요.");
            return { fund, n: money(r.amount) };
          });
          let total = 0;
          for (const { fund, n } of allocations) {
            fund.inflow += n;
            fund.ending_balance += n;
            total += n;
          }
          money(total);
          donations.unshift({
            ...b,
            id: donations.length + 1,
            total_amount: total,
            donor_display: b.is_anonymous ? "무명" : b.donor_label,
          });
        }
        return { donations: [...donations] };
      case "accounts":
        if (post) {
          check(!accounts.some((a) => a.code === b.code), "중복 계정 코드");
          accounts.push({ ...b, id: accounts.length + 1 });
        }
        return { accounts: [...accounts] };
      case "journal-entries":
        if (post) {
          let lines = b.lines,
            description = b.description;
          const old = entries.find((e) => e.id === id);
          openPeriod(state,b.entry_date||new Date().toISOString());
          if(old){check(action==="reverse","역분개 경로를 확인하세요.");openPeriod(state,old.entry_date);check(!old.sourceKey,"통합 전표는 원거래에서 정정하세요.");}
          if (action === "reverse") {
            check(
              old?.status === "POSTED" && b.reason.trim(),
              "역분개 사유와 원전표를 확인하세요.",
            );
            lines = old.lines.map((l: any) => ({
              ...l,
              debit: l.credit,
              credit: l.debit,
            }));
            description = "역분개 " + old.entry_no + " · " + b.reason;
          }
          if(action==="reverse")check(old,"원전표 확인");
          let dr = 0,
            cr = 0;
          for (const l of lines) {
            check(
              accounts.some((a) => a.id === l.account_id) &&
                Number.isSafeInteger(l.debit) &&
                Number.isSafeInteger(l.credit) &&
                l.debit >= 0 &&
                l.credit >= 0 &&
                !(l.debit && l.credit),
              "계정과 차대 금액을 확인하세요.",
            );
            money(l.debit + l.credit);
            dr += l.debit;
            cr += l.credit;
          }
          money(dr);
          check(dr === cr && dr > 0, "차대 불일치");
          if (old)
            Object.assign(old, {
              status: "REVERSED",
              status_label: "역분개됨",
            });
          entries.unshift({
            id: entries.length + 1,
            entry_no: "JE-" + (entries.length + 1),
            reversalOf:old?.id,
            entry_date: b.entry_date || new Date().toISOString().slice(0, 10),
            lines,
            description,
            total_debit: dr,
            status: "POSTED",
            status_label: "확정",
          });
        }
        return { entries: structuredClone(entries) };
      case "bank-reconciliations":
        if (post && b.bank_transaction_id) {
          const tx = transactions.find((t) => t.id === b.bank_transaction_id),
            entry = entries.find((e) => e.id === b.journal_entry_id);
          check(
            tx &&
              !tx.reconciled_entry_id &&
              !transactions.some(
                (t) => t.reconciled_entry_id === b.journal_entry_id,
              ) &&
              entry?.status === "POSTED" &&
              Math.abs(tx.amount) === entry.total_debit,
            "미대사 거래와 동일 금액의 확정 전표를 선택하세요.",
          );
          openPeriod(state,entry.entry_date);
          openPeriod(state,tx.tx_date||tx.transaction_date||tx.date||entry.entry_date);
          check(!entry.sourceKey,"통합 원거래에서 대사하세요.");
          Object.assign(tx, {
            status_label: "대사 완료",
            reconciled_entry_id: entry.id,
          });
        } else if (post) {
          check(
            !transactions.some((t) => t.external_key === b.external_key),
            "중복 거래번호",
          );
          check(Number.isSafeInteger(b.amount));
          money(Math.abs(b.amount));
          openPeriod(state,b.tx_date||b.transaction_date||b.date||new Date().toISOString());
          transactions.unshift({
            ...b,
            id: transactions.length + 1,
            status_label: "미대사",
          });
        }
        return { transactions: structuredClone(transactions) };
      default:
        throw Error("지원하지 않는 요청");
    }
  }
  return {
    line,
    handle,
    validate(v: number, id: number) {
      check(
        byId(v)?.status === "ACTIVE" &&
          byId(v).lines.some((l) => l.id === id && l.direction === "EXPENSE"),
        "집행 중인 예산 과목을 선택하세요.",
      );
    },
  };
}
