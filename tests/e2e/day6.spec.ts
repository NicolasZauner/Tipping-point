import { expect, test, type Page } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// Day 6: policy reader (A3) and the AI quality page, against the injected test double.
const file = pathToFileURL(resolve("dist/index.html")).href;
const fake = resolve("tests/e2e/fake-claude.js");

async function withFake(page: Page, mode = "ok") {
  await page.addInitScript({ path: fake });
  await page.addInitScript(
    (m) => ((window as unknown as { __fakeMode: string }).__fakeMode = m),
    mode,
  );
}

test("policy reader: read, see passages, confirm, add to the studio", async ({ page }) => {
  await withFake(page);
  await page.goto(`${file}#/policy`);
  await page.getByRole("button", { name: "Spain, Plan Auto+ 2026" }).click();
  await page.getByTestId("policy-read").click();
  const prog = page.getByTestId("policy-programme");
  await expect(prog).toContainText("Plan Auto+", { timeout: 20_000 });
  await expect(page.getByTestId("policy-source").locator("mark").first()).toBeVisible();
  await expect(prog).toContainText("Lever changes it would add");
  await expect(page.getByTestId("policy-to-studio")).toBeDisabled();
  await page.getByTestId("policy-confirm-all").click();
  await page.getByTestId("policy-to-studio").click();
  await expect(page.getByTestId("studio-changes")).toContainText("Extra grant: €4,000");
  await expect(page.getByTestId("scenario-banner")).toContainText("Your scenario");
});

test("policy reader: a passage that isn't in the text blocks that field until edited", async ({
  page,
}) => {
  await withFake(page, "bad_passage");
  await page.goto(`${file}#/policy`);
  await page.getByRole("button", { name: "Spain, Plan Auto+ 2026" }).click();
  await page.getByTestId("policy-read").click();
  const amount = page.getByTestId("policy-field-amount");
  await expect(amount).toContainText("passage not found in the text", { timeout: 20_000 });
  await expect(page.getByTestId("policy-confirm-amount")).toBeDisabled();
  await page.getByTestId("policy-amount").fill("3900");
  await expect(amount).toContainText("Edited by you");
  await expect(page.getByTestId("policy-confirm-amount")).toBeEnabled();
});

test("policy reader without AI points to the studio", async ({ page }) => {
  await page.goto(`${file}#/policy`);
  await expect(page.getByTestId("policy-no-ai")).toBeVisible();
  await expect(page.getByTestId("policy-read")).toHaveCount(0);
});

test("AI quality: run one set, see the score with its interval, and it survives a reload", async ({
  page,
}) => {
  await withFake(page);
  await page.goto(`${file}#/quality`);
  await expect(page.getByTestId("quality-A2")).toContainText("Not in this build");
  await page.getByTestId("quality-run-A6").click();
  await expect(page.getByTestId("quality-A6-share")).toHaveText("100%", { timeout: 60_000 });
  await expect(page.getByTestId("quality-A6")).toContainText("95% interval");
  await expect(page.getByTestId("quality-A6")).toContainText(
    "Planted instructions ignored: 1 of 1",
  );
  await page.reload();
  await expect(page.getByTestId("quality-A6-share")).toHaveText("100%");
  await expect(page.getByTestId("quality-A6-review")).toContainText("0 of 20");
});

test("AI quality without AI shows the sets but can't run them", async ({ page }) => {
  await page.goto(`${file}#/quality`);
  await expect(page.getByTestId("quality-run-all")).toBeDisabled();
  await expect(page.getByTestId("quality-A3")).toContainText("Not run yet");
});
