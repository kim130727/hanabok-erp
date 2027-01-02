import { check, money } from "./rules";
import { field } from "./offeringSheet";
import type { RequestApi } from "../src/workspace";
import { remaining, weekOf, type RecordRow, type Closing, type Donor } from "../src/offerings";
import {
  base,
  format,
  watermark,
  type Center,
  type Policy,
  type Batch,
  type Issue,
  type Audit,
  type Item,
  type Decision,
  type Application,
  type Role,
} from "../src/receiptCenter";

type Source = { records: RecordRow[]; donors: Donor[]; history: Closing[]; revision: number };
export type Session = { actor: number; role?: Role; memberId?: number };
type Register = {
  policies: Policy[];
  decisions: Record<string, { status: Decision; stamp: string; reason: string; actor: number }>;
  apps: Record<string, { status: Application; message: string; donor?: string }>;
  issues: Issue[];
  batches: Batch[];
  audit: Audit[];
};
const empty = (): Register => ({
  policies: [],
  decisions: {},
  apps: {},
  issues: [],
  batches: [],
  audit: [],
});
const live = (i: Issue) => i.phase === "발급 완료" || i.phase === "정정 대기";
const processing = (i: Issue) => ["승인", "자료 생성", "결과 대기"].includes(i.phase);
const clone = structuredClone;
function token(s: unknown) {
  check(typeof s === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(s), "식별자 확인");
  return s;
}
function download(data: object) {
  const text = JSON.stringify({ watermark, format, ...data }, null, 2);
  const bytes = new TextEncoder().encode(text);
  check(JSON.parse(new TextDecoder().decode(bytes)).format === format, "모의 파일 생성 오류");
  return { text };
}

// Demo-only, church-bound. The ledger is read through a trusted callback;
// no client-supplied donor, role or allocation amount becomes authoritative.
export function receiptHost(church: string, source: () => Source, session: () => Session) {
  const registers = new Map<string, Register>();
  const owners = new Map<string, string>();
  const issuers = ["MAIN", "SECOND"];
  const used = new Set<string>();
  const replies = new Map<string, { payload: string; response: object }>();
  let seq = 0,
    version = 0;
  function issued(sourceId: string) {
    return [...registers.values()]
      .flatMap((r) => r.issues)
      .find((i) => i.source === sourceId && (live(i) || processing(i)))?.id;
  }
  function pendingCorrection(r: RecordRow) {
    return [...registers.values()]
      .flatMap((g) => g.issues)
      .find(
        (i) =>
          i.source === r.id &&
          live(i) &&
          (i.phase === "정정 대기" ||
            i.donor !== r.donor ||
            i.basis !== r.allocations.find((a) => a.id === i.key)?.amount),
      )?.id;
  }
  function handle(url: string, init?: RequestInit) {
    const [path, query] = url.split("?"),
      q = new URLSearchParams(query);
    const { actor, role, memberId } = session();
    const year = Number(q.get("year")),
      issuer = q.get("issuer") ?? "MAIN";
    check(role && path.startsWith(base) && (!q.has("church") || q.get("church") === church));
    check(
      Number.isInteger(year) && year >= 2000 && year <= 2100 && issuers.includes(issuer),
      "귀속연도·발급단체 확인",
    );
    check(!q.has("member") && !q.has("donor"));
    const scope = year + "/" + issuer,
      action = path.slice(base.length),
      self = role === "self";
    const ledger = source();
    const revision = version + "-" + ledger.revision;
    const mine = self && memberId ? ledger.donors.find((d) => d.memberId === memberId)?.id : undefined;
    const reg = clone(registers.get(scope) ?? empty());
    const { policies, issues, batches, audit, decisions, apps } = reg;
    const policy = policies.at(-1);
    const at = new Date().toISOString();
    const log = (
      action: string,
      key: string,
      reason: string,
      before?: number,
      after?: number,
      proof?: string,
    ) => {
      audit.push({ at, actor, action, key, reason, before, after, proof });
    };
    // A changed member of a file invalidates the whole unsubmitted file.
    for (const batch of batches) {
      const generated = issues.filter((i) => i.batch === batch.id && i.phase === "자료 생성");
      if (
        generated.some((i) => {
          const r = ledger.records.find((r) => r.id === i.source);
          if (!r) return true;
          const closing =
            ledger.history.find((h) => h.week === weekOf(r.date) && !h.reopen)?.revision ?? 0;
          return i.stamp !== [r.id, r.events.length, closing, policy?.version ?? 0].join("/");
        })
      )
        for (const i of generated) i.phase = "재검토";
    }
    const items: Item[] = [];
    for (const r of ledger.records) {
      if (+r.date.slice(0, 4) !== year || (owners.get(r.parent ?? r.id) ?? issuers[0]) !== issuer)
        continue;
      const closing = ledger.history.find((h) => h.week === weekOf(r.date) && !h.reopen)?.revision ?? 0;
      const rest = remaining(r);
      const stamp = [r.id, r.events.length, closing, policy?.version ?? 0].join("/");
      const lines = [
        ...r.allocations.map((a) => ({
          key: a.id,
          type: a.type,
          amount: a.amount,
          original: a.original,
          purpose: a.purpose,
        })),
      ];
      if (rest)
        lines.push({ key: r.id + "-rest", type: "미배분", amount: rest, original: rest, purpose: "" });
      for (const l of lines) {
        const d = decisions[l.key];
        const history = issues.filter((i) => i.key === l.key);
        let valid = 0,
          pending = 0;
        for (const i of history) {
          if (i.stamp !== stamp && (i.phase === "승인" || i.phase === "자료 생성")) i.phase = "재검토";
          if (live(i)) {
            if (i.donor !== r.donor || i.basis !== l.amount) i.phase = "정정 대기";
            valid += i.amount;
          }
          if (processing(i)) pending += i.amount;
        }
        const correction = history.some((i) => i.phase === "정정 대기");
        const excluded = ["참가비", "판매대금", "이자"].includes(l.type);
        const block = r.ambiguous
          ? "거래 식별자 미확인"
          : r.anonymous || !r.donor || r.status !== "확인 완료"
            ? "기부자 미확인"
            : !closing
              ? "마감 확인 필요"
              : rest
                ? "미배분 잔액"
                : r.candidates.length && !r.review
                  ? "중복 후보 확인"
                  : "";
        const reviewed = d?.stamp === stamp;
        const decision: Decision = excluded ? "제외" : block ? "보류" : reviewed ? d.status : "보류";
        const app = apps[l.key]?.donor === r.donor ? apps[l.key] : undefined;
        const reason = excluded
          ? "기타수입"
          : block || (reviewed ? d.reason : d ? "변경 후 재검토" : "근거 확인 필요");
        const last = history.at(-1);
        const relevant = r.events.filter(
          (e) =>
            e.action === "refund" &&
            (e.reversed?.some((x) => x.allocation === l.key) || l.type === "미배분"),
        );
        items.push({
          ...l,
          source: r.id,
          origin: r.parent ?? r.id,
          donor: r.donor,
          date: r.date,
          closing,
          stamp,
          decision,
          reason,
          blocked: !!block || excluded,
          valid,
          pending,
          returned: relevant.reduce(
            (s, e) => s + (e.reversed?.find((x) => x.allocation === l.key)?.amount ?? 0),
            0,
          ),
          returns: relevant.map((e) => e.id!),
          application: app?.status ?? "미신청",
          message: app?.message ?? "",
          available: decision === "대상" && !correction ? Math.max(0, l.amount - valid - pending) : 0,
          status: correction
            ? "정정 대기"
            : (history.find(processing)?.phase ?? last?.phase ?? "검토 대기"),
          previous: last?.id,
          candidates: r.candidates.length,
          unassigned: rest,
        });
      }
    }
    if (action === "list" && (init?.method ?? "GET") === "GET") {
      const visible = items.filter((i) => !self || (!!mine && mine === i.donor));
      const view: Center = {
        church,
        role,
        revision,
        year,
        issuer,
        issuers,
        items: self
          ? visible.map((i) => {
              const personal = issues.filter((r) => r.key === i.key && r.donor === mine);
              const valid = personal.filter(live).reduce((sum, j) => sum + j.amount, 0);
              const pending = personal.filter(processing).reduce((sum, j) => sum + j.amount, 0);
              const own = personal.at(-1);
              return {
                ...i,
                origin: i.source,
                purpose: "",
                returns: [],
                candidates: 0,
                reason: i.blocked ? i.reason : i.decision,
                previous: own?.id,
                status: own?.phase ?? "검토 대기",
                valid,
                pending,
              };
            })
          : visible,
        policies: self ? [] : policies,
        batches: self ? [] : batches,
        audit: self ? [] : audit,
        issues: self
          ? issues
              .filter((i) => mine === i.donor && visible.some((l) => l.key === i.key))
              .map((i) => ({ ...i, change: undefined, originalDonor: i.donor }))
          : issues,
      };
      const stored = registers.get(scope);
      if (!stored) registers.set(scope, empty());
      registers.get(scope)!.audit.push({ actor, at, action: "조회", key: scope, reason: role });
      return view;
    }
    check(init?.method === "POST");
    const b = JSON.parse(String(init.body ?? "{}"));
    check(b && (!("church" in b) || b.church === church) && !("donor" in b) && !("member" in b));
    const access: Record<Role, string[]> = {
      self: ["apply", "withdraw", "copy"],
      review: [
        "config",
        "assign",
        "review",
        "application",
        "migrate",
        "generate",
        "download",
        "wait",
        "results",
        "manual",
        "change",
        "copy",
      ],
      approve: ["approve", "resolve", "copy"],
    };
    check(access[role].includes(action));
    const key = scope + "/" + actor + "/" + token(b.request);
    const prior = replies.get(key);
    const payload = JSON.stringify({ ...b, revision: undefined, request: undefined, action });
    if (prior) {
      check(prior.payload === payload, "요청 식별자 충돌");
      check(!["copy", "download"].includes(action), "다운로드를 다시 요청하세요.");
      return prior.response;
    }
    check(b.revision === revision, "409 변경 사항을 다시 조회하세요.");
    let serial = seq;
    const make = (tag: string) => tag + "-" + ++serial;
    const item = (k: string): Item => {
      const l = items.find((i) => i.key === k);
      check(l && (!self || (mine && mine === l.donor)), "수납 대상 확인");
      return l;
    };
    const issue = (id: string) => {
      const i = issues.find((x) => x.id === id);
      check(i, "발급 이력 확인");
      return i;
    };
    const batch = () => {
      const group = batches.find((x) => x.id === b.batch);
      check(group, "묶음 확인");
      return group;
    };
    const ready = () => {
      check(policy?.verified && policy.form === format, "단체 자격·증빙 또는 모의 양식 확인");
      return policy;
    };
    const reason = () => field(b.reason, "사유");
    const proof = () => field(b.proof, "증빙");
    let response: object = { ok: true };
    let assignment: { source: string; issuer: string } | undefined;
    const numbers = new Set<string>();
    function reserve(raw: string) {
      const n = token(raw);
      check(!used.has(n) && !numbers.has(n), "외부 발급번호 중복");
      numbers.add(n);
      return n;
    }
    if (action === "config") {
      check(typeof b.verified === "boolean", "자격 확인 상태 필요");
      const p = {
        issuer,
        name: field(b.name, "단체명"),
        manager: field(b.manager, "담당자"),
        verified: b.verified,
        evidence: proof(),
        rule: field(b.rule, "적용 규칙"),
        form: field(b.form, "양식"),
        actor,
        at,
        version: policies.length + 1,
      };
      policies.push(p);
      log("단체 설정", scope, p.evidence);
    } else if (action === "assign") {
      const l = item(b.key);
      check(
        issuers.includes(b.to) &&
          b.to !== issuer &&
          !items.some((x) => x.origin === l.origin && (apps[x.key] || decisions[x.key] || x.previous)),
        "검토 전 원거래만 이동 가능",
      );
      assignment = { source: l.origin, issuer: b.to };
      log("단체 배정", l.origin, reason());
    } else if (action === "review") {
      const l = item(b.key);
      check(!l.blocked && ["대상", "제외", "보류"].includes(b.status) && !l.pending, "판정 조건 확인");
      check(!l.valid || b.status === "대상" || l.status === "정정 대기", "기존 발급 정정 필요");
      decisions[l.key] = { status: b.status, stamp: l.stamp, reason: reason(), actor };
      log("판정 " + b.status, l.key, reason());
    } else if (["apply", "withdraw", "application"].includes(action)) {
      const l = item(b.key);
      const status = action === "apply" ? "접수" : action === "withdraw" ? "미신청" : b.status;
      if (action === "apply") check(["미신청", "보완 요청"].includes(l.application), "신청 상태 확인");
      if (action === "withdraw") check(l.application !== "미신청", "신청 내역 없음");
      if (action === "application")
        check(
          ["접수", "보완 요청"].includes(l.application) && ["처리 완료", "보완 요청"].includes(status),
          "접수 상태 확인",
        );
      const message = action === "application" ? reason() : "";
      apps[l.key] = { status, message, donor: l.donor };
      log(action === "withdraw" ? "신청 취소" : status, l.key, message);
    } else if (action === "approve" || action === "migrate") {
      ready();
      const l = item(b.key),
        amount = money(b.amount);
      check(
        l.donor && amount <= l.available && !l.pending && decisions[l.key]?.stamp === l.stamp,
        "발급 가능액 또는 중복 확인",
      );
      const migrated = action === "migrate";
      if (migrated) check(["종이", "전자"].includes(b.channel), "이관 유형 확인");
      else check(decisions[l.key].actor !== actor, "검토자와 승인자 분리");
      const id = make("R");
      issues.push({
        id,
        key: l.key,
        source: l.source,
        origin: l.origin,
        donor: l.donor,
        amount,
        original: amount,
        originalDonor: l.donor,
        basis: l.amount,
        stamp: l.stamp,
        phase: migrated ? "발급 완료" : "승인",
        channel: migrated ? b.channel : "모의",
        external: migrated ? reserve(b.external) : undefined,
      });
      log(migrated ? "기존 이관" : "승인", id, migrated ? proof() : "승인", 0, amount);
      response = { id };
    } else if (action === "generate") {
      const p = ready();
      const selected = issues.filter((i) => i.phase === "승인");
      check(selected.length, "승인한 명세가 없습니다.");
      const id = make("B");
      const total = selected.reduce((s, i) => s + i.amount, 0);
      check(Number.isSafeInteger(total), "총액 초과");
      batches.push({
        id,
        year,
        issuer,
        form: p.form,
        rule: p.rule,
        version: p.version,
        at,
        actor,
        total,
        count: selected.length,
        ids: selected.map((i) => i.id),
      });
      for (const i of selected) {
        i.batch = id;
        i.phase = "자료 생성";
      }
      log("자료 생성", id, "모의 자료", 0, total);
      response = { id };
    } else if (action === "download" || action === "wait") {
      const g = batch();
      ready();
      const lines = g.ids.map(issue);
      check(
        lines.every((i) => i.phase === "자료 생성"),
        "변경되었거나 이미 처리한 묶음",
      );
      if (action === "download") {
        response = download({
          year,
          issuer,
          batch: g.id,
          total: g.total,
          count: g.count,
          rows: lines.map((i) => ({ id: i.id, amount: i.amount, status: "미확인", external: "" })),
        });
        log("다운로드", g.id, "테스트용");
      } else {
        check(
          audit.some((e) => e.action === "다운로드" && e.key === g.id),
          "자료를 먼저 확인하세요.",
        );
        for (const i of lines) i.phase = "결과 대기";
        log("결과 대기", g.id, "모의 처리");
      }
    } else if (action === "results" || action === "manual") {
      const manual = action === "manual";
      let doc;
      if (!manual) {
        check(typeof b.text === "string" && b.text.length <= 5242880, "모의 결과 파일 확인");
        try {
          doc = JSON.parse(b.text);
        } catch {
          throw Error("모의 JSON 형식을 확인하세요.");
        }
        check(doc && typeof doc === "object", "결과 형식 확인");
      }
      const g = manual ? undefined : batches.find((x) => x.id === doc.batch);
      if (!manual)
        check(
          g &&
            doc.format === format &&
            doc.watermark === watermark &&
            doc.year === year &&
            doc.issuer === issuer &&
            doc.total === g.total &&
            doc.count === g.count &&
            Array.isArray(doc.rows) &&
            doc.rows.length === g.count,
          "모의 응답 묶음 불일치",
        );
      const rows = manual ? [b] : doc.rows;
      const seen = new Set<string>();
      let updated = 0;
      for (const row of rows) {
        const i = issue(row.id);
        check(
          !seen.has(i.id) &&
            i.batch &&
            (!g || (i.batch === g.id && g.ids.includes(i.id))) &&
            i.amount === row.amount,
          "명세 불일치",
        );
        seen.add(i.id);
        check(["성공", "오류", "미확인"].includes(row.status), "응답 상태 불명");
        if (row.status === "미확인") {
          check(!row.external && !manual, "미확인 응답");
          continue;
        }
        if (i.phase !== "결과 대기") {
          check(
            !manual &&
              ((row.status === "성공" && i.external === row.external) ||
                (row.status === "오류" && i.phase === "오류")),
            "기존 결과 불일치",
          );
          continue;
        }
        if (row.status === "오류") {
          check(!row.external, "오류 결과의 발급번호 확인");
          i.phase = "오류";
        } else {
          i.external = reserve(row.external);
          const l = item(i.key);
          i.phase = i.stamp === l.stamp ? "발급 완료" : "정정 대기";
        }
        updated++;
        log(
          manual ? "수동 " + row.status : "대조 " + row.status,
          i.id,
          manual ? proof() : i.batch,
          0,
          live(i) ? i.amount : 0,
        );
      }
      check(updated || !manual, "대기 상태 확인");
      if (!manual) log("결과 파일", g!.id, "반영 " + updated);
      response = { updated };
    } else if (action === "copy") {
      const i = issue(b.id);
      const l = item(i.key);
      check(i.phase === "발급 완료" && (!self || i.donor === mine), "사본 조회 불가");
      response = download({ copy: true, year, issuer, id: i.id, amount: i.amount, date: l.date });
      log("사본", i.id, "테스트용");
    } else if (action === "change" || action === "resolve") {
      const i = issue(b.id),
        l = item(i.key);
      check(live(i) && l.closing, "마감 및 유효 발급 확인");
      if (action === "change") {
        check(!i.change && ["정정", "취소"].includes(b.kind), "정정·취소 요청 확인");
        const amount = b.kind === "취소" ? 0 : money(b.amount);
        if (amount)
          check(
            l.donor && l.decision === "대상" && l.valid - i.amount + amount + l.pending <= l.amount,
            "재판정 또는 정정액 확인",
          );
        i.change = { kind: b.kind, amount, actor, stamp: l.stamp, donor: l.donor ?? i.donor };
        i.phase = "정정 대기";
        log(b.kind + " 요청", i.id, reason(), i.amount, amount, proof());
      } else {
        const c = i.change;
        check(c && c.actor !== actor && typeof b.confirmed === "boolean", "정정 요청 확인");
        if (b.confirmed) {
          check(
            c.stamp === l.stamp &&
              (!c.amount ||
                (l.decision === "대상" && c.amount + l.valid - i.amount + l.pending <= l.amount)),
            "원장 변경, 요청 반려 후 재검토",
          );
          log(c.kind + " 확인", i.id, reason(), i.amount, c.amount, proof());
          i.phase = c.amount ? "발급 완료" : "취소";
          i.amount = c.amount;
          i.basis = l.amount;
          i.stamp = l.stamp;
          i.donor = c.donor;
        } else {
          log("정정 반려", i.id, reason(), i.amount, i.amount, proof());
          i.phase = i.basis === l.amount && i.donor === l.donor ? "발급 완료" : "정정 대기";
        }
        delete i.change;
      }
    } else throw Error("지원하지 않는 작업");
    if (assignment) owners.set(assignment.source, assignment.issuer);
    for (const n of numbers) used.add(n);
    registers.set(scope, reg);
    seq = serial;
    version++;
    replies.set(key, { payload, response });
    return response;
  }
  const api: RequestApi = async <T>(url: string, init?: RequestInit) => clone(handle(url, init)) as T;
  function amounts(source:string){
    let valid=0,pending=0;
    for(const reg of registers.values())for(const i of reg.issues)if(i.source===source){
      if(live(i))valid+=i.amount;
      if(processing(i))pending+=i.amount;
    }
    return {valid,pending};
  }
  return { api, issued, pendingCorrection, amounts };
}
