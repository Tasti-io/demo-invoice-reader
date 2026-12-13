/**
 * The smoke test: the page loads, the sample reads end to end through the real API
 * function, a refused upload comes back as the sample with a notice, and the controls
 * work in both themes and at phone width. No key, no network beyond localhost.
 */
import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.MEDIA), "media capture run");

test("the sample invoice reads end to end", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("price per kilo");
  await expect(page.getByText("Nothing is kept", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Try the sample invoice" }).click();
  const results = page.getByTestId("results");
  await expect(results).toBeVisible();
  await expect(results).toHaveAttribute("data-source", "prepared");

  const priced = page.getByTestId("priced");
  await expect(priced.locator("tbody tr")).toHaveCount(8);
  const mozz = priced.getByRole("row").filter({ hasText: "MOZZ SHRD WHL MLK" });
  await expect(mozz).toContainText("$9.45/kg");
  await expect(mozz).toContainText("50 kg on this line");
  await expect(priced.getByRole("row").filter({ hasText: "OIL CANOLA" })).toContainText("$2.18/L");
  await expect(priced.getByRole("row").filter({ hasText: "AVOCADO" })).toContainText("/each");

  const aside = page.getByTestId("aside");
  await expect(aside.getByRole("listitem")).toHaveCount(2);
  await expect(aside).toContainText("No pack size printed, so there is nothing to divide by");
  await expect(aside).toContainText('Pack "banana box" does not say how much is in it');

  await expect(page.getByTestId("reconcile-status")).toHaveText("Reconciled to the cent");
});

test("per lb converts weight lines and leaves the rest", async ({ page }) => {
  await page.goto("/#sample");
  const priced = page.getByTestId("priced");
  await expect(priced).toBeVisible();
  await page.getByRole("button", { name: "per lb" }).click();
  await expect(page.getByRole("button", { name: "per lb" })).toHaveAttribute("aria-pressed", "true");
  await expect(priced.getByRole("row").filter({ hasText: "MOZZ SHRD WHL MLK" })).toContainText("$4.29/lb");
  await expect(priced.getByRole("row").filter({ hasText: "OIL CANOLA" })).toContainText("$2.18/L");
});

test("a file that is not an invoice comes back as the sample, with the reason", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "notes.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("this is a text file wearing a .pdf name"),
  });
  const results = page.getByTestId("results");
  await expect(results).toHaveAttribute("data-source", "prepared");
  await expect(page.getByRole("status").filter({ hasText: "not yours" })).toContainText(
    "That does not look like a PDF or a photo, so it was not read",
  );
});

test("with live reads off, a real PDF is not sent anywhere and the page says so", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "invoice.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7\n1 0 obj <</Type /Page>>\n"),
  });
  await expect(page.getByRole("status").filter({ hasText: "not yours" })).toContainText(
    "Live reading is off right now, so your file was not read",
  );
});

test("the theme toggle switches and remembers", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("how it works and the footer frame the tool", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /One model call/ })).toBeAttached();
  await expect(page.getByRole("listitem").filter({ hasText: "Transcribe" }).first()).toBeAttached();
  await expect(page.getByText("Harbour & Co is invented. The machinery is not.", { exact: false })).toBeAttached();
  await expect(page.getByRole("link", { name: "All demos" }).first()).toHaveAttribute("href", "https://demo.tasti.io");
});

test("nothing overflows sideways", async ({ page }) => {
  await page.goto("/#sample");
  await expect(page.getByTestId("priced")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
