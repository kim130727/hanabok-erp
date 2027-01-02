import type { Cell } from "exceljs";
import {
  fields,
  sum,
  type Field,
  type Mapping,
  type Template,
  type Amounts,
  type Preview,
  type PlanLine,
} from "../src/budgetPlan";
import { readBudgetBook } from "./ledger";
import { check } from "./rules";

const clean = (x: string) => x.replace(/\s/g, "");
export function wonCell(value: unknown, unit: string): number | null {
  check(unit === "원" || unit === "만원", "지원하지 않는 단위");
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  const m = /^(?:(\d+)|(\d{1,3}(?:,\d{3})+))(?:\.(\d+))?$/.exec(String(value).trim());
  check(m, "음수·수식 오류 또는 금액 형식 오류");
  const precision = unit === "만원" ? 4 : 0;
  const fraction = (m[3] ?? "").replace(/0+$/, "");
  check(fraction.length <= precision, "1원 미만의 금액");
  const amount = Number((m[1] ?? m[2]).replaceAll(",", "") + fraction.padEnd(precision, "0"));
  check(Number.isSafeInteger(amount), "금액 범위 초과");
  return amount;
}

function value(cell: Cell) {
  if (!cell.formula) return cell.value;
  check(cell.result != null, "수식 계산 결과 누락");
  return cell.result;
}

const expected: Record<string, number> = {
  수입예산: 8,
  관리: 7,
  재정: 15,
  선교: 4,
  가족: 4,
  예배: 4,
  교육: 13,
  기타: 6,
};
const article = /^(비목|세목|항목|계정과목|품목)$/;
const group = /^(구분|부서|분류|위원회)$/;
const total = /^(계|합계|총계|소계|총합계|누계|사례비총액)$/;

export async function inspectWorkbook(file: File, year: number, template: Template, digest: string) {
  check(/\.xlsx$/i.test(file.name) && file.size <= 10485760, "10MB 이하의 XLSX를 선택하세요.");
  const book = await readBudgetBook(file);
  const out: Preview = {
    year,
    digest,
    filename: file.name,
    lines: [],
    sheets: [],
    errors: [],
    checks: [],
  };
  const { lines, errors } = out;
  const seen = new Set<string>();
  const references: {
    sheet: string;
    row: number;
    label: string;
    values: Amounts;
    summary: boolean;
    start: number;
  }[] = [];
  const summary = book.worksheets.find((s) => /총괄/.test(s.name));
  const sections = Object.keys(expected).filter((name) =>
    book.worksheets.some((s) => s.name.includes(name) && s !== summary),
  );
  // A damaged standard workbook must not silently fall back to a custom import.
  const standard = sections.length >= Object.keys(expected).length - 1;
  if (standard) {
    if (!summary) errors.push("예산 총괄표 누락");
    for (const section of Object.keys(expected)) {
      if (!sections.includes(section)) errors.push(section + " 시트 누락");
    }
  }
  for (const name of Object.keys(template.sheets))
    if (!book.getWorksheet(name)) errors.push(name + " 시트 없음");
  for (const sheet of book.worksheets) {
    const name = sheet.name;
    const isSummary = sheet === summary;
    const map: Mapping = template.sheets[name] ?? {};
    const section = standard ? (Object.keys(expected).find((k) => name.includes(k)) ?? name) : name;
    const direction = map.direction ?? (/수입/.test(name) ? "INCOME" : "EXPENSE");
    check(direction === "INCOME" || direction === "EXPENSE", "수입·지출 매핑 오류");
    const title = sheet.getCell("A1").text;
    let header = map.header ?? 0;
    if (!header)
      for (let r = 1; r <= Math.min(sheet.rowCount, 12); r++) {
        const labels = new Set<string>();
        sheet.getRow(r).eachCell((c) => {
          if (/^(?:19|20)\d\d년?(예산|결산)/.test(clean(c.text))) labels.add(clean(c.text));
        });
        if (labels.size >= 3) {
          header = r;
          break;
        }
      }
    if (!Number.isInteger(header) || header < 1 || header > sheet.rowCount) {
      errors.push(name + " 헤더 행을 지정하세요.");
      continue;
    }
    const labels = new Map<string, string>();
    sheet.getRow(header).eachCell((c) => labels.set(c.address.replace(/\d+$/, ""), clean(c.text)));
    const find = (re: RegExp) => [...labels].find(([, s]) => re.test(s))?.[0];
    const itemCol = map.item ?? find(article);
    const deptCol = map.department ?? find(group);
    const specs = {
      closed: new RegExp("^" + (year - 2) + "년?결산$"),
      previous: new RegExp("^" + (year - 1) + "년?예산(안)?$"),
      forecast: new RegExp("^" + (year - 1) + "년?결산예상$"),
      budget: new RegExp("^" + year + "년?예산(안)?$"),
      actual: new RegExp("^" + (year - 1) + "년?(집행|집행실적|실적)$"),
    };
    const columns = Object.fromEntries(
      [...fields, "actual" as const].map((key) => [key, map.columns?.[key] ?? find(specs[key])]),
    );
    const mapped = [itemCol, deptCol, ...Object.values(columns)].filter(
      (x): x is string => x !== undefined,
    );
    if (
      !itemCol ||
      fields.some((k) => !columns[k]) ||
      new Set(mapped).size !== mapped.length ||
      mapped.some((c) => !/^[A-Z]{1,3}$/.test(c) || !labels.has(c))
    ) {
      errors.push(name + " 비목·연도별 열 누락 또는 매핑 중복");
      continue;
    }
    for (const key of [...fields, "actual" as const]) {
      const text = labels.get(columns[key] ?? "") ?? "";
      if (/\d{4}/.test(text) && !specs[key].test(text))
        errors.push(name + " " + text + " 연도 또는 열 의미 불일치");
    }
    let unit = map.unit ?? "원";
    let foundUnit = map.unit;
    for (let r = 1; r <= header; r++)
      sheet.getRow(r).eachCell((c) => {
        const match = /단위[:：]?([가-힣]+)/.exec(clean(c.text));
        if (
          match &&
          ((match[1] !== "원" && match[1] !== "만원") || (foundUnit && foundUnit !== match[1]))
        )
          errors.push(name + " 단위 확인 " + match[1]);
        else if (match) foundUnit = unit = match[1] as "원" | "만원";
      });
    const formulas: number[] = [];
    out.sheets.push({
      name,
      title,
      header,
      unit,
      merges: sheet.model.merges ?? [],
      formulas,
      years: [year - 2, year - 1, year],
    });
    let department = section,
      start = header + 1;
    const countBefore = lines.length;
    sheet.eachRow((row, index) => {
      let formula = false;
      row.eachCell((c) => {
        if (c.formula) formula = true;
      });
      if (formula) formulas.push(index);
      if (index <= header) return;
      const key = name + "!" + index;
      const item = row.getCell(itemCol).text.trim();
      const dept = deptCol ? row.getCell(deptCol).text.trim() : "";
      const override = map.totals?.[index];
      if (override === "제외" || clean(item) === "사례비총액") return;
      if (!item && !dept && !row.hasValues) return;
      const read = (col?: string) => {
        if (!col) return null;
        try {
          const raw = value(row.getCell(col));
          if (isSummary && (override ?? clean(item)).endsWith("차액") && /^-\d/.test(String(raw)))
            return -wonCell(String(raw).slice(1), unit)!;
          return wonCell(raw, unit);
        } catch (e) {
          errors.push(key + " " + col + " " + (e as Error).message);
          return null;
        }
      };
      const amounts: Amounts = {
        closed: read(columns.closed),
        previous: read(columns.previous),
        forecast: read(columns.forecast),
        budget: read(columns.budget),
      };
      const label = override ?? clean(item || dept);
      if (isSummary || override || total.test(label)) {
        if (!label) {
          errors.push(key + " 집계 이름 누락");
          return;
        }
        references.push({ sheet: name, row: index, label, values: amounts, summary: isSummary, start });
        if (label === "소계") start = index + 1;
        return;
      }
      if (!item) {
        if (dept && fields.every((k) => amounts[k] === null)) {
          department = dept;
          return;
        }
        errors.push(key + " 비목 누락");
        return;
      }
      if (dept) department = dept;
      const link = template.links[key];
      const line: PlanLine = {
        key,
        sheet: name,
        row: index,
        direction,
        ...amounts,
        actual: read(columns.actual),
        organization: link?.organization ?? map.organization ?? section,
        department: link?.department ?? department,
        item: link?.item ?? item,
        account: link?.account ?? template.accounts[direction],
        report:
          link?.report ??
          (section === "관리" && ["월세", "관리비"].includes(item) ? "월세관리비" : item),
      };
      if (
        [line.item, line.organization, line.department, line.account, line.report].some(
          (v) => !v?.trim(),
        )
      )
        errors.push(key + " 조직·부서·비목·계정·보고서 매핑 누락");
      const identity = JSON.stringify(
        [direction, line.organization, line.department, line.item].map(clean),
      );
      if (seen.has(identity)) errors.push(key + " 중복 비목");
      seen.add(identity);
      if (line.budget === null) errors.push(key + " 편성액 미입력");
      lines.push(line);
    });
    if (!isSummary && lines.length === countBefore) errors.push(name + " 상세 행 누락");
    if (standard && !isSummary && expected[section] && lines.length - countBefore !== expected[section])
      errors.push(name + " 상세 행 수 불일치");
    for (const n of Object.keys(map.totals ?? {}))
      if (!Number.isInteger(+n) || +n <= header || +n > sheet.rowCount || !sheet.getRow(+n).hasValues)
        errors.push(name + " 집계 행 매핑 오류 " + n);
  }
  if (!lines.length) errors.push("상세 행이 없습니다.");
  const income = sum(lines.filter((l) => l.direction === "INCOME"));
  const expense = sum(lines.filter((l) => l.direction === "EXPENSE"));
  const net = { ...income };
  for (const k of fields) net[k] -= expense[k];
  for (const ref of references) {
    const { sheet, row, label, values } = ref;
    const selected = ref.summary
      ? lines.filter((l) => [l.department, l.organization, l.report].map(clean).includes(label))
      : lines.filter(
          (l) =>
            l.sheet === sheet &&
            (label === "소계"
              ? l.row >= ref.start && l.row < row
              : total.test(label) || [l.department, l.report].map(clean).includes(label)),
        );
    const explicit =
      ref.summary && /^(수입(합계|총계)?|지출(합계|총계)?|차액|수입지출차액)$/.test(label);
    if (!selected.length && !explicit) {
      errors.push(sheet + "!" + row + " 집계 매핑 누락 " + label);
      continue;
    }
    const calculated = explicit
      ? label.endsWith("차액")
        ? net
        : label.startsWith("수입")
          ? income
          : expense
      : sum(selected);
    const difference: Amounts = { ...calculated };
    for (const k of fields) {
      difference[k] = values[k] === null ? null : calculated[k] - values[k]!;
      if (difference[k] !== 0) errors.push(sheet + "!" + row + " " + label + " " + k + " 대조 오류");
    }
    out.checks.push({ sheet, row, label, original: values, calculated, difference });
  }
  if (standard) {
    for (const sheet of out.sheets)
      if (
        sheet.name !== summary?.name &&
        !references.some((r) => r.sheet === sheet.name && /^(계|합계|총계)$/.test(r.label))
      )
        errors.push(sheet.name + " 합계 누락");
    for (const line of lines) {
      if (
        !references.some(
          (r) =>
            r.summary && [line.report, line.department, line.organization].map(clean).includes(r.label),
        )
      )
        errors.push(line.key + " 총괄표 연결 누락");
    }
    for (const label of ["수입", "지출", "차액"])
      if (
        !references.some(
          (r) =>
            r.summary &&
            (label === "차액"
              ? r.label.endsWith(label)
              : [label, label + "합계", label + "총계"].includes(r.label)),
        )
      )
        errors.push("총괄표 " + label + " 누락");
  }
  for (const key of Object.keys(template.links))
    if (!lines.some((l) => l.key === key)) errors.push(key + " 연결 대상 누락");
  return out;
}
