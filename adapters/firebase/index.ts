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
  getIdToken?: () => Promise<string | null>;
  /**
   * 테스트·커스텀 환경용 fetch 주입(기본값: globalThis.fetch).
   */
  fetchImpl?: typeof fetch;
}

function joinUrl(base: string, path: string): string {
  const cleanBase = base.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export function readFirebaseConfigFromEnv(): FirebaseAdapterConfig | null {
  const env = (import.meta as ImportMeta & { env?: Record<string, string> })
    .env;
  const apiBaseUrl = env?.VITE_FIREBASE_API_BASE_URL?.trim();
  if (!apiBaseUrl) return null;
  return { apiBaseUrl };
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
  const history: PaymentHistoryItem[] = [];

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
        headers["Content-Type"] =
          headers["Content-Type"] || "application/json";
      }
    }

    if (config.getIdToken) {
      const token = await config.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetcher(joinUrl(config.apiBaseUrl, path), {
      signal: AbortSignal.timeout(90000),
      ...init,
      headers,
    }).catch(() => {
      throw new Error("Firebase 백엔드 연결에 실패했습니다. 다시 시도해 주세요.");
    });

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error("서버 응답 형식을 확인할 수 없습니다.");
    }

    if (res.status >= 500) {
      throw new Error("서버가 요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.");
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
    queue: (page) => api(`/api/v1/erp/payment-queue/?page=${page}`),
    async confirm(expenseId, amount, referenceNo) {
      await api(`/api/v1/erp/expenses/${expenseId}/payments/`, {
        method: "POST",
        body: JSON.stringify({ amount, reference_no: referenceNo }),
      });
    },
  };

  const portal: Operation = (op, data = {}) =>
    api(`/api/eapproval/${op}`, {
      method: "POST",
      body: JSON.stringify(data),
    });

  return {
    mode: "firebase",
    banner:
      "Firebase 임시 백엔드 연동 모드 · 운영 통합 시 saenuree3 호스트로 교체",
    api,
    portal,
    payments,
    // 실제 열람·재정 권한은 백엔드(Functions → 추후 Django)가 매 요청에서 강제한다.
    canOpen: (_payable: Payable) => true,
    finance: () => false,
    get history() {
      return history.slice();
    },
  };
}
