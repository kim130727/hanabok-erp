import { checkPaymentReceipt } from "../../src/paymentReview";
import type { Payable, PaymentsPort } from "../../contracts/v1/ports";
import type { Operation } from "../../src/eapproval/api";
import type { RequestApi } from "../../src/workspace";
import type { ErpAppRuntime, PaymentHistoryItem } from "../runtime";

export interface FirebaseAdapterConfig {
  /**
   * Firebase Functions(HTTPS) 베이스 URL (끝 슬래시 제외).
   * 예: https://asia-northeast3-your-project.cloudfunctions.net/hanabokApi
   */
  apiBaseUrl: string;
  /**
   * Firebase Auth ID 토큰 제공자.
   * 실제 권한 판정은 서버(Firebase Functions → 추후 Django 호스트)가 수행한다.
   */
  getIdToken: () => Promise<string | null>;
  /**
   * 테스트·커스텀 환경용 fetch 주입(기본값: globalThis.fetch).
   */
  signOut?: () => Promise<void>;
  changePassword?: (old: string, password: string) => Promise<void>;
  fetchImpl?: typeof fetch;
}

function joinUrl(base: string, path: string): string {
  const cleanBase = base.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

/**
 * Firebase Functions HTTPS 백엔드를 `HANABOK_API_CONTRACTS.md` 규격으로 연결하는 어댑터.
 *
 * - `src/` 컴포넌트를 수정하지 않고 그대로 주입한다.
 * - Firestore 문서 ID(문자열)나 Firebase 전용 스키마가 UI로 새지 않도록
 *   서버(Functions)가 contracts/v1과 동일한 JSON 형태(정수 PK, 원 단위 정수 금액 등)를 반환한다.
 */
export function createFirebaseRuntime(
  config: FirebaseAdapterConfig,
): ErpAppRuntime {
  const fetcher = config.fetchImpl ?? globalThis.fetch;
  let history: PaymentHistoryItem[] = [];
  let finance = false;

  const api: RequestApi = async <T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> => {
    const method = (init.method || "GET").toUpperCase();
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };

    if (method !== "GET" && method !== "HEAD") {
      if (!(init.body instanceof FormData)) {
        headers["Content-Type"] = headers["Content-Type"] || "application/json";
      }
    }

    if (init.body instanceof FormData) {
      const file = init.body.get("file");
      if (!(file instanceof File) || file.size > 10485760)
        throw Error("10MB 이하의 예산 파일을 선택하세요.");
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      init = {
        ...init,
        body: JSON.stringify({
          name: file.name,
          year: init.body.get("year"),
          payload: data,
        }),
      };
      headers["Content-Type"] = "application/json";
    }
    {
      const token = await config.getIdToken();
      if (!token) throw Error("로그인이 필요합니다.");
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetcher(joinUrl(config.apiBaseUrl, path), {
      signal: AbortSignal.timeout(90000),
      ...init,
      headers,
    }).catch(() => {
      throw new Error(
        "Firebase 백엔드 연결에 실패했습니다. 다시 시도해 주세요.",
      );
    });

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error("서버 응답 형식을 확인할 수 없습니다.");
    }

    if (res.status >= 500) {
      throw new Error(
        "서버가 요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.",
      );
    }

    if (!res.ok) {
      let message = `요청 실패 (${res.status})`;
      try {
        const err = (await res.json()) as { detail?: string; error?: string };
        const detail = err.detail || err.error;
        if (detail) message = detail;
      } catch {
        // ignore parse failure
      }
      throw new Error(message);
    }

    return (await res.json()) as T;
  };

  const payments: PaymentsPort = {
    async queue(page) {
      finance = false;
      history = [];
      const result = await api<
        Awaited<ReturnType<PaymentsPort["queue"]>> & {
          history: PaymentHistoryItem[];
        }
      >(`/api/v1/erp/payment-queue/?page=${page}`);
      finance = true;
      history = result.history ?? [];
      return result;
    },
    async confirm(expenseId, amount, referenceNo) {
      const result = await api(`/api/v1/erp/expenses/${expenseId}/payments/`, {
        method: "POST",
        body: JSON.stringify({ amount, reference_no: referenceNo }),
      });
      checkPaymentReceipt(result, expenseId, amount, referenceNo);
    },
  };

  const portal: Operation = async <T>(op: string, data: object = {}) => {
    if (op === "logout" && config.signOut) return (await config.signOut()) as T;
    if (op === "password") {
      if (!config.changePassword)
        throw Error("비밀번호 변경을 지원하지 않습니다.");
      const { old, password } = data as { old: string; password: string };
      return (await config.changePassword(old, password)) as T;
    }
    return api<T>(`/api/eapproval/${op}`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  };
  return {
    mode: "firebase",
    banner: "Firebase · 지급 내역 기록 전용 · 실제 송금 없음",
    api,
    portal,
    payments,
    // 실제 열람·재정 권한은 백엔드(Functions → 추후 Django)가 매 요청에서 강제한다.
    canOpen: (p: Payable) =>
      (p as Payable & { can_view_document?: boolean }).can_view_document ===
      true,
    finance: () => finance,
    get history() {
      return history.slice();
    },
  };
}
