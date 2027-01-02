import {openPeriod} from "./period";
import type { RequestApi } from "../src/workspace";
import type { LedgerState } from "./ledger";
import { validDay } from "../src/financeDates";
import { check, money } from "./rules";
import { field, validate, parseOfferings } from "./offeringSheet";
import {
  categories,
  kinds,
  net,
  remaining,
  weekOf,
  prefix,
  type RecordRow,
  type Summary,
  type Closing,
  type Donor,
  type Event,
  type MemberRef,
  type View,
  type Rights,
  type Distribution,
  type Entry,
  type Preview,
} from "../src/offerings";

function count(n: number) {
  check(Number.isSafeInteger(n) && n >= 0, "금액 범위 오류");
  return n;
}
function summarize(rows: RecordRow[]): Summary {
  const s: Summary = {
    gross: 0,
    returned: 0,
    net: 0,
    unassigned: 0,
    allocated: 0,
    cash: 0,
    bank: 0,
    other: 0,
    byService: Object.create(null),
    byType: Object.create(null),
    byBudget: Object.create(null),
    byFund: Object.create(null),
  };
  const add = (group: Record<string, number>, key: string, n: number) => {
    group[key] = count((group[key] ?? 0) + n);
  };
  for (const r of rows) {
    s.gross = count(s.gross + r.amount - r.transferred);
    s.returned += r.returned;
    s.net += net(r);
    s.unassigned += count(remaining(r));
    if (r.method === "현금") s.cash += net(r);
    else s.bank += net(r);
    add(s.byService, r.service, net(r));
    for (const a of r.allocations) {
      s.allocated += a.amount;
      add(s.byType, a.type, a.amount);
      if (["참가비", "판매대금", "이자"].includes(a.type)) s.other += a.amount;
      if (a.fund) add(s.byFund, String(a.fund), a.amount);
      const b = a.budget;
      if (b) add(s.byBudget, JSON.stringify([r.church, b.year, b.version, b.line, b.report]), a.amount);
    }
  }
  check(
    s.net === s.gross - s.returned && s.net === s.allocated + s.unassigned && s.net === s.cash + s.bank,
    "수납 대조 불일치",
  );
  return s;
}
const mask = (s: string) => (s === "무명" ? s : (s.length > 1 ? s[0] : "") + "**");
function visible(r: RecordRow): RecordRow {
  return { ...r, payer: mask(r.payer), external: mask(r.external) };
}
const clone = structuredClone;
type Access = () => { actor: number; rights: Rights };
type Members = (church: string) => MemberRef[];
type Issued = (church: string, id: string) => string | undefined;

// One trusted, in-memory host per church. Only file decoding crosses an await.
// Stage the full mutation and every fund delta before committing synchronously.
export function offeringHost(
  church: string,
  state: LedgerState,
  access: Access,
  members: Members,
  issued: Issued = () => undefined,
  session?:()=>import("./receiptHost").Session,
): RequestApi {
  let revision = 0,
    seq = 0;
  let records: RecordRow[] = [],
    history: Closing[] = [],
    donors: Donor[] = [],
    types = [...categories];
  let center:ReturnType<typeof import("./receiptHost").receiptHost>|undefined;
  if(state.control)state.control.giving=()=>({rows:records,weeks:history,receipts:id=>center?.amounts(id)??{valid:0,pending:0}});
  const files = new Set<string>(),
    requests = new Set<string>();
  const previews = new Map<number, { preview: Preview; revision: number }>();
  const income = () =>
    state.versions
      .filter((v) => v.status === "ACTIVE")
      .flatMap((v) =>
        v.lines
          .filter((l) => l.direction === "INCOME")
          .map((l) => ({
            year: v.fiscal_year,
            version: v.id,
            line: l.id,
            name: l.item_name,
            report: l.report_key ?? l.item_code,
          })),
      );
  const same = (e: Entry, r: Entry) => e.date === r.date && e.amount === r.amount && e.payer === r.payer;
  const locked = (week: string) => history.some((h) => h.week === week && !h.reopen);
  const forWeek = (rows: RecordRow[], week: string) => rows.filter((r) => weekOf(r.date) === week);
  async function handle(url: string, init?: RequestInit) {
    const [path, search] = url.split("?");
    const query = new URLSearchParams(search),
      week = query.get("week");
    const { actor, rights } = access();
    check(rights.view && (!query.has("church") || query.get("church") === church));
    // Keep the demo's v1 list and simple intake on the same ledger. The v1
    // form has no bank reference, so only a supplied key can identify a retry.
    if (/^\/api\/v1\/erp\/donations\/?$/.test(path)) {
      check(rights.edit);
      if (init?.method === "POST") {
        const legacy = JSON.parse(String(init.body));
        check(Array.isArray(legacy.allocations) && legacy.allocations.length);
        const date =
          legacy.donated_date ??
          new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
        check(validDay(date), "수납일 확인");
        const external = legacy.external ?? crypto.randomUUID();
        const allocations = legacy.allocations.map((a: { fund_id: number; amount: number }) => ({
          type: "지정헌금",
          purpose: "기존 기금 지정",
          fund: a.fund_id,
          amount: money(a.amount),
        }));
        const entry = {
          date,
          amount: allocations.reduce((n: number, a: Distribution) => n + a.amount, 0),
          anonymous: !!legacy.is_anonymous,
          payer: legacy.donor_label,
          ambiguous: !legacy.external,
          external,
          method: legacy.method ?? "현금",
          service: legacy.service ?? "기존 헌금",
          allocations,
        };
        await handle(prefix + "receive?week=" + weekOf(date), {
          method: "POST",
          body: JSON.stringify({
            revision,
            request: legacy.request ?? external,
            entries: [entry],
            church: legacy.church ?? church,
          }),
        });
        check(access().actor === actor && access().rights.edit);
      } else check(!init?.method || init.method === "GET");
      return {
        donations: records
          .map((r, i) => ({
            id: i + 1,
            donor_display: mask(r.payer),
            donated_date: r.date,
            total_amount: net(r),
            is_anonymous: r.anonymous,
            allocations: r.allocations.map((a) => ({ amount: a.amount, fund_id: a.fund })),
          }))
          .reverse(),
      };
    }
    check(path.startsWith(prefix));
    check(validDay(week) && weekOf(week) === week, "일요일 기준 주간을 선택하세요.");
    const action = path.slice(prefix.length);
    const weekRows = forWeek(records, week);
    if (action === "list" && (init?.method ?? "GET") === "GET") {
      const view: View = {
        church,
        week,
        revision,
        rights,
        types,
        closed: locked(week),
        rows: weekRows.map(r=>{
          const row=visible(r);
          if(center){
            row.correction=center.pendingCorrection(r);
            row.receipt=row.correction?"정정 대기":r.allocations.some(a=>a.eligibility==="검토 대기")?"검토 대기":"개인 발급 제외";
          }
          return row;
        }),
        summary: summarize(weekRows),
        donors: rights.edit ? donors : [],
        members: rights.edit ? members(church).map((m) => ({ id: m.id, name: mask(m.name) })) : [],
        history: history.filter((h) => h.week === week),
        income: income(),
        funds: state.funds.map(({ id, name }) => ({ id, name })),
      };
      return view;
    }
    check(init?.method === "POST");
    const required: Record<string, keyof Rights> = {
      preview: "enter",
      import: "enter",
      receive: "enter",
      allocate: "enter",
      donor: "edit",
      link: "edit",
      split: "edit",
      review: "edit",
      type: "edit",
      refund: "refund",
      close: "close",
      reopen: "close",
    };
    check(Object.hasOwn(required, action) && rights[required[action]]);
    if (action === "preview") {
      check(init.body instanceof FormData);
      const before = revision;
      const p = await parseOfferings(init.body.get("file") as File);
      const user = access();
      check(
        before === revision && user.actor === actor && user.rights.view && user.rights.enter,
        "권한 또는 원장이 변경됐습니다.",
      );
      check(!files.has(p.digest), "동일 파일이 이미 등록되었습니다.");
      const ids = new Set(records.map((r) => r.external));
      const priorRows = new Map<string, number>();
      for (const e of p.rows) {
        if (ids.has(e.external)) e.error = "중복 거래 ID";
        ids.add(e.external);
        if (!e.error && locked(weekOf(e.date))) e.error = "마감된 주간";
        e.candidates = records.filter((r) => !r.parent && same(e, r)).map((r) => r.id);
        const k = JSON.stringify([e.date, e.payer, e.amount]);
        if (priorRows.has(k)) e.candidates.push("파일 내 " + priorRows.get(k) + "행");
        priorRows.set(k, e.source.row);
      }
      previews.set(actor, { preview: p, revision });
      return {
        ...p,
        rows: p.rows.map((e) => ({ ...e, payer: mask(e.payer), external: mask(e.external) })),
      };
    }
    const b = JSON.parse(String(init.body ?? "{}"));
    check(b && (!("church" in b) || b.church === church) && (!("week" in b) || b.week === week));
    const key = field(b.request, "요청 번호");
    check(!requests.has(key), "중복 요청입니다.");
    check(b.revision === revision, "409 원장이 변경됐습니다. 다시 조회하세요.");
    check(action === "reopen" ? locked(week) : !locked(week), "마감 상태를 확인하세요.");
    if(action!=="donor"&&action!=="type")for(const r of weekRows)openPeriod(state,r.date);
    const rows = clone(records),
      nextHistory = clone(history);
    const nextDonors = clone(donors),
      nextTypes = [...types];
    let cursor = seq;
    const id = () => church + "-" + ++cursor;
    const event = (reason: string): Event => ({
      action,
      actor,
      reason,
      at: new Date().toISOString(),
      id: id(),
    });
    let digest: string | undefined;
    const findDonor = () => {
      const d = donors.find((d) => d.id === b.donor);
      check(d, "기부자 ID 확인");
      return d.id;
    };
    const issue = (r: RecordRow) => {
      const receipt = issued(church, r.id) ?? center?.issued(r.id);
      if (receipt) r.correction = receipt;
    };
    const distribute = (r: RecordRow, a: Distribution) => {
      check(a && types.includes(a.type), "헌금 종류 확인");
      check(money(a.amount) <= remaining(r), "초과 배분");
      const purpose = a.purpose ? field(a.purpose, "용도") : "";
      const fund = a.fund;
      if (fund != null)
        check(
          state.funds.some((f) => f.id === fund),
          "기금 확인",
        );
      if (["지정헌금", "외부전달"].includes(a.type)) check(fund && purpose, "용도와 기금 확인");
      const budget = a.budget
        ? income().find(
            (i) =>
              i.line === a.budget?.line &&
              i.year === Number(r.date.slice(0, 4)) &&
              i.version === a.budget?.version,
          )
        : undefined;
      check(!a.budget || budget, "확정 수입 비목 확인");
      r.allocations.push({
        id: id(),
        type: a.type,
        amount: a.amount,
        original: a.amount,
        purpose,
        fund,
        budget,
      });
    };
    if (action === "receive" || action === "import") {
      const file = previews.get(actor);
      if (action === "import") {
        check(
          file &&
            file.revision === revision &&
            b.digest === file.preview.digest &&
            !files.has(b.digest) &&
            !file.preview.rows.some((e) => e.error),
          "미리보기 또는 중복 이관 확인",
        );
        digest = file.preview.digest;
      }
      const inputs = action === "import" ? file!.preview.rows : b.entries;
      check(Array.isArray(inputs) && inputs.length && inputs.length <= 3000, "수납 행 확인");
      const external = new Set(rows.map((r) => r.external));
      for (const input of inputs) {
        const e = validate(input);openPeriod(state,e.date);
        check(
          !locked(weekOf(e.date)) && (action === "import" || weekOf(e.date) === week),
          "수납 주간 확인",
        );
        check(!external.has(e.external), "중복 거래 ID");
        external.add(e.external);
        const candidates = rows.filter((r) => !r.parent && same(e, r)).map((r) => r.id);
        const r: RecordRow = {
          ...e,
          id: id(),
          church,
          events: [{ ...event("수납"), amount: e.amount }],
          transferred: 0,
          returned: 0,
          allocations: [],
          candidates,
          ambiguous:input.ambiguous===true,
          status: "확인 대기",
          receipt: "개인 발급 제외",
          source: action === "import" ? input.source : undefined,
        };
        for (const a of input.allocations ?? []) distribute(r, a);
        rows.push(r);
      }
    } else if (action === "type") {
      const name = field(b.name, "헌금 종류");
      check(!types.includes(name), "중복 종류");
      nextTypes.push(name);
    } else if (action === "donor") {
      check(kinds.includes(b.kind), "기부자 구분 확인");
      const member = b.kind === "교인" ? members(church).find((m) => m.id === b.memberId) : undefined;
      check(
        b.kind === "교인" ? member && !donors.some((d) => d.memberId === member.id) : b.memberId == null,
        "교인 연결 확인",
      );
      nextDonors.push({
        id: id(),
        kind: b.kind,
        name: mask(member?.name ?? field(b.name, "이름")),
        memberId: member?.id,
      });
    } else if (action === "close") {
      check(weekRows.length, "수납 없음");
      const summary = summarize(weekRows);
      check(count(b.cash) === summary.cash && count(b.bank) === summary.bank, "현금·계좌 대조 불일치");
      for (const r of weekRows) {
        if ((r.status !== "확인 완료" && net(r) > 0) || remaining(r) || r.candidates.length)
          check(r.review?.reason, "미확인·미배분·중복 후보 사유와 담당자 확인");
      }
      nextHistory.push({
        week,
        revision: revision + 1,
        summary,
        rows: weekRows.map(visible),
        event: event("주간 마감"),
      });
    } else if (action === "reopen") {
      const previous = nextHistory.find((h) => h.week === week && !h.reopen)!;
      previous.reopen = event(field(b.reason, "정정 사유"));
    } else {
      const r = rows.find((x) => x.id === b.id && weekOf(x.date) === week);
      check(r && net(r) > 0, "원거래 확인");
      const ev = event(action === "allocate" ? "추가 배분" : field(b.reason, "처리 근거"));
      if (action === "allocate") {
        distribute(r, b);
        ev.amount = b.amount;
        issue(r);
      } else if (action === "link") {
        check(
          !r.anonymous && ["확인 대기", "보류", "확인 완료"].includes(b.status),
          "무명 분리 또는 확인 상태 필요",
        );
        if (b.status === "확인 완료") ev.donor = findDonor();
        r.donor = ev.donor;
        r.status = b.status;
        issue(r);
      } else if (action === "review") {
        r.review = ev;
      } else if (action === "refund" || action === "split") {
        const split = action === "split";
        const amount = money(b.amount);
        check(amount <= net(r), "원거래 잔액 초과");
        ev.amount = amount;
        ev.reversed = [];
        if (split) {
          check(r.anonymous, "무명 수납 확인");
          ev.donor = findDonor();
        } else {
          check(validDay(b.date) && b.date >= r.date, "반환일 확인");
          openPeriod(state,b.date);ev.date = b.date;
        }
        // Use the unallocated remainder first, then unwind newest allocations.
        let undo = Math.max(0, amount - remaining(r));
        const moved: Distribution[] = [];
        const available=r.allocations.filter(a=>a.amount>0);
        const selected=available.find(a=>a.id===b.allocation);
        if(!split&&undo&&(b.allocation||available.length>1&&(center?.issued(r.id)||available.some(a=>a.fund||a.purpose)))){
          check(selected&&selected.amount>=undo,"반환 대상 배분과 금액을 확인하세요.");
        }
        for (const a of selected&&!split?[selected]:[...r.allocations].reverse()) {
          if (!undo) break;
          const n = Math.min(a.amount, undo);
          if (!n) continue;
          ev.reversed.push({ allocation: a.id, amount: n });
          moved.push({ ...a, id: id(), origin: a.id, amount: n, original: n });
          a.amount -= n;
          undo -= n;
        }
        if (split) {
          r.transferred += amount;
          rows.push({
            ...r,
            id: id(),
            parent: r.id,
            amount,
            transferred: 0,
            returned: 0,
            anonymous: false,
            donor: ev.donor,
            status: "확인 완료",
            events: [ev],
            candidates: [],
            review: undefined,
            allocations: moved,
          });
        } else {
          r.returned += amount;
          issue(r);
        }
      } else throw Error("미지원 요청");
      if (action !== "review") r.review = undefined;
      r.events.push(ev);
    }
    for (const r of rows) {
      for (const a of r.allocations) {
        a.eligibility =
          !r.donor || r.anonymous || !a.amount || ["참가비", "판매대금", "이자"].includes(a.type)
            ? "제외"
            : "검토 대기";
      }
      r.receipt = r.correction
        ? "정정 대기"
        : r.allocations.some((a) => a.eligibility === "검토 대기")
          ? "검토 대기"
          : "개인 발급 제외";
    }
    const before = summarize(records),
      after = summarize(rows);
    const updates = state.funds.map((f) => {
      const delta = (after.byFund[f.id] ?? 0) - (before.byFund[f.id] ?? 0);
      const balance = f.ending_balance + delta;
      check(Number.isSafeInteger(balance), "기금 잔액 오류");
      return { f, inflow: count(f.inflow + delta), balance };
    });
    for (const u of updates) Object.assign(u.f, { inflow: u.inflow, ending_balance: u.balance });
    records = rows;
    history = nextHistory;
    donors = nextDonors;
    types = nextTypes;
    seq = cursor;
    revision++;
    requests.add(key);
    if (digest) files.add(digest);
    previews.clear();
    return { revision };
  }
  return async <T>(url: string, init?: RequestInit) => {
    if(url.startsWith("/api/v1/erp/receipts/")){
      check(session);
      const actor=session().actor;
      const {receiptHost}=await import("./receiptHost");
      check(session().actor===actor);
      center??=receiptHost(church,()=>({records,donors,history,revision}),session);
      return center.api<T>(url,init);
    }
    return clone(await handle(url,init)) as T;
  };
}
