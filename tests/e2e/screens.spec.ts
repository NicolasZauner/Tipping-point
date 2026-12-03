import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// Day 4 screens on the real model: offline copy (main-thread fallback) and served (worker).
const file = pathToFileURL(resolve("dist/index.html")).href;
const served = "http://localhost:4173/index.html";

const noErrors = (page: import("@playwright/test").Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  // The preview server has no favicon; its 404 is the only network error allowed.
  page.on(
    "console",
    (m) =>
      m.type() === "error" &&
      !m.text().startsWith("Failed to load resource") &&
      errors.push(m.text()),
  );
  return errors;
};

test("overview shows six market tiles and the year slider moves the map", async ({ page }) => {
  const errors = noErrors(page);
  await page.goto(`${file}#/overview`);
  for (const m of ["DE", "FR", "ES", "IT", "NL", "BE"])
    await expect(page.getByTestId(`tile-${m}`)).toBeVisible({ timeout: 20_000 });
  const slider = page.getByRole("slider", { name: /Year/ });
  await slider.fill("2020");
  await expect(page.getByRole("heading", { name: "BEV share of new cars, 2020" })).toBeVisible();
  // Germany 2020 is observed history: 6.7% BEV (ACEA), shown rounded.
  await expect(page.getByTestId("tile-DE")).toContainText("7%");
  await page.getByTestId("tile-ES").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Spain: sales by powertrain" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("market screen: KPIs, tabs, table view and a scenario switch", async ({ page }) => {
  const errors = noErrors(page);
  await page.goto(`${served}#/market`);
  await expect(page.getByTestId("market-kpis")).toContainText("28.2%", { timeout: 20_000 });
  const before = await page.getByTestId("kpi-bev2030").innerText();
  await page.locator("#scenario-select").selectOption("S4");
  await expect(page.getByTestId("scenario-banner")).toContainText("China price war");
  await expect(page.getByTestId("kpi-bev2030")).toContainText("base:", { timeout: 20_000 });
  expect(await page.getByTestId("kpi-bev2030").innerText()).not.toEqual(before);
  await page.getByRole("tab", { name: "CO2" }).click();
  await page.getByTestId("chart-co2").getByRole("button", { name: "Table" }).click();
  await expect(page.getByTestId("chart-co2").getByRole("table")).toContainText("2030");
  // Keyboard: the chart answers arrow keys with a tooltip.
  await page.getByRole("tab", { name: "Shares" }).click();
  const chart = page.getByTestId("chart-shares").getByRole("img");
  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("chart-shares")).toContainText("2033");
  expect(errors).toEqual([]);
});

test("market screen shows the outside view with sources, per market", async ({ page }) => {
  const errors = noErrors(page);
  await page.goto(`${served}#/market`);
  const view = page.getByTestId("outside-view");
  await expect(view).toContainText("Outside view: 2030", { timeout: 20_000 });
  await expect(page.getByTestId("outside-bnef-de")).toContainText("58%");
  await expect(page.getByTestId("outside-now-de")).toContainText("60%");
  await expect(page.getByTestId("outside-te-eu")).toContainText("45% to 60%");
  await expect(view.getByRole("link", { name: "Transport & Environment" }).first()).toHaveAttribute(
    "href",
    /transportenvironment\.org/,
  );
  await page.getByTestId("market-picker").getByRole("radio", { name: "Italy" }).click();
  await expect(view).toContainText("None of these sources publishes a 2030 figure for Italy");
  await expect(page.getByTestId("outside-bnef-de")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("TCO lab recomputes when class and buyer change", async ({ page }) => {
  const errors = noErrors(page);
  await page.goto(`${file}#/tco`);
  const ratio = page.getByTestId("kpi-ratio");
  const a = await ratio.innerText();
  await page.getByTestId("buyer-picker").getByRole("radio", { name: "Company car" }).click();
  await expect(ratio).not.toHaveText(a);
  await page.getByTestId("class-picker").getByRole("radio", { name: "Small" }).click();
  await page.getByTestId("chart-tco").getByRole("button", { name: "Table" }).click();
  await expect(page.getByTestId("chart-tco").getByRole("table")).toContainText("Purchase price");
  expect(errors).toEqual([]);
});

test("adopter groups say plainly that the survey is from 2023", async ({ page }) => {
  await page.goto(`${file}#/segments`);
  await expect(page.getByTestId("survey-vintage")).toContainText("Survey data from 2023");
  await expect(page.getByTestId("survey-vintage")).toContainText("EAFO Consumer Monitor 2023");
});

for (const route of [
  "overview",
  "market",
  "tipping",
  "studio",
  "policy",
  "quality",
  "about",
  "tco",
  "segments",
])
  for (const scheme of ["light", "dark"] as const)
    test(`no serious accessibility findings on ${route} (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`${file}#/${route}`);
      await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 20_000 });
      await page.waitForTimeout(500);
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
