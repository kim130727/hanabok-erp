import type { PaymentsPort, Payable } from "../contracts/v1/ports";
import { validDay } from "./financeDates";

export type ApprovalFields = { approved_on?: string; department_name?: string };
export type ReviewFilter = { from: string; to: string; department: string };
export const emptyFilter: ReviewFilter = { from: "", to: "", department: "" };

export function matchesApproval(row: ApprovalFields, filter: ReviewFilter) {
  if (filter.department && row.department_name !== filter.department) return false;
  if (!filter.from && !filter.to) return true;
  return !!row.approved_on && (!filter.from || row.approved_on >= filter.from)
    && (!filter.to || row.approved_on <= filter.to);
}
export function checkFilter(filter: ReviewFilter) {
  if ((filter.from && !validDay(filter.from)) || (filter.to && !validDay(filter.to)) ||
      (filter.from && filter.to && filter.from > filter.to)) throw Error("승인일 범위를 확인하세요.");
}
export const methods = ["계좌이체", "현금", "카드"] as const;
export type PaymentInput = { method: string; paid_date: string };
export function checkPaymentInput(value: PaymentInput, approval?: string) {
  if (!value || !methods.some(m => m === value.method)) throw Error("지급 수단을 선택하세요.");
  if (!validDay(value.paid_date) || (approval && value.paid_date < approval))
    throw Error("지급일은 올바른 날짜이며 승인일 이상이어야 합니다.");
}
export type ReviewedQueue = {
  items: (Payable & ApprovalFields)[]; count: number; remaining_total: number; departments?: string[];
};

// Opt-in in-memory extension. No extra fields are sent over the v1 host port.
export interface ReviewPort extends PaymentsPort {
  reviewQueue?(page: number, filter: ReviewFilter): Promise<ReviewedQueue>;
  confirmReviewed?(id: number, amount: number, reference: string, value: PaymentInput):
    Promise<PaymentInput & { expenseId: number; amount: number; reference: string }>;
}

export function checkPaymentReceipt(result: unknown, id: number, amount: number, reference: string) {
  const r = result as {
    ok?: boolean; success?: boolean; error?: unknown; status?: string;
    expense?: {id: number; status?: string};
    payment?: {id?: number; expenseId?: number; expense_id?: number; amount?: number; reference?: string; reference_no?: string};
  };
  const payment = r?.payment;
  if (!Number.isSafeInteger(id) || id < 1 || r?.ok === false || r?.success === false || r?.error ||
      ["UNSUPPORTED","ERROR","FAILED"].includes(String(r?.status).toUpperCase()) ||
      !payment || r.expense?.id !== id ||
      !["PAID","PARTIALLY_PAID"].includes(r.expense.status ?? "") ||
      (payment.expenseId ?? payment.expense_id ?? id) !== id || payment.amount !== amount ||
      (payment.reference ?? payment.reference_no) !== reference) {
    throw Error("지급 결과를 확인할 수 없습니다. 참조번호로 지급 내역을 확인하세요.");
  }
}
