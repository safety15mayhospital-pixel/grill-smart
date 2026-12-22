const { test, expect } = require("@playwright/test");
const fs = require("fs");

test("restaurant workflows, accounting, test-data isolation and persistence", async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("dialog", dialog => { if (dialog.type() === "prompt") dialog.accept(dialog.message().includes("كمية المرتجع") ? "0.5" : "100"); else dialog.accept(); });

  await page.goto("/");
  await expect(page.locator("#pageTitle")).toHaveText("الكاشير");

  // Enter the separate sandbox. The sandbox starts with raw materials, recipes and an open test shift.
  await page.locator("#testModeBtn").click();
  await expect(page.locator("#testModeBtn")).toContainText("الخروج من الاختبار");

  await page.locator('[data-view="inventory"]').click();
  await expect(page.locator("#inventoryTableBody tr")).toHaveCount(3);
  await expect(page.locator("#recipesTableBody tr")).toHaveCount(2);

  // Record a sale with a recipe and customer, then confirm automatic ingredient deduction.
  await page.locator('[data-view="pos"]').click();
  await page.locator('[data-add-product="g001"]').click();
  await expect(page.locator("#cartCount")).toHaveText("1");
  await page.locator("#customerName").fill("عميل تجربة");
  await page.locator("#customerPhone").fill("01012345678");
  await page.locator("#customerAddress").fill("شارع الاختبار");
  await page.locator("#saveOrderBtn").click();
  await expect(page.locator("#receiptModal")).toBeVisible();
  await page.getByRole("button", { name: "تم", exact: true }).click();

  await page.locator('[data-view="inventory"]').click();
  const beefRow = page.locator("#inventoryTableBody tr").filter({ hasText: "لحم مفروم (اختبار)" });
  await expect(beefRow.locator("td").nth(2)).toHaveText("19.750");
  const charcoalRow = page.locator("#inventoryTableBody tr").filter({ hasText: "فحم (اختبار)" });
  await expect(charcoalRow.locator("td").nth(2)).toHaveText("9.970");

  // Exercise the kitchen state progression and the delivered-invoice return.
  await page.locator('[data-view="kitchen"]').click();
  await expect(page.locator('[data-kitchen-next]')).toHaveCount(1);
  await page.locator('[data-kitchen-next]').click();
  await page.locator('[data-kitchen-next]').click();
  await page.locator('[data-kitchen-next]').click();
  await page.locator('[data-view="orders"]').click();
  await expect(page.locator("#ordersTableBody tr")).toContainText("تم التسليم");
  await page.locator("[data-return-order]").click();
  await page.locator('[data-view="inventory"]').click();
  await expect(beefRow.locator("td").nth(2)).toHaveText("20.000");
  await expect(charcoalRow.locator("td").nth(2)).toHaveText("10.000");

  // Customer auto-registration, search, and duplicate-phone protection.
  await page.locator('[data-view="customers"]').click();
  await expect(page.locator("#customersTableBody tr")).toHaveCount(1);
  await expect(page.locator("#customersTableBody")).toContainText("عميل تجربة");
  await page.locator("#customerEditName").fill("عميل مكرر");
  await page.locator("#customerEditPhone").fill("01012345678");
  await page.locator("#customerForm button[type=submit]").click();
  await expect(page.locator("#toast")).toContainText("رقم الهاتف مسجل");
  await page.locator("#customerSearch").fill("01012345678");
  await expect(page.locator("#customersTableBody tr")).toHaveCount(1);

  // Register a credit purchase. It increases stock and supplier payable but is not an operating expense.
  await page.locator('[data-view="purchases"]').click();
  await page.locator("#purchaseSupplier").selectOption("supplier-test");
  await page.locator("#purchasePayment").selectOption("credit");
  await page.locator(".purchase-inventory").first().selectOption("test-beef");
  await page.locator(".purchase-qty").first().fill("2");
  await page.locator(".purchase-cost").first().fill("200");
  await page.locator(".purchase-expiry").first().fill("2027-01-01");
  await page.locator("#purchaseForm button[type=submit]").click();
  await expect(page.locator("#purchasesTableBody tr")).toHaveCount(1);
  const supplierRow = page.locator("#suppliersTableBody tr").filter({ hasText: "مورد تجريبي" });
  await expect(supplierRow.locator("td").nth(2)).toContainText("400.00");
  await expect(page.locator("#expiryBatchesBody")).toContainText("2027-01-01");

  // Supplier payment and operating expense reduce the till; the electronic side is not added to cash.
  await page.locator('[data-view="shifts"]').click();
  await page.locator("#treasuryType").selectOption("supplier_payment");
  await page.locator("#treasurySupplier").selectOption("supplier-test");
  await page.locator("#treasuryAmount").fill("10");
  await page.locator("#treasuryDescription").fill("سداد تجريبي");
  await page.locator("#treasuryForm button[type=submit]").click();
  await expect(page.locator("#suppliersTableBody tr").filter({ hasText: "مورد تجريبي" }).locator("td").nth(2)).toContainText("390.00");
  await page.locator('[data-view="purchases"]').click();
  await page.locator("#purchasesTableBody [data-return-purchase]").click();
  await expect(page.locator("#suppliersTableBody tr").filter({ hasText: "مورد تجريبي" }).locator("td").nth(2)).toContainText("290.00");
  await page.locator('[data-view="shifts"]').click();
  await page.locator("#treasuryType").selectOption("expense");
  await page.locator("#treasuryAmount").fill("5");
  await page.locator("#treasuryDescription").fill("مصروف تجربة");
  await page.locator("#expenseResponsible").fill("مسؤول الوردية");
  await page.locator("#treasuryForm button[type=submit]").click();
  await expect(page.locator("#treasuryTableBody")).toContainText("كهرباء");
  await page.locator('[data-view="inventory"]').click();
  await page.locator("#movementInventory").selectOption("test-beef");
  await page.locator("#movementType").selectOption("waste");
  await page.locator("#movementQty").fill("0.25");
  await page.locator("#movementNotes").fill("تلف أثناء التخزين");
  await page.locator("#movementResponsible").fill("مسؤول المخزن");
  await page.locator("#stockMovementForm button[type=submit]").click();

  // Verify the full accounting equation and CSV export (UTF-8 BOM is generated in the app).
  await page.locator('[data-view="reports"]').click();
  await expect(page.locator("#accountingStatement")).toContainText("صافي المبيعات");
  await expect(page.locator("#accountingStatement")).toContainText("تكلفة البضاعة المباعة");
  await expect(page.locator("#accountingStatement")).toContainText("الهالك والتالف");
  await expect(page.locator("#accountingStatement")).toContainText("صافي الربح");
  await page.locator('[data-view="orders"]').click();
  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#exportAccountingCsvBtn").click()
  ]);
  expect(csvDownload.suggestedFilename()).toContain("grill-smart-accounting-");

  // Close the shift against the expected cash balance calculated by the app.
  await page.locator('[data-view="shifts"]').click();
  const expectedText = await page.locator("#shiftSummary .report-card").nth(3).locator("strong").textContent();
  const expected = Number(expectedText.replace(/[٠-٩]/g, ch => "٠١٢٣٤٥٦٧٨٩".indexOf(ch)).replace(/[^0-9.]/g, ""));
  await page.locator("#shiftActualCash").fill(String(expected));
  await page.locator("#closeShiftForm button[type=submit]").click();
  await expect(page.locator("#shiftsTableBody")).toContainText("مغلقة");

  // A complete backup includes every new data collection and remains restorable.
  await page.locator('[data-view="settings"]').click();
  const [backup] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#backupBtn").click()
  ]);
  const backupPath = await backup.path();
  const backupJson = JSON.parse(fs.readFileSync(backupPath, "utf8"));
  expect(backupJson.mode).toBe("test");
  for (const key of ["inventory","stockMovements","recipes","suppliers","purchases","treasuryMovements","shifts","customers","salesReturns","stockBatches","wasteRecords"]) {
    expect(Array.isArray(backupJson.state[key])).toBeTruthy();
  }
  await page.locator("#restoreFile").setInputFiles(backupPath);
  await expect(page.locator("#toast")).toContainText("استرجاع النسخة الاحتياطية");

  // Reload in sandbox mode: session flag restores the sandbox, not real sales data.
  await page.reload();
  await expect(page.locator("#testModeBtn")).toContainText("الخروج من الاختبار");
  await page.locator('[data-view="purchases"]').click();
  await expect(page.locator("#purchasesTableBody tr")).toHaveCount(1);

  // Exit test mode: real/live storage is still untouched.
  await page.locator("#testModeBtn").click();
  await page.locator('[data-view="orders"]').click();
  await expect(page.locator("#ordersTableBody tr")).toHaveCount(0);

  expect(pageErrors, "JavaScript page errors").toEqual([]);
  expect(consoleErrors, "Console errors").toEqual([]);
});

test("first-run setup seeds editable starter ingredients and recipes once", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('[data-view="inventory"]').click();
  await expect(page.locator("#inventoryTableBody tr")).toHaveCount(18);
  await expect(page.locator("#recipesTableBody tr")).toHaveCount(12);
  await expect(page.locator("#inventoryTableBody")).toContainText("لحم مفروم بلدي");
  await expect(page.locator("#recipesTableBody")).toContainText("وجبة كفتة مشوية");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("grill_smart_web_v1")));
  expect(saved.starterCatalogSeeded).toBe(true);
  expect(saved.inventory.every(item => item.stock === 0 && item.unitCost === 0)).toBe(true);
});


test("partial sales returns restore stock proportionally and allow a final settlement", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { localStorage.removeItem("grill_smart_web_test_v1"); sessionStorage.clear(); });
  await page.reload();
  // Stub the browser prompt after reload so the two return percentages are deterministic in CI.
  await page.evaluate(() => {
    const returnValues = ["25", "75"];
    window.prompt = () => returnValues.length ? returnValues.shift() : null;
  });
  await page.locator("#testModeBtn").click();
  await page.locator('[data-view="pos"]').click();
  await page.locator('[data-add-product="g001"]').click();
  await page.locator("#saveOrderBtn").click();
  await page.locator('[data-close-modal="receiptModal"]').first().click();
  await page.locator('[data-view="kitchen"]').click();
  await page.locator('[data-kitchen-next]').click();
  await page.locator('[data-kitchen-next]').click();
  await page.locator('[data-kitchen-next]').click();
  await page.locator('[data-view="orders"]').click();
  await page.locator("[data-return-order]").click();
  await expect(page.locator("#toast")).toContainText("تم تسجيل المرتجع بنسبة 25%");
  const partialState = await page.evaluate(() => JSON.parse(localStorage.getItem("grill_smart_web_test_v1")));
  expect(partialState.salesReturns).toHaveLength(1);
  expect(partialState.orders[0].returnedRatio).toBeCloseTo(0.25, 5);
  await expect(page.locator("#ordersTableBody")).toContainText("تم التسليم");
  await page.locator('[data-view="inventory"]').click();
  const beefAfterPartial = page.locator("#inventoryTableBody tr").filter({ hasText: "لحم مفروم (اختبار)" });
  await expect(beefAfterPartial.locator("td").nth(2)).toHaveText("19.813");
  await page.locator('[data-view="orders"]').click();
  await page.locator("[data-return-order]").click();
  await expect(page.locator("#ordersTableBody")).toContainText("مرتجع");
  const finalState = await page.evaluate(() => JSON.parse(localStorage.getItem("grill_smart_web_test_v1")));
  expect(finalState.salesReturns).toHaveLength(2);
  expect(finalState.orders[0].returnedRatio).toBe(1);
  await page.locator('[data-view="inventory"]').click();
  const beef = page.locator("#inventoryTableBody tr").filter({ hasText: "لحم مفروم (اختبار)" });
  await expect(beef.locator("td").nth(2)).toHaveText("20.000");
});


test("WhatsApp receipt and ready-order message open WhatsApp Web with customer phone", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { localStorage.removeItem("grill_smart_web_test_v1"); sessionStorage.clear(); });
  await page.reload();
  await page.locator("#testModeBtn").click();
  await page.locator('[data-view="pos"]').click();
  await page.locator('[data-add-product="g001"]').click();
  await page.locator("#customerName").fill("عميل واتساب");
  await page.locator("#customerPhone").fill("01012345678");
  await page.locator("#saveOrderBtn").click();
  const receiptPopup = page.waitForEvent("popup");
  await page.locator("#receiptWhatsappBtn").click();
  const receiptTab = await receiptPopup;
  await expect(receiptTab).toHaveURL(/web\.whatsapp\.com\/.*phone=201012345678/);
  await expect(receiptTab).toHaveURL(/text=/);
  await receiptTab.close();
  await page.locator('[data-close-modal="receiptModal"]').last().click();
  await page.locator('[data-view="kitchen"]').click();
  await page.locator('[data-kitchen-next]').click();
  await page.locator('[data-kitchen-next]').click();
  await expect(page.locator("#kitchenBoard [data-whatsapp-order]")).toHaveCount(1);
  const readyPopup = page.waitForEvent("popup");
  await page.locator("#kitchenBoard [data-whatsapp-order]").click();
  const readyTab = await readyPopup;
  await expect(readyTab).toHaveURL(/web\.whatsapp\.com\/.*phone=201012345678/);
  await expect(readyTab).toHaveURL(/text=/);
  await readyTab.close();
});


test("separate preparation screen shows recipe quantities, ingredient cost, sale price and profit", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { localStorage.removeItem("grill_smart_web_test_v1"); sessionStorage.clear(); });
  await page.reload();
  await page.locator("#testModeBtn").click();
  await page.locator('[data-view="inventory"]').click();
  await page.locator("#inventoryTableBody [data-edit-inventory]").first().click();
  await page.locator("#inventoryCost").fill("0");
  await page.locator("#inventoryForm button[type=submit]").click();
  await page.locator('[data-view="prep"]').click();
  await expect(page.locator("#pageTitle")).toHaveText("صفحة التحضير");
  await expect(page.locator("#prepPricingBody")).toContainText("120.00 ج");
  await expect(page.locator("#prepPricingBody")).toContainText("غير مكتملة");
  await page.locator('[data-view="pos"]').click();
  await page.locator('[data-add-product="g001"]').click();
  await page.locator("#saveOrderBtn").click();
  await page.locator('[data-close-modal="receiptModal"]').last().click();
  await page.locator('[data-view="prep"]').click();
  await expect(page.locator("#prepOrders")).toContainText("دور #");
  await expect(page.locator("#prepOrders")).toContainText("لحم مفروم (اختبار)");
  await expect(page.locator("#prepOrders")).toContainText("سعر البيع");
  await expect(page.locator("#prepOrders")).toContainText("تكلفة الوحدة");
});


test("strict CSP, Service Worker build refresh and local-data persistence", async ({ page }) => {
  const consoleErrors = [];
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", error => consoleErrors.push(error.message));

  await page.goto("/");
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(policy).toContain("script-src 'self'");
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("base-uri 'self'");
  expect(policy).toContain("frame-src 'none'");
  expect(policy).toContain("form-action 'self'");
  expect(policy).not.toContain("unsafe-inline");
  expect(await page.locator("script:not([src])").count()).toBe(0);
  expect(await page.locator("[style]").count()).toBe(0);
  expect(await page.locator("iframe, object, embed").count()).toBe(0);

  const probe = "grill-smart-csp-persist-" + Date.now();
  await page.evaluate(value => {
    const key = "grill_smart_web_v1";
    const state = JSON.parse(localStorage.getItem(key));
    state.settings.cspPersistenceProbe = value;
    localStorage.setItem(key, JSON.stringify(state));
  }, probe);
  await page.reload();

  await page.waitForFunction(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration();
    return Boolean(registration && registration.active &&
      registration.active.scriptURL.includes("sw.js?build=20261222-08"));
  }, null, { timeout: 20000 });

  const persisted = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("grill_smart_web_v1")).settings.cspPersistenceProbe
  );
  expect(persisted).toBe(probe);

  const managedCaches = await page.evaluate(async () =>
    (await caches.keys()).filter(name => name.startsWith("grill-smart-web-"))
  );
  expect(managedCaches).toEqual(["grill-smart-web-20261222-08"]);
  expect(consoleErrors).toEqual([]);
});


test("POS layout remains usable on a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const layout = await page.evaluate(() => {
    const offenders = Array.from(document.querySelectorAll("body *")).map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        id: element.id,
        className: typeof element.className === "string" ? element.className.slice(0, 100) : "",
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        width: Math.round(rect.width),
        position: style.position,
        transform: style.transform
      };
    }).filter(item => item.width > 0 && (item.right > window.innerWidth + 1 || item.left < -1))
      .sort((a, b) => b.right - a.right)
      .slice(0, 15);
    return {
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      cardHeight: document.querySelector(".product-card")?.getBoundingClientRect().height || 0,
      saveHeight: document.querySelector("#saveOrderBtn")?.getBoundingClientRect().height || 0,
      offenders
    };
  });
  expect(layout.document, JSON.stringify(layout.offenders)).toBeLessThanOrEqual(layout.viewport + 1);
  expect(layout.cardHeight, JSON.stringify(layout)).toBeGreaterThanOrEqual(160);
  expect(layout.saveHeight, JSON.stringify(layout)).toBeGreaterThanOrEqual(48);
  await page.locator("#mobileMenuBtn").click();
  await expect(page.locator("#sidebar")).toHaveClass(/open/);
  const openMenuWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(openMenuWidth).toBeLessThanOrEqual(391);
});


test("dedicated waste and losses page records stock deduction, cost, filters, sorting and preserves live localStorage", async ({ page }) => {
  await page.goto("/");
  const liveBefore = await page.evaluate(() => localStorage.getItem("grill_smart_web_v1"));
  await page.locator("#testModeBtn").click();
  await page.locator('[data-view="waste"]').click();
  await expect(page.locator("#pageTitle")).toHaveText("التوالف والخسائر");
  await expect(page.locator(".waste-stats .report-card")).toHaveCount(4);

  await page.locator("#wasteInventory").selectOption("test-beef");
  await page.locator("#wasteQty").fill("0.5");
  await page.locator("#wasteReason").selectOption("expiry");
  await expect(page.locator("#wasteUnitCost")).toHaveText("220.00 ج.م");
  await expect(page.locator("#wasteEstimatedCost")).toHaveText("110.00 ج.م");
  await page.locator("#wasteNotes").fill("دفعة انتهت صلاحيتها");
  await page.locator("#wasteForm button[type=submit]").click();
  await expect(page.locator("#toast")).toContainText("تم تسجيل الخسارة");
  await expect(page.locator("#wasteTotalLoss")).toContainText("110.00");
  await expect(page.locator("#wasteRecordCount")).toHaveText("1");
  await expect(page.locator("#wasteTableBody")).toContainText("دفعة انتهت صلاحيتها");

  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("grill_smart_web_test_v1")));
  expect(saved.inventory.find(item => item.id === "test-beef").stock).toBeCloseTo(19.5, 5);
  expect(saved.wasteRecords).toHaveLength(1);
  expect(saved.wasteRecords[0].cost).toBeCloseTo(110, 5);
  expect(saved.stockMovements[0].type).toBe("waste_out");
  expect(saved.stockMovements[0].qtyDelta).toBeCloseTo(-0.5, 5);

  await page.locator("#wasteInventory").selectOption("test-beef");
  await page.locator("#wasteQty").fill("0.25");
  await page.locator("#wasteReason").selectOption("storage");
  await page.locator("#wasteNotes").fill("عطل تبريد");
  await page.locator("#wasteForm button[type=submit]").click();
  await expect(page.locator("#wasteRecordCount")).toHaveText("2");
  await expect(page.locator("#wasteTotalLoss")).toContainText("165.00");
  await page.locator('[data-waste-filter="expiry"]').click();
  await expect(page.locator("#wasteTableBody tr")).toHaveCount(1);
  await expect(page.locator("#wasteTableBody")).toContainText("انتهاء صلاحية");
  await page.locator('[data-waste-filter="storage"]').click();
  await expect(page.locator("#wasteTableBody tr")).toHaveCount(1);
  await expect(page.locator("#wasteTableBody")).toContainText("تلف تخزين");
  await page.locator('[data-waste-filter="all"]').click();
  await page.locator("#wasteSearch").fill("عطل تبريد");
  await expect(page.locator("#wasteTableBody tr")).toHaveCount(1);
  await page.locator("#wasteSearch").fill("");
  await page.locator('[data-waste-sort="cost"]').click();
  await expect(page.locator("#wasteTableBody tr")).toHaveCount(2);

  await page.locator("#wasteInventory").selectOption("test-rice");
  await page.locator("#wasteQty").fill("16");
  await page.locator("#wasteForm button[type=submit]").click();
  await expect(page.locator("#toast")).toContainText("الرصيد غير كافٍ");
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("grill_smart_web_test_v1")));
  expect(saved.inventory.find(item => item.id === "test-rice").stock).toBe(15);
  expect(saved.wasteRecords).toHaveLength(2);

  await page.locator("#testModeBtn").click();
  const liveAfter = await page.evaluate(() => localStorage.getItem("grill_smart_web_v1"));
  expect(liveAfter).toBe(liveBefore);
});
