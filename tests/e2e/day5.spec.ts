import { expect, test, type Page } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// Day 5: tipping point, scenario studio, copilot (A1), explain (A6) and brief (A7). AI runs
// against the injected test double; without it, every AI control must disappear or fall back.
const file = pathToFileURL(resolve("dist/index.html")).href;
const fake = resolve("tests/e2e/fake-claude.js");

async function withFake(page: Page, mode = "ok") {
  await page.addInitScript({ path: fake });
  await page.addInitScript(
    (m) => ((window as unknown as { __fakeMode: string }).__fakeMode = m),
    mode,
  );
}

test("tipping point: the line moves with the year and can be dragged by keyboard", async ({
  page,
}) => {
  await page.goto(`${file}#/tipping`);
  const ratio = page.getByTestId("tip-ratio");
  await expect(ratio).toContainText(/\d\.\d\d/, { timeout: 20_000 });
  const switching = page.getByTestId("tip-switch");
  const before = await switching.textContent();
  await page.getByTestId("tip-handle").focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  await expect(switching).toContainText("What if");
  expect(await switching.textContent()).not.toEqual(before);
  await page.getByTestId("tip-reset").click();
  await expect(switching).not.toContainText("What if");
  await page.getByTestId("tip-year").fill("2034");
  await expect(page.getByRole("heading", { name: "Who tips in 2034" })).toBeVisible();
  await expect(page.getByTestId("tip-group-innovators")).toBeVisible();
});

test("studio: add a change, read the result and its attribution, use it everywhere", async ({
  page,
}) => {
  await page.goto(`${file}#/studio`);
  await page.getByTestId("add-submit").click();
  await expect(page.getByTestId("studio-changes")).toContainText("Extra grant: €3,000");
  await expect(page.getByTestId("studio-table")).toContainText("Germany", { timeout: 30_000 });
  await expect(page.getByTestId("studio-attr-summary")).toContainText("in all, from", {
    timeout: 30_000,
  });
  await page.getByTestId("studio-use").click();
  await expect(page.getByTestId("scenario-banner")).toContainText("Your scenario");
  await expect(page.getByTestId("market-kpis")).toBeVisible({ timeout: 30_000 });
});

test("without AI, copilot and explain are hidden and the brief uses the template", async ({
  page,
}) => {
  await page.goto(`${file}#/market`);
  await expect(page.getByTestId("market-kpis")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("copilot-open")).toHaveCount(0);
  await expect(page.getByTestId("explain")).toHaveCount(0);
  await page.getByTestId("brief-open").click();
  await expect(page.getByTestId("brief-body")).toContainText("What moves the market", {
    timeout: 20_000,
  });
  await expect(page.getByTestId("guard-ok")).toBeVisible();
  await expect(page.getByTestId("brief-download")).toBeEnabled();
});

test("copilot: draft, a bad row struck through, confirm, tool-backed answer, open in studio", async ({
  page,
}) => {
  await withFake(page);
  await page.goto(`${file}#/market`);
  await page.getByTestId("copilot-open").click();
  await page
    .getByTestId("copilot-question")
    .fill("What if BEVs got 15% cheaper from 2028 in Germany?");
  await page.getByTestId("copilot-plan").click();
  const rows = page.getByTestId("copilot-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('unknown lever "warp-drive"');
  await expect(rows.nth(1).getByRole("checkbox")).toBeDisabled();
  await page.getByTestId("copilot-confirm").click();
  const ans = page.getByTestId("copilot-answer");
  await expect(ans).toContainText("Germany's BEV share in 2030 moves from", { timeout: 30_000 });
  await expect(ans.getByTestId("guard-ok")).toBeVisible();
  await expect(ans).toContainText("2 tool calls");
  await page.getByTestId("copilot-studio").click();
  await expect(page.getByTestId("studio-changes")).toContainText("Vehicle price: × 0.85");
});

test("copilot: a number that isn't in the tool results is marked", async ({ page }) => {
  await withFake(page, "bad_numbers");
  await page.goto(`${file}#/overview`);
  await page.getByTestId("copilot-open").click();
  await page.getByTestId("copilot-question").fill("What if BEVs got 15% cheaper?");
  await page.getByTestId("copilot-plan").click();
  await page.getByTestId("copilot-confirm").click();
  await expect(page.getByTestId("copilot-answer").getByTestId("guard-check")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId("guard-escape")).toHaveText("99.9%");
});

test("explain: a chart's Explain button gives a checked reading", async ({ page }) => {
  await withFake(page);
  await page.goto(`${file}#/market`);
  await page.getByTestId("explain").first().click();
  const panel = page.getByTestId("explain-panel");
  await expect(panel).toContainText("The chart shows", { timeout: 20_000 });
  await expect(panel.getByTestId("guard-ok")).toBeVisible();
});

test("brief: Claude's draft downloads; an unmatched number blocks the download", async ({
  page,
}) => {
  await withFake(page, "bad_numbers");
  await page.goto(`${file}#/market`);
  await expect(page.getByTestId("market-kpis")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("brief-open").click();
  await page.getByTestId("brief-write").click();
  await expect(page.getByTestId("brief-body")).toContainText("Headline", { timeout: 20_000 });
  await expect(page.getByTestId("brief-blocked")).toBeVisible();
  await expect(page.getByTestId("brief-download")).toBeDisabled();
  await page.getByRole("button", { name: "Edit" }).click();
  const editor = page.getByTestId("brief-editor");
  await editor.fill((await editor.inputValue()).replace(" Growth is 99.9%.", ""));
  await page.getByTestId("brief-recheck").click();
  await expect(page.getByTestId("brief-download")).toBeEnabled();
});
