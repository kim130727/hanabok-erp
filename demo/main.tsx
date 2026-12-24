import { createRoot } from "react-dom/client";
import { useState } from "react";
import { createDemo } from "./flow";
import {
  ErpWorkspace,
  Portal,
  configurePortal,
  PaymentQueue,
  ApprovalDashboard,
} from "../src";
import { formatDate } from "../src/eapproval/api";
import { panel } from "../src/eapproval/common";
import { Landmark } from "lucide-react";
const demo = createDemo(),
  root = createRoot(document.getElementById("root")!);
let revision = 0;
function render() {
  root.render(<App key={++revision} />);
}
function go(path: string) {
  history.pushState({}, "", path);
  render();
  window.scrollTo(0, 0);
}
configurePortal(demo.portal, go);
window.addEventListener("popstate", render);
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest("a");
  if (
    !a ||
    a.download ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey ||
    e.altKey ||
    e.defaultPrevented ||
    a.origin !== location.origin ||
    a.protocol === "blob:"
  )
    return;
  e.preventDefault();
  go(a.pathname);
});
const previewPayments: typeof demo.payments = {
  queue: demo.payments.queue,
  async confirm(id, amount, ref) {
    const actor = demo.actor.id;
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (actor !== demo.actor.id)
      throw Error("가상 역할이 변경되어 지급을 중단했습니다.");
    await demo.payments.confirm(id, amount, ref);
  },
};
function Queue() {
  const [, update] = useState(0);
  return (
    <div className="space-y-4">
      <PaymentQueue
        api={previewPayments}
        canOpen={demo.canOpen}
        onPaid={() => update((x) => x + 1)}
      />
      {demo.finance() && (
        <section className={panel}>
          <h2 className="font-bold">지급 이력</h2>
          {demo.history.length === 0
            ? "지급 기록이 없습니다."
            : demo.history.map((h) => (
                <div
                  key={h.reference}
                  className="border-t border-slate-200 pt-3"
                >
                  {h.title} · {h.amount.toLocaleString()}원 ·{" "}
                  {formatDate(h.stamp)}
                  <div className="text-xs text-slate-500 break-all">
                    {h.reference}
                  </div>
                </div>
              ))}
        </section>
      )}
    </div>
  );
}
function App() {
  const path = location.pathname;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 text-sm">
      <header className="bg-indigo-900 text-white">
        <div className="max-w-6xl px-4 py-4 mx-auto flex flex-wrap gap-4 items-center">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-lg font-bold mr-auto"
          >
            <Landmark />
            하나복 ERP
          </a>
          <nav className="flex flex-wrap gap-1">
            {[
              ["/", "재정 ERP"],
              ["/summary/", "전자결재"],
              ["/approvals/docs/", "결재함"],
              ["/payments/", "지급 대기함"],
            ].map(([url, title]) => (
              <a
                key={url}
                className={
                  "rounded-lg px-3 py-2 hover:bg-indigo-700 " +
                  (path === url ? "bg-indigo-700 font-bold" : "")
                }
                href={url}
              >
                {title}
              </a>
            ))}
          </nav>
          <label>
            가상 역할{" "}
            <select
              className="bg-white text-indigo-900 rounded-lg p-2 font-semibold"
              value={demo.actor.id}
              onChange={(e) => {
                demo.switchUser(+e.target.value);
                render();
              }}
            >
              {demo.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <p className="text-center p-2 text-xs bg-indigo-100 text-indigo-900">
        가상 데이터 전용 · 실제 송금 없음 · 새로고침 시 초기화
      </p>
      {path.startsWith("/approvals/") ||
      (path.startsWith("/accounts/") && path !== "/accounts/login/") ? (
        <Portal />
      ) : (
        <main className="max-w-6xl mx-auto px-4 py-6">
          {path === "/payments/" ? (
            <Queue />
          ) : path === "/summary/" ? (
            <ApprovalDashboard api={demo.portal} />
          ) : (
            <ErpWorkspace apiRequest={demo.api} />
          )}
        </main>
      )}
    </div>
  );
}
render();
