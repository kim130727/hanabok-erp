import { createDemo } from "../demo/flow";
import type { ErpAppRuntime } from "./runtime";
export function createDemoRuntime(): ErpAppRuntime {
  const demo = createDemo();
  const previewPayments: ErpAppRuntime["payments"] = {
    queue: demo.payments.queue,
    reviewQueue: demo.payments.reviewQueue,
    async confirmReviewed(id, amount, ref, input) {
      const actor = demo.actor.id;
      await new Promise(resolve => setTimeout(resolve, 400));
      if (actor !== demo.actor.id) throw Error("가상 역할이 변경되어 지급을 중단했습니다.");
      return demo.payments.confirmReviewed(id, amount, ref, input);
    },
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
