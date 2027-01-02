import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const server = await preview({
  build: { outDir: "dist-demo" },
  preview: { host: "127.0.0.1", port: 4197, strictPort: true },
});
let browser, page;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  page = await browser.newPage();
  const errors = [];
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => {
    if (r.url().includes("/api/") || r.url().startsWith("https:"))
      errors.push(r.url());
  });
  const click = (t) => page.getByText(t, { exact: true }).first().click();
  const role = (n) =>
    page.locator("header select").first().selectOption(String(n));
  const wait = (t) => page.getByText(t, { exact: false }).first().waitFor();
  async function checkPaymentHeader() {
    await page.mouse.move(0, 0);
    const header = page.locator("header").first();
    assert.equal(
      await header.locator('[aria-current="page"]').getAttribute("href"),
      "/payments/",
    );
    const colors = (locator) =>
      locator.evaluateAll((nodes) =>
        nodes.map((node) => {
          const { color, backgroundColor } = getComputedStyle(node);
          return [color, backgroundColor];
        }),
      );
    const white = "rgb(255, 255, 255)";
    const dark = "rgb(22, 59, 112)";
    assert.deepEqual(await colors(header), [[white, "rgb(101, 105, 78)"]]);
    assert.deepEqual(await colors(header.locator('a[href="/payments/"]')), [
      [white, "rgb(22, 59, 112)"],
    ]);
    assert.deepEqual(await colors(header.locator("select")), [
      [dark, white],
      [dark, white],
    ]);
  }
  await page.goto("http://127.0.0.1:4197/");
  await wait("700,000원");
  const logoLoaded = await page
    .locator(".hb-brand img")
    .evaluate((img) => img.complete && img.naturalWidth > 0);
  assert.ok(logoLoaded, "hanabok brand logo image should load");
  assert.equal((await page.locator(".hb-brand").innerText()).trim(), "하나복 행정");
  assert.deepEqual(
    await page.locator("header nav a").allInnerTexts(),
    ["전자결재", "결재함", "재정 ERP", "지급 대기함"],
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  assert.equal(await page.locator(".hb-totals dt").count(), 5);
  assert.equal(
    await page.locator(".hb-totals dd").nth(2).innerText(),
    "700,000원",
  );
  const sectionWidths = await page
    .locator(".hb-totals, .hb-finance")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return [Math.round(rect.left), Math.round(rect.width)];
      }),
    );
  assert.equal(sectionWidths.length, 3);
  assert.deepEqual(sectionWidths[1], sectionWidths[0]);
  assert.deepEqual(sectionWidths[2], sectionWidths[0]);
  const initialFont = await page.evaluate(
    () => getComputedStyle(document.body).fontFamily,
  );
  assert.ok(
    initialFont.includes("KimjungchulGothic"),
    "initial font should be KimjungchulGothic: " + initialFont,
  );
  const gothicLoaded = await page.evaluate(() =>
    Array.from(document.fonts).some(
      (f) => f.family.includes("KimjungchulGothic") && f.status === "loaded",
    ),
  );
  assert.ok(gothicLoaded, "KimjungchulGothic font should load");
  await page.getByLabel("서체 선택").selectOption("myungjo");
  const switchedFont = await page.evaluate(
    () => getComputedStyle(document.body).fontFamily,
  );
  assert.ok(
    switchedFont.includes("KimjungchulMyungjo"),
    "switched font should be KimjungchulMyungjo: " + switchedFont,
  );
  await page.getByLabel("서체 선택").selectOption("gothic");
  await click("지급 대기함");
  await checkPaymentHeader();
  const when = (await page.locator("article").first().innerText()).match(/승인일 (\d{4}-\d{2}-\d{2})/)?.[1];
  assert.ok(when, "final approval date");
  await page.getByLabel("승인일 종료").fill("2000-01-01");
  await wait("대기 중인 지급 건이 없습니다.");
  await page.getByLabel("승인일 종료").fill(when);
  await page.getByLabel("승인일 시작").fill(when);
  await page.getByRole("combobox", {name:"부서", exact:true}).selectOption("교육부");
  await wait("300,000원");
  await click("지급 확인");
  const details = async (method) => {
    await page.getByRole("combobox", {name:"지급 수단"}).selectOption(method);
    await page.getByLabel("지급일", {exact:true}).fill(when);
  };
  assert.equal(await page.getByLabel("지급일", {exact:true}).evaluate(el=>el.checkValidity()),false);
  await details("계좌이체");
  await page.getByRole("spinbutton").fill("100000");
  await click("실제 지급 확인");
  assert.ok(
    await page.getByRole("button", { name: "실제 지급 확인" }).isDisabled(),
  );
  await wait("부분 지급");
  await wait("200,000원");
  await wait("계좌이체 · 지급일 " + when);
  await click("재정 ERP");
  await click("지급 대기함");
  await wait("계좌이체 · 지급일 " + when);
  await wait("부분 지급");
  await click("지급 확인");
  await details("현금");
  await click("실제 지급 확인");
  await wait("대기 중인 지급 건이 없습니다.");
  await wait("현금 · 지급일 " + when);
  await role(1);
  await wait("권한이 없습니다");
  await click("결재함");
  await wait("교육부 교재비");
  await page.getByRole("combobox",{name:"부서",exact:true}).selectOption("교육부");
  await page.getByLabel("승인일 종료").fill("2000-01-01");
  await wait("해당 문서가 없습니다.");
  await page.getByLabel("승인일 종료").fill(when);
  await page.getByLabel("승인일 시작").fill(when);
  await wait("교육부 교재비");
  await click("전자결재");
  await click("새 기안");
  await page.locator("[name=title]").fill("브라우저 검증");
  await page.locator("main select").nth(1).selectOption("3");
  await page.locator("input[type=file]").setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("example"),
  });
  await click("결재 상신");
  await wait("첨부파일 1개");
  const zip = page.waitForEvent("download");
  await click("전체 ZIP 다운로드");
  assert.ok((await zip).suggestedFilename().endsWith(".zip"));
  await role(3);
  await click("승인");
  await wait("완료");
  await role(1);
  await click("새 지출결의서");
  await page.getByPlaceholder("지출 건명 *").fill("교육비 검증");
  await page.locator("form select").last().selectOption("1");
  const amount = page.getByPlaceholder("신청 금액(원) *");
  await amount.fill("20,000원");
  await click("+ 다른 과목 배분");
  await amount.fill("3만원");
  await click("지출 초안 작성");
  await click("결재 상신 및 예산 예약");
  await page
    .getByRole("button", { name: /최종 결재자/ })
    .first()
    .click();
  await click("결재 상신");
  await wait("예산 예약 완료");
  await role(4);
  await click("결재함");
  await click("결재 대기");
  await page.getByText("교육비 검증").first().click();
  await click("승인");
  await wait("완료");
  await role(6);
  await click("지급 대기함");
  await wait("50,000원");
  await click("재정 ERP");
  await click("정기지출 (ERP-04)");
  await click("정기지출 등록");
  const registration = page.locator("form").filter({has:page.locator('[name="cycle"]')});
  for (const [name,value] of Object.entries({title:"합성 정기",vendor_name:"모의",expected_amount:"10000",
    start_date:"2028-01-31",end_date:"2028-04-30"})) {
    await registration.locator('[name="' + name + '"]').fill(value);
  }
  await registration.locator('[name="cycle"]').selectOption("QUARTERLY");
  await registration.locator('[name="budget_item_id"]').selectOption({index:1});
  await registration.getByRole("button",{name:"저장"}).click();
  await wait("합성 정기 (분기)");
  await click("예정 건 생성");
  const generation = page.locator("form").filter({has:page.locator('[name="occurrence_date"]')});
  await generation.locator("select").selectOption({label:"합성 정기"});
  await generation.locator('[name="occurrence_date"]').fill("2028-04-30");
  await generation.getByRole("button",{name:"저장"}).click();
  await wait("2028-04-30 · 예정");
  await click("지급 대기함");
  await click("재정 ERP");
  const download = page.waitForEvent("download");
  await click("집행 Excel");
  const file = await download;
  await page.locator("input[type=file]").setInputFiles(
    await file.path().then(async (path) => ({
      name: "집행.xlsx",
      mimeType: "application/octet-stream",
      buffer: await (await import("node:fs/promises")).readFile(path),
    })),
  );
  await wait("가져온 항목을 검토");
  await page.getByPlaceholder("예산안 제목").fill("시험 편성");
  await click("예산안 저장");
  await click("예산안 편성 · 가져온 항목 검토");
  await click("선택한 초안 금액 수정");
  await page.getByPlaceholder("금액 · 미편성 가능").first().fill("1100000");
  await click("예산안 저장");
  await wait("1,100,000원");
  await click("예산 확정");
  await wait("예산이 확정");

  const {comparisonBook}=await import("./budget-fixture.mjs");
  const book=await comparisonBook(2029);
  await role(7);
  if (!await page.getByText("다년도 예산 · 대조 및 버전 관리",{exact:true}).isVisible())
    await click("재정 ERP");
  const panel="다년도 예산 · 대조 및 버전 관리";
  const period=page.getByRole("combobox",{name:"편성 연도"});
  await click(panel);
  await period.selectOption("2029");
  await page.getByLabel("다년도 XLSX 선택").setInputFiles({
    name:"comparison.xlsx",
    mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer:Buffer.from(await book.xlsx.writeBuffer()),
  });
  await wait("9시트 · 상세 61행 · 대조 80건");
  await page.getByText("2028 결산예상",{exact:true}).first().waitFor();
  await click("원본 정보와 대조 결과");
  await wait("2028 결산예상 원본 / 재계산 / 차이");
  await page.getByText("530,000 / 530,000 / 0",{exact:true}).first().waitFor();
  await click("원본 정보와 대조 결과");
  await click("검증한 초안 저장");
  await wait("본예산 초안 · 변경 번호 1");
  await click("다년도 예산 확정");
  await wait("본예산 확정 · 변경 번호 2");
  await period.selectOption("2030");
  await click("전년도 확정본 복사");
  await wait("본예산 초안 · 변경 번호 1");
  await period.selectOption("2029");
  await wait("본예산 확정 · 변경 번호 2");
  await click(panel);
  const menu="헌금 · 지정기금 (ERP-05)";
  const giving="헌금 수납 · 배분 및 주간 마감";
  await click(menu);
  await click(giving);
  await wait("처리 권한이 없습니다.");
  assert.equal(await page.getByRole("button",{name:"수납 저장"}).count(),0);
  await role(6);
  if(!await page.getByText(menu,{exact:true}).isVisible())await click("재정 ERP");
  await click(menu);
  const toggle=page.getByText(giving,{exact:true});
  if(!await toggle.evaluate(e=>e.parentElement.open)) await click(giving);
  const area=page.locator("details").filter({has:toggle});
  const fill=(name,v)=>area.locator('[name="'+name+'"]').first().fill(v);
  const show=t=>area.getByText(t,{exact:false}).first().waitFor();
  const pick=(name,label)=>area.locator('[name="'+name+'"]').first().selectOption({label});
  await area.getByLabel("주간 선택").fill("2029-01-07");
  await show("2029-01-07 주간");
  await fill("service","합성예배");await fill("external0","demo-T1");await fill("payer0","가상입금");
  await pick("method0","계좌");await fill("amount0","300000");await click("수납 저장");
  await show("미배분 잔액 300,000원");
  await fill("amount","200000");await area.locator('[name="line"]').selectOption({index:1});
  await click("배분 저장");await show("미배분 잔액 100,000원");
  await pick("type","선교헌금");await fill("amount","100000");await click("배분 저장");
  await show("미배분 잔액 0원");
  await fill("name","합성방문");await click("기부자 등록");
  await area.locator('[name="donor"] option').nth(1).waitFor({state:"attached"});
  await area.getByLabel("기부자 구분").selectOption({label:"교인"});
  await area.getByLabel("교인 참조").selectOption("101");await click("기부자 등록");
  await area.locator('[name="donor"]').selectOption({index:2});
  await pick("status","확인 완료");await area.getByLabel("확인 근거").fill("합성 증빙");
  await click("기부자 확인 저장");await show("검토 대기");
  await click("수납 재조회");await show("확인 완료");
  await area.getByLabel("반환액").fill("50000");await area.getByLabel("반환 사유").fill("모의 착오");
  await click("반환 기록");await show("순수납 250,000원");
  await fill("bank","300000");await fill("cash","0");await click("주간 마감 확정");await show("대조 불일치");
  await fill("bank","250000");await click("주간 마감 확정");await show("마감 완료");
  assert.equal(await area.getByRole("button",{name:"반환 기록"}).count(),0);
  await click(giving);
  await role(5);
  if(!await page.getByText(menu,{exact:true}).isVisible())await click("재정 ERP");
  await click(menu);
  if(!await toggle.evaluate(e=>e.parentElement.open))await click(giving);
  await area.getByLabel("주간 선택").fill("2029-01-07");
  await show("마감 완료");
  assert.equal(await page.getByText("처리 권한이 없습니다.",{exact:true}).count(),0);
  assert.equal(await area.getByRole("button",{name:"정정 재개"}).count(),0);
  const centerTitle="기부금영수증 발급센터";
  const center=page.getByRole("region",{name:centerTitle});
  const step=t=>center.getByText(t,{exact:false}).first().waitFor({timeout:12000});
  const press=t=>center.getByRole("button",{name:t,exact:true}).click();
  async function enterCenter(n){
    await role(n);
    if(!await page.getByRole("button",{name:centerTitle}).isVisible())await click("재정 ERP");
    await page.getByRole("button",{name:centerTitle}).click();
    await center.getByLabel("기부 귀속연도").selectOption("2029");
    await step("2029년 ·");
  }
  await enterCenter(6);
  await step("배분 200,000원");
  await click("발급단체 및 연도별 설정");
  await center.getByLabel("단체명").fill("합성 단체");
  await center.getByLabel("담당자").fill("검토 6");
  await center.getByLabel("자격 증빙 참조").fill("TEST-01");
  await center.getByLabel("모의 자격 확인").check();
  await press("단체 설정 저장");await step("모의 자격 확인 ·");
  await center.getByLabel("대상 판정").selectOption({label:"대상"});
  await center.getByLabel("판정 근거").fill("모의 확인");await press("판정 저장");
  await step("판정 대상 ·");
  await enterCenter(1);
  await press("영수증 신청");await step("신청 접수");
  await enterCenter(4);
  await press("모의 발급 승인");await step("발급 승인");
  await enterCenter(6);
  await press("승인분 묶음 생성");
  const dataEvent=page.waitForEvent("download");
  await press("모의 파일 다운로드");
  const mockFile=await dataEvent;
  const data=JSON.parse(await (await import("node:fs/promises")).readFile(await mockFile.path(),"utf8"));
  assert.equal(data.count,1);assert.equal(data.total,200000);
  await press("결과 대기로 전환");await step("발급 결과 대기");
  Object.assign(data.rows[0],{status:"성공",external:"MOCK-1"});
  await center.getByLabel("모의 결과 JSON").setInputFiles({name:"TEST-result.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await step("결과 반영 1건");await step("발급 발급 완료");
  for(const kind of ["정정","취소"]){
    if(kind==="취소")await enterCenter(6);
    await center.getByLabel("변경 구분").selectOption({label:kind});
    await center.getByLabel("정정 후 금액").fill("150000");
    const changeForm=center.locator("form").filter({has:page.getByText("정정·취소 요청",{exact:true})});
    await changeForm.locator('[name="reason"]').fill("모의 요청");
    await changeForm.locator('[name="proof"]').fill("TEST-02");
    await press("정정·취소 요청");await step(kind+" 요청 ·");
    await enterCenter(4);
    await center.getByLabel("처리 결과").selectOption({label:"확인"});
    await center.locator('[name="reason"]').fill("모의 확인");
    await center.locator('[name="proof"]').fill("TEST-03");
    await press("정정·취소 결과 반영");await step(kind==="정정"?"현재 150,000원":"현재 0원");
  }
  await enterCenter(1);await step("발급 취소");
  await page.setViewportSize({width:390,height:844});
  await step("본인 조회");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"receipt overflow");
  await enterCenter(2);await step("해당 내역이 없습니다.");
  await page.setViewportSize({width:1280,height:900});
  const reportArea=page.getByRole("region",{name:"결산 및 보고서"});
  const rpress=t=>reportArea.getByRole("button",{name:t,exact:true}).click();
  const rwait=t=>reportArea.getByText(t,{exact:false}).first().waitFor({timeout:12000});
  async function reportPage(n,month){
    await role(n);
    if(!await page.getByRole("button",{name:"결산 및 보고서"}).isVisible())await click("재정 ERP");
    await page.getByRole("button",{name:"결산 및 보고서"}).click();
    await reportArea.getByLabel("보고 회기").selectOption("2029");
    await reportArea.getByLabel("대상 기간").selectOption(String(month));
    await rwait(month?"2029년 1월":"2029년 연간");
  }
  await reportPage(6,1);
  await rwait("전표 누락");
  await click("은행 입금 대조 등록");
  await reportArea.getByPlaceholder("외부 거래 번호").fill("demo-T1");
  await reportArea.getByLabel("은행 입금일").fill("2029-01-07");
  await reportArea.getByPlaceholder("입금액").fill("300000");
  await rpress("입금 대조");
  await rwait("계좌 대조 300,000원");
  await rpress("미전표 거래 일괄 분개");await rwait("전표 차이 0원");
  await reportPage(4,1);await rpress("월마감 확정");await rwait("마감 완료");
  await reportArea.getByLabel("대상 기간").selectOption("0");
  await rwait("2029년 연간");
  await rpress("연마감 확정");await rwait("마감 완료");
  const selector=reportArea.getByLabel("보고서 선택");
  for(let i=0;i<8;i++){
    await selector.selectOption(String(i));
    assert.ok(await reportArea.locator("table tbody tr").count()>0);
    const beforePrint=await reportArea.locator("tbody").innerText();
    const opened=page.waitForEvent("popup");
    await rpress("A4 미리보기 · PDF");
    const internal=await opened;
    await internal.waitForLoadState("load");
    assert.equal(await internal.locator("tbody").innerText(),beforePrint);
    const downloadPdf=await internal.pdf({preferCSSPageSize:true,tagged:false});
    assert.match(downloadPdf.toString("latin1"),/MediaBox\s*\[0 0 84\d(?:\.\d+)? 59\d/);
    await internal.close();
  }
  await reportPage(5,0);
  assert.equal(await reportArea.getByText("250,000",{exact:true}).count(),2);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"public report overflow");
  const sensitive=/demo-T1|합성방문|가상입금|TEST-0|MOCK-1|JE-|관리!|합성예배|demo-\d/;
  assert.doesNotMatch(await reportArea.innerText(),sensitive);
  const {inflateSync}=await import("node:zlib");
  async function pdfCheck(){
    const popupPromise=page.waitForEvent("popup");
    await rpress("A4 미리보기 · PDF");
    const popup=await popupPromise;
    await popup.waitForLoadState("load");
    const summary=await popup.locator("tbody").innerText();
    assert.match(summary,/250,000/);assert.doesNotMatch(await popup.locator("body").innerText(),sensitive);
    const pdf=await popup.pdf({preferCSSPageSize:true,printBackground:true,tagged:false});
    await popup.close();
    const raw=pdf.toString("latin1");
    assert.match(raw,/^%PDF/);
    assert.match(raw,/MediaBox\s*\[0 0 84\d(?:\.\d+)? 59\d/);
    const streams=[];
    for(const match of raw.matchAll(/\bstream\r?\n([\s\S]*?)\r?\nendstream/g)){
      try{streams.push(inflateSync(Buffer.from(match[1],"latin1")).toString("latin1"))}catch{}
    }
    const glyphs=new Map();
    for(const stream of streams.filter(t=>t.includes("begincmap"))){
      for(const m of stream.matchAll(/<([\dA-Fa-f]{4})>\s+<([\dA-Fa-f]{4})>(?:[ \t]+<([\dA-Fa-f]{4})>)?/g)){
        const start=parseInt(m[1],16),end=m[3]?parseInt(m[2],16):start,value=parseInt(m[3]||m[2],16);
        for(let k=start;k<=end&&k-start<120;k++)if(value+k-start>=44&&value+k-start<=57)glyphs.set(k,String.fromCharCode(value+k-start));
      }
    }
    const digits=streams.filter(s=>s.includes(" Tj")||s.includes("> Tj")||s.includes(">Tj")).map(s=>Array.from(s.matchAll(/<([\dA-Fa-f]+)>\s*Tj/g),m=>m[1].match(/.{4}/g)?.map(h=>glyphs.get(parseInt(h,16))??"").join("")).join("")).join("");
    assert.ok(digits.replaceAll(",","").includes("250000"),"PDF amount "+digits.slice(-90));
    assert.doesNotMatch(raw,sensitive);
    return {summary,digits};
  }
  const firstPdf=await pdfCheck();
  await reportPage(5,0);
  assert.deepEqual(await pdfCheck(),firstPdf);
  const exportReady=page.waitForEvent("download");
  await rpress("보고서 XLSX");
  const output=await exportReady;
  const Excel=(await import("exceljs")).default;
  const outputBook=new Excel.Workbook();
  await outputBook.xlsx.readFile(await output.path());
  assert.equal(outputBook.worksheets.length,1);
  assert.equal(outputBook.worksheets[0].getCell("B4").value,250000);
  assert.doesNotMatch(JSON.stringify(outputBook.worksheets[0].getSheetValues()),sensitive);

  await role(6);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const link of ["지급 대기함", "전자결재", "결재함", "재정 ERP"]) {
    await click(link);
    await page.waitForTimeout(200);
    if (link === "지급 대기함") await checkPaymentHeader();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      link + " overflow",
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS browser payments, permissions, attachments, approval, expense, XLSX, multi-year confirmation and copy, giving, receipts, annual close, public PDF/XLSX, mobile, offline",
  );
} catch (e) {
  // Do not dump entered ledger fields into test logs.
  throw e;
} finally {
  await browser?.close();
  server.httpServer.close();
}
