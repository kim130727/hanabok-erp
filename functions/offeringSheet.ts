import { readBudgetBook } from "./ledger";
import { check, money } from "./rules";
import { validDay } from "../src/financeDates";
import type { Entry, Preview, Staged } from "../src/offerings";

export function field(value: unknown, label: string): string {
  check(typeof value === "string" && value.trim() && value.length <= 120, label + " 확인");
  return value.trim();
}
export function validate(input: Entry): Entry {
  check(input && validDay(input.date), "수납일 확인");
  check(input.method === "계좌" || input.method === "현금", "수납 수단 확인");
  check(typeof input.anonymous === "boolean", "무명 구분 확인");
  return {
    date: input.date,
    method: input.method,
    anonymous: input.anonymous,
    service: field(input.service, "예배"),
    external: field(input.external, "거래 번호"),
    amount: money(input.amount),
    payer: input.anonymous ? "무명" : field(input.payer, "입금자"),
  };
}
export async function parseOfferings(file: File): Promise<Preview> {
  check(
    file instanceof File && /\.xlsx$/i.test(file.name) && file.size <= 10485760,
    "10MB 이하 XLSX 필요",
  );
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const book = await readBudgetBook(file).catch(() => {
    throw Error("XLSX 읽기 실패");
  });
  const rows: Staged[] = [];
  for (const sheet of book.worksheets) {
    const map = new Map<string, number>();
    sheet.getRow(1).eachCell((c, i) => map.set(c.text.trim(), i));
    const columns = [
      ["일자", "수납일", "헌금일"],
      ["예배", "예배명"],
      ["수단", "수납수단"],
      ["입금자", "입금자명", "헌금자"],
      ["금액", "수납액", "헌금액"],
      ["거래ID", "거래번호", "외부거래ID"],
    ];
    const indexes = columns.map((names) => {
      const col = names.map((n) => map.get(n)).find(Boolean);
      check(col, "열 누락 · " + names[0]);
      return col;
    });
    sheet.eachRow((row, index) => {
      if (index === 1) return;
      const [date, service, method, payer, amount, external] = indexes.map((c) => row.getCell(c));
      const raw = amount.text.trim();
      const entry: Staged = {
        date: date.value instanceof Date ? date.value.toISOString().slice(0, 10) : date.text.trim(),
        service: service.text.trim(),
        method: method.text.trim() as Entry["method"],
        payer: payer.text.trim(),
        anonymous: payer.text.trim() === "무명",
        amount: /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw) ? Number(raw.replaceAll(",", "")) : 0,
        external: external.text.trim(),
        source: { sheet: sheet.name, row: index, digest },
      };
      try {
        Object.assign(entry, validate(entry));
      } catch (e) {
        entry.error = (e as Error).message;
      }
      rows.push(entry);
      check(rows.length <= 3000, "최대 3,000행입니다.");
    });
  }
  check(rows.length, "수납 행 누락");
  return { rows, digest };
}
