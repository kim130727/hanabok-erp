import type { ReviewPort } from "../src/paymentReview";
import type { Payable } from "../contracts/v1/ports";
import type { Member, Operation } from "../src/eapproval/api";
import type { RequestApi } from "../src/workspace";

export type BackendMode = "demo" | "firebase" | "django";

export interface PaymentHistoryItem {
  title: string;
  amount: number;
  reference: string;
  stamp: string;
  method?: string;
  paid_date?: string;
}

export interface RoleSwitcher {
  users: Member[];
  readonly actor: Member;
  switchUser(id: number): void;
}

/**
 * 실행 앱(demo 또는 Cloudflare + Firebase 미리보기)이 UI 컴포넌트에 주입하는 공통 런타임 계약.
 * `src/` 패키지는 이 인터페이스를 알지 않으며, 호스트(`saenuree3`) 통합 시 `src/host.ts`가 직접 주입된다.
 */
export interface ErpAppRuntime {
  readonly mode: BackendMode;
  readonly banner: string;
  readonly api: RequestApi;
  readonly portal: Operation;
  readonly payments: ReviewPort;
  readonly canOpen: (payable: Payable) => boolean;
  readonly finance: () => boolean;
  readonly history: PaymentHistoryItem[];
  readonly roleSwitcher?: RoleSwitcher;
}
