/**
 * Captures the README images and the social card from the running app. Real captures
 * only: `npm run media` builds, serves and photographs the sample path.
 * Skipped in the normal e2e run.
 */
import { expect, type Page, test } from "@playwright/test";

test.skip(!process.env.MEDIA, "set MEDIA=1 (npm run media) to capture");
test.describe.configure({ mode: "serial" });

const OUT = "docs/media";

async function openSample(page: Page, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.goto("/#sample");
  await expect(page.getByTestId("priced")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Element captures scroll the page; keep the sticky bar from landing on top of them.
  await page.addStyleTag({ content: ".topbar{position:static !important}" });
  await page.waitForTimeout(400);
}

test("desktop captures", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  for (const theme of ["light", "dark"] as const) {
    await openSample(page, theme);
    // The tool with its results, framed from the hero down.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${OUT}/hero-${theme}.png` });
    await page.locator("#tool").screenshot({ path: `${OUT}/results-${theme}.png` });
  }

  // How it works, light.
  await openSample(page, "light");
  await page.locator("#how").screenshot({ path: `${OUT}/how-it-works-light.png` });

  // The reading state: hold the request so the sheets and scan line are on screen.
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.route("**/api/read", async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue();
  });
  await page.goto("/");
  await page.addStyleTag({ content: ".topbar{position:static !important}" });
  await page.getByRole("button", { name: "Try the sample invoice" }).click();
  await page.waitForTimeout(1400);
  await page.locator("#tool").screenshot({ path: `${OUT}/reading-light.png` });
  await page.unroute("**/api/read");

  // Social card, 1200 x 630.
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "public/og.png" });
});

test("mobile capture", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await openSample(page, "light");
  await page.locator("#tool").screenshot({ path: `${OUT}/mobile-light.png` });
  await openSample(page, "dark");
  await page.locator("#tool").screenshot({ path: `${OUT}/mobile-dark.png` });
});
