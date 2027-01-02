import type { LedgerState } from "./ledger";
import { check } from "./rules";
import {
  standardTemplate,
  sum,
  type Template,
  type Rights,
  type Plan,
  type PlanLine,
  type Preview,
} from "../src/budgetPlan";
import type { RequestApi } from "../src/workspace";

type Access = (year: number) => Rights & { actor: number };
const clone = structuredClone;
function validateTemplate(t: Template) {
  check(
    t &&
      [t.name, t.ledger, t.fund, t.accounts?.INCOME, t.accounts?.EXPENSE].every(
        (s) => typeof s === "string" && s.trim(),
      ) &&
      t.sheets &&
      typeof t.sheets === "object" &&
      t.links &&
      typeof t.links === "object" &&
      !Array.isArray(t.links) &&
      !Array.isArray(t.sheets),
    "설정 항목이 부족합니다.",
  );
}
function validateLines(lines: PlanLine[]) {
  check(lines.length, "상세 항목이 없습니다.");
  const ids = new Set<string>();
  for (const l of lines) {
    check(
      [l.organization, l.department, l.item, l.account, l.report].every(
        (s) => typeof s === "string" && s.trim(),
      ),
      "항목 매핑 누락",
    );
    const id = JSON.stringify(
      [l.direction, l.organization, l.department, l.item].map((s) => s.replace(/\s/g, "")),
    );
    check(!ids.has(id), "중복 비목");
    ids.add(id);
    check(l.budget !== null && Number.isSafeInteger(l.budget) && l.budget >= 0, "편성액 확인");
  }
  sum(lines);
}

// One host instance owns one trusted church and one ledger. Neither identity nor
// rights come from the request. All writes after XLSX parsing are synchronous.
export function planningHost(church: string, state: LedgerState, access: Access): RequestApi {
  const plans = new Map<string, Plan>();
  const claims = (state.planningImports ??= new Set<string>());
  const previews = new Map<
    string,
    { preview: Preview; actor: number; revision: number; fileKey: string }
  >();
  let template = clone(standardTemplate),
    templateRevision = 1;
  const prefix = "/api/v1/erp/planning/";
  const conflict = "409 변경된 버전입니다. 다시 조회하세요.";

  async function handle(url: string, init?: RequestInit) {
    const [path, query] = url.split("?");
    const params = new URLSearchParams(query);
    const year = Number(params.get("year"));
    check(
      path.startsWith(prefix) && Number.isInteger(year) && year >= 2000 && year <= 9999,
      "회계연도 오류",
    );
    const action = path.slice(prefix.length);
    const { actor, ...rights } = access(year);
    check(
      rights.view && (!params.has("church") || params.get("church") === church),
      "조회 권한이 없습니다.",
    );
    const method = init?.method ?? "GET";
    if (action === "list" && method === "GET") {
      const pending = rights.edit
        ? [...previews.values()].find((p) => p.actor === actor && p.preview.year === year)?.preview
        : undefined;
      return {
        church,
        pending,
        rights,
        template,
        templateRevision,
        plans: [...plans.values()].filter((p) => p.year === year),
      };
    }
    check(
      method === "POST" && (action === "confirm" ? rights.approve : rights.edit),
      "처리 권한이 없습니다.",
    );
    if (action === "preview") {
      check(init?.body instanceof FormData);
      const file = init.body.get("file");
      check(file instanceof File && file.size <= 10485760, "10MB 이하의 파일이 필요합니다.");
      const revision = templateRevision,
        settings = clone(template);
      const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
      const digest = Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
      const fileKey = year + "-" + Array.from(bytes).join(".");
      const { inspectWorkbook } = await import("./budgetWorkbook");
      const preview = await inspectWorkbook(file, year, settings, digest);
      const current = access(year);
      check(
        current.actor === actor && current.view && current.edit && templateRevision === revision,
        conflict,
      );
      const key = actor + ":" + year + ":" + digest;
      if (!preview.errors.length) {
        check(
          !claims.has(fileKey) && !state.batches.some((b) => b.key === fileKey),
          "동일 파일이 이미 접수되었습니다.",
        );
        check(
          ![...previews.values()].some((p) => p.preview.year === year),
          "이전 미리보기를 먼저 저장하거나 취소하세요.",
        );
        check(
          ![...plans.values()].some((p) => p.year === year),
          "이미 편성한 회기입니다. 기존 버전을 확인하세요.",
        );
        claims.add(fileKey);
        previews.set(key, { preview, actor, revision, fileKey });
      }
      return preview;
    }
    const b = JSON.parse(String(init?.body ?? "{}"));
    check(
      b && (!b.church || b.church === church) && (!b.year || b.year === year),
      "교회 또는 회기가 다릅니다.",
    );
    if (action === "cancel") {
      const key = actor + ":" + year + ":" + b.digest;
      const staged = previews.get(key);
      check(staged, "미리보기를 확인하세요.");
      claims.delete(staged.fileKey);
      previews.delete(key);
      return { cancelled: true };
    }
    if (action === "template") {
      check(b.revision === templateRevision, conflict);
      validateTemplate(b.template);
      template = clone(b.template);
      templateRevision++;
      for (const p of previews.values()) claims.delete(p.fileKey);
      previews.clear();
      return { template, templateRevision };
    }
    const active = [...plans.values()]
      .reverse()
      .find((p) => p.year === year && p.status === "CONFIRMED");
    const draft = [...plans.values()].find((p) => p.year === year && p.status === "DRAFT");
    const current = plans.get(b.id);
    const stamp = (reason: string, changes: Plan["events"][number]["changes"] = []) => ({
      at: new Date().toISOString(),
      actor,
      reason,
      changes,
    });
    if (action === "save" || action === "copy" || action === "supplement") {
      if (action !== "supplement")
        check(
          !state.versions.some((v) => v.fiscal_year === year && v.status === "ACTIVE"),
          "기존 확정본을 확인하세요.",
        );
      check(!draft, "해당 회기에 이미 초안이 있습니다.");
      let lines: PlanLine[], source: Plan["source"];
      let settings = template;
      let parent: string | undefined;
      const key = actor + ":" + year + ":" + b.digest;
      if (action === "save") {
        const staged = previews.get(key);
        check(
          staged &&
            staged.actor === actor &&
            staged.revision === templateRevision &&
            !staged.preview.errors.length &&
            !active,
          "유효한 새 회기 미리보기가 필요합니다.",
        );
        const { digest, filename } = staged.preview;
        source = { digest, filename, year };
        lines = clone(staged.preview.lines);
      } else {
        check(
          ![...previews.values()].some((p) => p.preview.year === year),
          "이관 검토를 먼저 완료하세요.",
        );
        const prior = action === "copy" ? year - 1 : year;
        check(
          access(prior).view &&
            current &&
            current.year === prior &&
            current.status === "CONFIRMED" &&
            current.revision === b.revision &&
            (action === "copy" ? !active : active === current),
          conflict,
        );
        check(
          current ===
            [...plans.values()].reverse().find((p) => p.year === prior && p.status === "CONFIRMED"),
          conflict,
        );
        parent = current.id;
        source = clone(current.source);
        settings = action === "copy" ? template : current.template;
        const version = state.versions.find((v) => v.id === current.versionId);
        check(version, "연결된 확정본이 없습니다.");
        lines = clone(current.lines);
        if (action === "copy")
          for (const l of lines) {
            const executed = version.lines.find((v) => v.item_code === l.key)?.executed_amount ?? null;
            // An execution figure is not a closing figure or a forecast.
            l.closed = null;
            l.previous = l.budget;
            l.actual = executed;
            l.forecast = null;
            const link = settings.links[l.key];
            for (const k of ["organization", "department", "account", "item", "report"] as const)
              if (link?.[k] != null) l[k] = link[k]!;
          }
      }
      validateLines(lines);
      const plan: Plan = {
        id: church + ":" + year + ":" + (plans.size + 1),
        church,
        year,
        revision: 1,
        status: "DRAFT",
        parent,
        kind: action === "supplement" ? "SUPPLEMENT" : "BASE",
        template: clone(settings),
        source,
        lines,
        events: [stamp(action)],
      };
      plans.set(plan.id, plan);
      if (action === "save") previews.delete(key);
      return plan;
    }
    check(
      current &&
        current.year === year &&
        current.church === church &&
        current.status === "DRAFT" &&
        current.revision === b.revision,
      conflict,
    );
    const next = clone(current);
    next.revision++;
    if (action === "edit") {
      check(
        typeof b.reason === "string" && b.reason.trim() && Array.isArray(b.changes) && b.changes.length,
        "변경 항목과 조정 사유가 필요합니다.",
      );
      const changes: Plan["events"][number]["changes"] = [];
      for (const patch of b.changes) {
        const line = next.lines.find((l) => l.key === patch.key);
        check(line && !changes.some((c) => c.key === patch.key), "항목이 없거나 중복입니다.");
        const before = clone(line);
        for (const k of ["organization", "department", "item", "account", "report"] as const)
          if (k in patch) line[k] = patch[k];
        if ("budget" in patch) line.budget = patch.budget;
        for (const k of ["closed", "actual", "forecast"] as const)
          if (k in patch) {
            check(
              patch[k] === null || (Number.isSafeInteger(patch[k]) && patch[k] >= 0),
              "비교 금액 오류",
            );
            line[k] = patch[k];
          }
        changes.push({ key: line.key, before, after: clone(line) });
      }
      validateLines(next.lines);
      next.events.push(stamp(b.reason, changes));
    } else if (action === "confirm") {
      validateLines(next.lines);
      const old = state.versions.find((v) => v.fiscal_year === year && v.status === "ACTIVE");
      check(
        next.kind === "BASE" ? !old : old && old.id === active?.versionId && next.parent === active?.id,
        "기존 확정본을 확인하세요. 변경은 추경으로 진행하세요.",
      );
      check(!old?.lines.some((l) => l.reserved_amount !== 0), "미지급 예약 정리 후 추경을 확정하세요.");
      let serial = Math.max(0, ...state.versions.flatMap((v) => v.lines.map((l) => l.id)));
      const lines = next.lines.map((l) => {
        const executed = old?.lines.find((x) => x.item_code === l.key)?.executed_amount ?? 0;
        check(l.budget !== null && l.budget >= executed, "집행액보다 낮은 편성액입니다.");
        return {
          id: ++serial,
          item_code: l.key,
          item_name: l.item,
          category_name: l.organization,
          department_name: l.department,
          direction: l.direction,
          amount: l.budget,
          approved_amount: l.budget,
          basis_note: l.account,
          report_key: l.report,
          reserved_amount: 0,
          executed_amount: executed,
          get available_amount() {
            return this.approved_amount - this.reserved_amount - this.executed_amount;
          },
        };
      });
      next.versionId = Math.max(0, ...state.versions.map((v) => v.id)) + 1;
      next.status = "CONFIRMED";
      next.events.push(stamp("confirm"));
      const version = {
        id: next.versionId,
        version_no: state.versions.filter((v) => v.fiscal_year === year).length + 1,
        title: next.kind === "BASE" ? "본예산" : "추경",
        fiscal_year: year,
        status: "ACTIVE",
        status_label: "집행 중",
        planId: next.id,
        lines,
      };
      if (old) Object.assign(old, { status: "CLOSED", status_label: "종료" });
      state.versions.unshift(version);
    } else throw Error("지원하지 않는 예산 요청");
    plans.delete(next.id);
    plans.set(next.id, next);
    return next;
  }
  return async <T>(url: string, init?: RequestInit) => clone(await handle(url, init)) as T;
}
