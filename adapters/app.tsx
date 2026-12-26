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
        <header className="hb-header">
          <div className="hb-utility">
            <p>{runtime.banner}</p>
            {runtime.mode === "firebase" && (
              <button onClick={() => void runtime.portal("logout")}>
                로그아웃
              </button>
            )}
            {runtime.roleSwitcher && (
              <label>
                가상 역할{" "}
                <select
                  className="bg-white text-indigo-900 rounded px-2 py-1 font-semibold"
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
                className="bg-white text-indigo-900 rounded px-2 py-1 font-semibold"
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
          <div className="hb-menu">
            <a href="/" className="hb-brand">
              <svg
                aria-hidden="true"
                width="54"
                height="46"
                viewBox="0 0 54 46"
                fill="none"
              >
                <path
                  fill="#205aa1"
                  d="M8 38C-5 10 29 -7 47 9C26 0 3 16 8 38Z"
                />
                <path
                  fill="#36ac96"
                  d="M12 39C1 18 29 -2 52 19C30 7 9 19 12 39Z"
                />
                <path
                  fill="#e6b442"
                  d="M25 36C10 17 34 8 49 22C34 14 17 21 25 36Z"
                />
                <path fill="#506d39" d="M1 35Q15 44 39 33Q18 50 1 35Z" />
              </svg>
              하나복 ERP
            </a>
            <nav aria-label="주요 업무">
              {[
                ["/", "재정 ERP"],
                ["/summary/", "전자결재"],
                ["/approvals/docs/", "결재함"],
                ["/payments/", "지급 대기함"],
              ].map(([url, title]) => (
                <a
                  key={url}
                  aria-current={path === url ? "page" : undefined}
                  href={url}
                >
                  {title}
                </a>
              ))}
            </nav>
          </div>
        </header>
        {path.startsWith("/approvals/") ||
        (path.startsWith("/accounts/") && path !== "/accounts/login/") ? (
          <Portal />
        ) : (
          <main
            className={
              path === "/payments/" || path === "/summary/"
                ? "max-w-6xl mx-auto px-4 py-6"
                : "hb-home"
            }
          >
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
