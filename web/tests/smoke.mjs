import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { readFile } from "node:fs/promises";

const server = spawn("python3", ["-m", "http.server", "4173", "--directory", "web"], { stdio: ["ignore", "ignore", "pipe"] });
let browser;
let serverError = "";
server.stderr.setEncoding("utf8");
server.stderr.on("data", chunk => { serverError += chunk; });
try {
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null) throw new Error("تعذر تشغيل خادم الاختبار: " + serverError);
    try {
      const response = await fetch("http://127.0.0.1:4173/");
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(200);
  }
  if (!ready) throw new Error("خادم الاختبار لم يصبح جاهزًا خلال 10 ثوانٍ. " + serverError);
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  if (!(await page.title()).includes("مشويات سمارت")) throw new Error("عنوان الصفحة غير صحيح");
  const views = ["pos","orders","kitchen","menu","inventory","purchases","shifts","customers","reports","settings"];
  for (const view of views) {
    await page.locator('[data-view="' + view + '"]').click();
    await page.locator("#view-" + view + ".active").waitFor();
  }
  await page.locator("#testModeBtn").click();
  await page.locator('[data-view="pos"]').click();
  await page.locator("#view-pos.active").waitFor();
  await page.locator('[data-add-product="g001"]').click();
  await page.locator("#saveOrderBtn").click();
  await page.locator("#receiptModal:not(.hidden)").waitFor();
  await page.locator('[data-close-modal="receiptModal"]').first().click();
  await page.locator('[data-view="orders"]').click();
  await page.locator("#ordersTableBody tr").first().waitFor();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#ordersTableBody [data-cancel-order]").first().click();
  await page.locator('[data-view="reports"]').click();
  await page.locator("#accountingStatement").waitFor();
  const backupPromise = page.waitForEvent("download");
  await page.locator("#backupTopBtn").click();
  const backup = await backupPromise;
  const backupPath = "/tmp/grill-smart-test-backup.json";
  await backup.saveAs(backupPath);
  const backupJson = JSON.parse(await readFile(backupPath, "utf8"));
  for (const key of ["inventory","stockMovements","recipes","suppliers","purchases","treasuryMovements","shifts","customers","salesReturns","stockBatches","wasteRecords"]) {
    if (!Array.isArray(backupJson.state[key])) throw new Error("حقل النسخ الاحتياطي مفقود: " + key);
  }
  await page.locator('[data-view="orders"]').click();
  const csvPromise = page.waitForEvent("download");
  await page.locator("#exportAccountingCsvBtn").click();
  const csv = await csvPromise;
  const csvPath = "/tmp/grill-smart-accounting.csv";
  await csv.saveAs(csvPath);
  const csvText = await readFile(csvPath, "utf8");
  if (!csvText.startsWith("\uFEFF")) throw new Error("تصدير CSV لا يبدأ بعلامة UTF-8 BOM");
  if (errors.length) throw new Error("أخطاء المتصفح: " + errors.join(" | "));
  console.log("PASS: navigation, test-mode sale, order cancellation, backup schema, accounting CSV BOM; no console/page errors.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
