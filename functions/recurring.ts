import { cycles, validDay, type Cycle } from "../src/financeDates";
import { check } from "./rules";

type Schedule = {
  id: number;
  start_date?: string;
  end_date?: string | null;
  cycle?: Cycle;
  active?: boolean;
  is_active?: boolean;
  status?: string;
  cancelled_at?: string;
  occurrences: Array<{ occurrence_date: string; status_label: string }>;
};

export function validateTerm(s: Omit<Schedule, "occurrences" | "id">) {
  const cycle = s.cycle ?? "MONTHLY";
  check(Object.hasOwn(cycles, cycle), "반복 주기를 확인하세요.");
  // Older monthly contracts may have no anchor. Do not infer one from today's date.
  if (s.start_date === undefined && !s.end_date && !s.cycle) return cycle;
  check(validDay(s.start_date), "올바른 시작일이 필요합니다.");
  check(s.end_date == null || (validDay(s.end_date) && s.start_date <= s.end_date),
    "종료일은 시작일 이상이어야 합니다.");
  return cycle;
}

function monthIndex(day: string) {
  return Number(day.slice(0,4)) * 12 + Number(day.slice(5,7)) - 1;
}

export function generate(s: Schedule, day: string) {
  check(s && s.active !== false && s.is_active !== false && !s.cancelled_at &&
    (s.status == null || s.status === "ACTIVE"), "활성 계약만 생성할 수 있습니다.");
  const cycle = validateTerm(s);
  const start = s.start_date;
  check(validDay(day) && (!start || day >= start) && (!s.end_date || day <= s.end_date),
    "예정일 또는 계약 기간을 확인하세요.");
  if (start) {
    if (cycle === "WEEKLY") {
      check((Date.parse(day) - Date.parse(start)) % (7 * 86400000) === 0, "매주 지정한 요일만 가능합니다.");
    } else {
      const interval = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 }[cycle];
      const last = new Date(Date.UTC(Number(day.slice(0,4)), Number(day.slice(5,7)), 0)).getUTCDate();
      check((monthIndex(day) - monthIndex(start)) % interval === 0 &&
        Number(day.slice(8)) === Math.min(Number(start.slice(8)), last),
        "시작일과 반복 주기에 맞지 않는 예정일입니다.");
    }
  }
  const period = (date: string) => cycle === "WEEKLY"
    ? Math.floor((Date.parse(date) - Date.parse(start!)) / (7 * 86400000))
    : Math.floor((monthIndex(date) - monthIndex(start ?? "2000-01-01")) /
        { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 }[cycle]);
  // Synchronous check + append in the demo. The Functions host writes the same
  // schedule document within its existing read/write transaction.
  check(!s.occurrences.some(o => period(o.occurrence_date) === period(day)), "이미 생성한 회차입니다.");
  const occurrence = { occurrence_date: day, status_label: "예정" };
  s.occurrences.push(occurrence);
  return { occurrence: { ...occurrence } };
}
