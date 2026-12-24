export function check(ok: unknown, msg = "처리 권한이 없습니다."): asserts ok {
  if (!ok) throw Error(msg);
}
export function money(n: number) {
  check(Number.isSafeInteger(n) && n > 0, "양의 정수 금액을 입력하세요.");
  return n;
}
