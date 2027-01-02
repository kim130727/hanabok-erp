import { check } from "./rules";
import type { RecordRow, Closing } from "../src/offerings";
export type Control = {
  locks: Set<string>;
  pending?: Set<number>;
  giving?: () => {
    rows: RecordRow[];
    weeks: Closing[];
    receipts: (source: string) => { valid: number; pending: number };
  };
};
type State = { control?: Control };
export function openPeriod(s: State, date: string) {
  const locks = s.control?.locks;
  const day = date.slice(0, 7);
  const later =
    day.length === 7 &&
    [...(locks ?? [])].some((p) => p.length === 7 && p.slice(0, 4) === day.slice(0, 4) && p > day);
  check(
    !later && !locks?.has(date.slice(0, 4)) && !locks?.has(day),
    "마감된 회기입니다. 승인 재개방이 필요합니다.",
  );
}
export function openYear(s: State, year: number) {
  openPeriod(s, String(year));
}
