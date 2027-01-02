import Excel from "exceljs";
export async function churchBudget() {
  const book = new Excel.Workbook();
  const summary = book.addWorksheet("예산안 총괄표");
  summary.addRows([
    ["2027 예산"],
    ["분류", "항목", "금액"],
    ["수입", "합계", 80000],
    ["관리", "월세관리비", 20000],
    ["지출", "합계", 530000],
  ]);
  const groups = [
    ["수입예산", 8],
    ["관리", 7],
    ["재정", 15],
    ["선교", 4],
    ["가족", 4],
    ["예배", 4],
    ["교육", 13],
    ["기타", 6],
  ];
  for (const [name, count] of groups) {
    const sheet = book.addWorksheet(name);
    const income = name === "수입예산";
    sheet.addRow(["2027년 " + name + " 예산"]);
    const columns = ["비목", "2025 결산", "2026 예산", "2026 결산예상", "2027 예산", "증감"];
    sheet.addRow(income ? columns : ["구분", ...columns]);
    for (let i = 0; i < count; i++) {
      if (income && i === 3) sheet.addRow(["소계"]);
      const title = name === "관리" && i < 2 ? ["월세", "관리비"][i] : "합성" + i;
      const values = [title, 1, 2, 3, i === 1 ? "10,000" : 10000, 9998];
      sheet.addRow(income ? values : [name === "교육" ? (i < 6 ? "교육1" : "교육2") : name, ...values]);
    }
    sheet.addRow(income ? ["합계", 0, 0, 0, 50000] : ["", "계", 0, 0, 0, count * 10000]);
    if (name === "재정") sheet.addRow(["", "사례비 총액", 0, 0, 0, 80000]);
  }
  return new File([await book.xlsx.writeBuffer()], "synthetic.xlsx");
}
// The H-04A workbook defines the nine sheets, 61 details and legacy gaps.
// Reuse that layout and populate the four amount columns plus execution data.
export async function comparisonBook(year = 2027) {
  const file = await churchBudget();
  const book = new Excel.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const summary = book.worksheets[0];
  const headings = [year - 2 + " 결산", year - 1 + " 예산", year - 1 + " 결산예상", year + " 예산"];
  const amounts = (n) => [1000, 2000, 3000, 10000].map((v) => v * n);
  summary.getRow(1).values = [year + " 예산안 총괄표 (단위: 원)"];
  summary.mergeCells("A1:F1");
  summary.getRow(2).values = ["부서", "비목", ...headings];
  let dest = 3;
  function report(group, name, n) {
    summary.getRow(dest++).values = [group, name, ...amounts(n)];
  }
  for (const sheet of book.worksheets.slice(1)) {
    const name = sheet.name,
      income = name === "수입예산";
    const totalRow = name === "재정" ? 18 : sheet.rowCount;
    const unit = name === "교육" ? "만원" : "원";
    const values = (n) => amounts(n).map((x) => (unit === "만원" ? x / 10000 : x));
    sheet.getRow(1).values = [year + " " + name + " 예산 (단위: " + unit + ")"];
    sheet.mergeCells("A1:E1");
    const head = ["비목", ...headings, year - 1 + " 집행실적"];
    sheet.getRow(2).values = income ? head : ["구분", ...head];
    let count = 0;
    for (let r = 3; r < totalRow; r++) {
      if (income && r === 6) {
        sheet.getRow(r).values = ["소계", ...values(3)];
        continue;
      }
      const group = name === "교육" ? (r <= 8 ? "교육1" : "교육2") : name;
      const item = name === "관리" && r < 5 ? (r === 3 ? "월세" : "관리비") : group + "비목" + r;
      const row = [item, ...values(1), unit === "만원" ? 0.15 : 1500];
      sheet.getRow(r).values = income ? row : [group, ...row];
      count++;
      if (name === "관리" && r === 3) report(name, "월세관리비", 2);
      else if (name !== "관리" || r > 4) report(group, item, 1);
      if (group === "교육1" && r === 8) report(name, group, 6);
    }
    const total = values(count).map((result, i) => {
      const col = "BCDEF"[i + (income ? 0 : 1)];
      const formula = income
        ? "SUM(" + col + "3:" + col + "5," + col + "7:" + col + "11)"
        : "SUM(" + col + "3:" + col + (totalRow - 1) + ")";
      return { formula, result };
    });
    sheet.getRow(totalRow).values = income ? ["합계", ...total] : ["", "계", ...total];
    report(name, income ? "수입합계" : name === "교육" ? "교육2" : name, name === "교육" ? 7 : count);
  }
  report("지출", "지출합계", 53);
  report("차액", "차액", -45);
  return book;
}
export async function xlsx(book) {
  return new File([await book.xlsx.writeBuffer()], "synthetic.xlsx");
}
