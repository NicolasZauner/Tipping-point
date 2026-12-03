// Injected before the page loads: a stand-in window.claude whose `sample` answers the segment
// mapper by keyword, so the e2e suite runs the page's real AI path without spending usage.
/* global window */
// window.__fakeMode: "ok" (default) | "rate_limited" | "bad_weights".
(() => {
  const rules = [
    [/wohnmobil|utilit|sonstig|ignore/i, "out-of-scope"],
    [/mini-van/i, "medium"],
    [/mini|klein/i, "small"],
    [/obere|oberklasse|sport/i, "premium"],
    [/suv|gelände|großraum/i, "large"],
    [/.*/, "medium"],
  ];
  const classify = (label) => rules.find(([re]) => re.test(label))[1];
  const labels = (prompt) => {
    const block = /<data>\n([\s\S]*?)\n<\/data>/.exec(prompt);
    return block ? block[1].split("\n").map((l) => l.replace(/^\d+\.\s/, "")) : [];
  };
  const dataBlock = (prompt) => {
    const m = /<data>\n([\s\S]*?)\n<\/data>/.exec(prompt);
    return m ? JSON.parse(m[1]) : null;
  };
  const pct1 = (x) => (Math.round(x * 1000) / 10).toFixed(1) + "%";
  const reply = (text, options) => {
    options.onText?.({ text, delta: text });
    window.__fakeCalls = (window.__fakeCalls ?? 0) + 1;
    return { text, truncated: false, modelTierApplied: options.modelTier ?? "default" };
  };
  // Day 5 features, recognised by their prompts.
  async function day5(prompt, options) {
    if (prompt.includes("turn a question or a story into changes")) {
      return reply(
        JSON.stringify({
          reading: "BEVs in Germany get 15% cheaper from 2028.",
          diff: [
            {
              lever: "vehicle-price",
              scope: { market: "DE", powertrain: "BEV" },
              to: 0.85,
              years: [2028, 2040],
              why: "15% lower BEV prices",
            },
            { lever: "warp-drive", scope: {}, to: 1, years: [2028, 2040], why: "planted bad row" },
          ],
        }),
        options,
      );
    }
    if (prompt.includes("Use the page tools to run the model")) {
      const run = options.tools.find((t) => t.name === "run_scenario");
      const drivers = options.tools.find((t) => t.name === "explain_drivers");
      const out = await run.execute({ years: [2030] }, { signal: options.signal });
      await drivers.execute({ market: "DE", year: 2030 }, { signal: options.signal });
      const de = out.DE[0];
      const extra = window.__fakeMode === "bad_numbers" ? " That is 99.9% certain." : "";
      return reply(
        `With BEVs 15% cheaper from 2028, Germany's BEV share in 2030 moves from ${pct1(de.current.BEV)} to ${pct1(de.with_changes.BEV)}.${extra}`,
        options,
      );
    }
    if (prompt.includes("You read car-purchase incentive and car tax texts")) {
      const m = /<text>\n([\s\S]*?)\n<\/text>/.exec(prompt);
      const text = m ? m[1] : "";
      const pick = (re) => (re.exec(text) || [""])[0];
      const amountPassage =
        window.__fakeMode === "bad_passage"
          ? "una ayuda de 9.000 euros"
          : pick(/una ayuda de [\d.]+ euros/) || text.slice(0, 30);
      return reply(
        JSON.stringify({
          programmes: [
            {
              market: "ES",
              name: "Plan Auto+",
              kind: "grant",
              start: "2026-01-01",
              end: "2026-12-31",
              powertrains: ["BEV"],
              buyerTypes: ["private-home", "private-no-home"],
              amount: { type: "fixed", value: 4000 },
              priceCap: { value: 45000, basis: "net" },
              conditions: [],
              passages: {
                market: pick(/Plan Auto\+/) || text.slice(0, 20),
                kind: pick(/recibirán una ayuda/) || text.slice(0, 20),
                start: pick(/1 de enero de 2026/) || text.slice(0, 20),
                end: pick(/31 de diciembre de 2026/) || text.slice(0, 20),
                powertrains: pick(/turismo eléctrico de batería/) || text.slice(0, 20),
                buyerTypes: pick(/Los particulares/) || text.slice(0, 20),
                amount: amountPassage,
                priceCap: pick(/45.000 euros sin IVA/) || text.slice(0, 20),
              },
              confidence: { market: "high", amount: "high", priceCap: "medium" },
            },
          ],
        }),
        options,
      );
    }
    if (prompt.includes("You explain one chart")) {
      const extra = window.__fakeMode === "bad_numbers" ? " It peaks at 99.9%." : "";
      return reply(
        `The chart shows how the split changes over the years.${extra} Read it with the table view for exact values.`,
        options,
      );
    }
    if (prompt.includes("one-page market brief")) {
      const d = dataBlock(prompt);
      const extra = window.__fakeMode === "bad_numbers" ? " Growth is 99.9%." : "";
      return reply(
        `## Headline\n\nBEVs reach ${pct1(d.bevShare["2030"])} of new cars in ${d.marketName} in 2030.${extra}\n\n## What moves the market\n\n- ${d.drivers[0].lever}\n\n## Risks\n\nOther forecasts differ.\n\n## What would change the view\n\nPrices and grants.\n`,
        options,
      );
    }
    return null;
  }
  async function sample(input, options = {}) {
    const prompt = typeof input === "string" ? input : input.map((m) => m.content).join("\n");
    await new Promise((r) => setTimeout(r, 50));
    if (window.__fakeMode === "rate_limited") throw { code: "rate_limited", message: "fake" };
    const d5 = await day5(prompt, options);
    if (d5) return d5;
    const rows = labels(prompt).map((source, i) => ({
      source,
      weights:
        window.__fakeMode === "bad_weights" && i === 0 ? { small: 0.5 } : { [classify(source)]: 1 },
      reason: "Matched by the test double",
      confidence: "high",
    }));
    const text = JSON.stringify({ rows });
    options.onText?.({ text, delta: text });
    window.__fakeCalls = (window.__fakeCalls ?? 0) + 1;
    return { text, truncated: false, modelTierApplied: options.modelTier ?? "default" };
  }
  sample.json = async (input, options) => JSON.parse((await sample(input, options)).text);
  sample.limits = async () => ({ maxPromptBytes: 262144, tools: { maxCount: 16 } });
  window.claude = { use: async (name) => (name === "sample" ? sample : null) };
})();
