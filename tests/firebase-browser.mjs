import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";
const load = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
assert.equal(process.env.GCLOUD_PROJECT, "demo-hanabok");
assert.match(
  process.env.FIRESTORE_EMULATOR_HOST || "",
  /^(127[.]0[.]0[.]1|localhost):8080$/,
);
assert.match(
  process.env.FIREBASE_AUTH_EMULATOR_HOST || "",
  /^(127[.]0[.]0[.]1|localhost):9099$/,
);
const { initializeApp, deleteApp } = load("firebase-admin/app");
const app = initializeApp({ projectId: "demo-hanabok" });
const db = load("firebase-admin/firestore").getFirestore(app);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  const email = "finance@example.invalid",
    password = crypto.randomUUID();
  const { uid } = await load("firebase-admin/auth")
    .getAuth(app)
    .createUser({ email, password });
  await db
    .doc("users/" + uid)
    .set({ active: true, finance: true, id: 1, name: "재정" });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  await page.goto("http://127.0.0.1:5000");
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(password);
  const loaded = page.waitForResponse((r) =>
    r.url().endsWith("/api/v1/erp/budgets/"),
  );
  await page.getByRole("button", { name: "로그인" }).click();
  const res = await loaded;
  assert.equal(res.status(), 200);
  assert.equal((await res.json()).permissions.can_manage_budget, true);
  assert.equal(await page.getByText("가상 역할").count(), 0);
  await page.getByRole("link", { name: "지급 대기함" }).click();
  await page.getByText("지급 기록이 없습니다.").waitFor();
  await page.getByRole("button", { name: "로그아웃" }).click();
  await page.locator("[name=email]").waitFor();
  console.log("PASS Firebase login, finance permissions, queue, logout");
} finally {
  await browser.close();
  await db.terminate();
  await deleteApp(app);
}
