import { expect, test } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// Day 7: guided tour, presenter mode, command palette, About.
const file = pathToFileURL(resolve("dist/index.html")).href;

test("the tour walks all nine steps, by button and by keyboard, and rings each target", async ({
  page,
}) => {
  await page.goto(`${file}#/overview`);
  await page.getByTestId("tour-start").click();
  const tour = page.getByTestId("tour");
  await expect(tour).toContainText("1 of 9");
  await expect(page.locator('[data-tour="map"]')).toHaveClass(/outline-2/);
  await page.getByTestId("tour-next").click();
  await expect(tour).toContainText("2 of 9");
  await expect(page).toHaveURL(/#\/market/);
  for (let i = 3; i <= 9; i++) {
    await page.keyboard.press("ArrowRight");
    await expect(tour).toContainText(`${i} of 9`);
  }
  await expect(page).toHaveURL(/#\/backtest/);
  await page.keyboard.press("ArrowLeft");
  await expect(tour).toContainText("8 of 9");
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
});

test("presenter mode enlarges type and hides the chrome", async ({ page, isMobile }) => {
  test.skip(isMobile, "presenter mode is for projectors; its button is hidden on phones");
  await page.goto(`${file}#/overview`);
  await page.getByTestId("presenter").click();
  await expect(page.locator("html")).toHaveAttribute("data-presenter", "");
  await expect(page.locator("footer")).toBeHidden();
  await page.getByTestId("presenter").click();
  await expect(page.locator("footer")).toBeVisible();
});

test("the command palette jumps to a market", async ({ page }) => {
  await page.goto(`${file}#/overview`);
  await page.keyboard.press("Control+k");
  await page.getByTestId("palette-input").fill("ital");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/market/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Italy", { timeout: 20_000 });
});

test("About explains the app, credits without naming the firm, and starts the tour", async ({
  page,
}) => {
  await page.goto(`${file}#/about`);
  await expect(page.getByRole("heading", { name: "About Tipping Point" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Inspired by models I built in consulting");
  await expect(page.locator("main")).toContainText("Version 1.0.0");
  await page.getByTestId("about-tour").click();
  await expect(page.getByTestId("tour")).toContainText("1 of 9");
});

test("backtest shows the 2024 bonus cliff and the 2026 out-of-sample test", async ({ page }) => {
  await page.goto(`${file}#/backtest`);
  await expect(page.getByTestId("bt-model")).toContainText("pts");
  const cliff = page.getByTestId("bt-cliff");
  await expect(cliff).toContainText("2024");
  await expect(cliff).toContainText("13.5%");
  await expect(page.getByRole("heading", { name: "2026, out of sample" })).toBeVisible();
});
