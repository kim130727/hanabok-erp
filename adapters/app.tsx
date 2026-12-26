import { createRoot } from "react-dom/client";
import { useState } from "react";
import type { ErpAppRuntime } from "./runtime";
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
const FONT_OPTIONS = [
  {
    id: "gothic",
    label: "김정철 고딕",
    family:
      '"KimjungchulGothic", "Pretendard", "Noto Sans KR", "Malgun Gothic", sans-serif',
  },
  {
    id: "myungjo",
    label: "김정철 명조",
    family:
      '"KimjungchulMyungjo", "Pretendard", "Noto Sans KR", "Malgun Gothic", serif',
  },
  {
    id: "script",
    label: "김정철 스크립트",
    family:
      '"KimjungchulScript", "Pretendard", "Noto Sans KR", "Malgun Gothic", cursive',
  },
  {
    id: "system",
    label: "기본 서체",
    family: '"Pretendard", "Noto Sans KR", "Malgun Gothic", sans-serif',
  },
] as const;

let selectedFont: (typeof FONT_OPTIONS)[number]["id"] = "gothic";

function applyFont(id: (typeof FONT_OPTIONS)[number]["id"]) {
  selectedFont = id;
  const option = FONT_OPTIONS.find((item) => item.id === id) ?? FONT_OPTIONS[0];
  document.documentElement.style.setProperty(
    "--hanabok-font-family",
    option.family,
  );
}

applyFont(selectedFont);

export function mount(runtime: ErpAppRuntime) {
  const root = createRoot(document.getElementById("root")!);
  let revision = 0;
  function render() {
    root.render(<App key={++revision} />);
  }
  function go(path: string) {
    history.pushState({}, "", path);
    render();
    window.scrollTo(0, 0);
  }
  configurePortal(runtime.portal, go);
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
  function Queue() {
    const [, update] = useState(0);
    const [payments] = useState(() => ({
      ...runtime.payments,
      async queue(page: number) {
        try {
          return await runtime.payments.queue(page);
        } finally {
          update((x) => x + 1);
        }
      },
    }));
    return (
      <div className="space-y-4">
        <PaymentQueue
          api={payments}
          canOpen={runtime.canOpen}
          onPaid={() => update((x) => x + 1)}
        />
        {runtime.finance() && (
          <section className={panel}>
            <h2 className="font-bold">지급 이력</h2>
            {runtime.history.length === 0
              ? "지급 기록이 없습니다."
              : runtime.history.map((h) => (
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
            {runtime.mode === "firebase" && (
              <button onClick={() => void runtime.portal("logout")}>
                로그아웃
              </button>
            )}
            {runtime.roleSwitcher && (
              <label>
                가상 역할{" "}
                <select
                  className="bg-white text-indigo-900 rounded-lg p-2 font-semibold"
                  value={runtime.roleSwitcher.actor.id}
                  onChange={(e) => {
                    runtime.roleSwitcher?.switchUser(+e.target.value);
                    render();
                  }}
                >
                  {runtime.roleSwitcher.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              서체{" "}
              <select
                aria-label="서체 선택"
                className="bg-white text-indigo-900 rounded-lg p-2 font-semibold"
                value={selectedFont}
                onChange={(e) => {
                  applyFont(
                    e.target.value as (typeof FONT_OPTIONS)[number]["id"],
                  );
                  render();
                }}
              >
                {FONT_OPTIONS.map((font) => (
                  <option key={font.id} value={font.id}>
                    {font.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>
        <p className="text-center p-2 text-xs bg-indigo-100 text-indigo-900">
          {runtime.banner}
        </p>
        {path.startsWith("/approvals/") ||
        (path.startsWith("/accounts/") && path !== "/accounts/login/") ? (
          <Portal />
        ) : (
          <main className="max-w-6xl mx-auto px-4 py-6">
            {path === "/payments/" ? (
              <Queue />
            ) : path === "/summary/" ? (
              <ApprovalDashboard api={runtime.portal} />
            ) : (
              <ErpWorkspace apiRequest={runtime.api} />
            )}
          </main>
        )}
      </div>
    );
  }
  render();
}
