import { createDemo } from "../demo/flow";
import {
  createFirebaseRuntime,
  readFirebaseConfigFromEnv,
} from "./firebase";
import type { BackendMode, ErpAppRuntime } from "./runtime";

function createDemoRuntime(): ErpAppRuntime {
  const demo = createDemo();
  const previewPayments: ErpAppRuntime["payments"] = {
    queue: demo.payments.queue,
    async confirm(id, amount, ref) {
      const actor = demo.actor.id;
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (actor !== demo.actor.id) {
        throw Error("가상 역할이 변경되어 지급을 중단했습니다.");
      }
      await demo.payments.confirm(id, amount, ref);
    },
  };

  return {
    mode: "demo",
    banner: "가상 데이터 전용 · 실제 송금 없음 · 새로고침 시 초기화",
    api: demo.api,
    portal: demo.portal,
    payments: previewPayments,
    canOpen: demo.canOpen,
    finance: demo.finance,
    get history() {
      return demo.history;
    },
    roleSwitcher: {
      users: demo.users,
      get actor() {
        return demo.actor;
      },
      switchUser(id: number) {
        demo.switchUser(id);
      },
    },
  };
}

export function resolveBackendMode(): BackendMode {
  const env = (import.meta as ImportMeta & { env?: Record<string, string> })
    .env;
  return env?.VITE_BACKEND_MODE === "firebase" ? "firebase" : "demo";
}

/**
 * 기본값은 오프라인 가상 데모(`demo`)이며,
 * `VITE_BACKEND_MODE=firebase`와 `VITE_FIREBASE_API_BASE_URL`이 설정된 경우에만
 * Firebase 어댑터 런타임을 사용한다.
 */
export function createRuntime(): ErpAppRuntime {
  if (resolveBackendMode() === "firebase") {
    const config = readFirebaseConfigFromEnv();
    if (config) {
      return createFirebaseRuntime(config);
    }
  }
  return createDemoRuntime();
}
