# Tipping Point v1.0 (3 Dec 2026)

Forecast of new-car registrations by powertrain (BEV, PHEV, full hybrid, ICE) in Germany, France,
Spain, Italy, the Netherlands and Belgium to 2040, for an OEM market planner. One HTML file: the
claude.ai artifact and an offline copy.

## What's in it

- **Model**: TCO ratio against petrol per class, buyer type and year; five adopter groups from the
  EAFO 2023 survey; partial adjustment with imitation; pull-forward before announced grant ends;
  carmakers' CO2 compliance pricing pooled across the six markets; Euro 6e-bis PHEV factors.
  24 parameters fitted on 2019-2026 (2026 provisional, ACEA January to October).
- **Screens**: overview map, market view with the outside view, tipping point, scenario studio
  with Shapley attribution, policy reader, TCO lab, adopter groups, backtest, segment mapper,
  pipeline checks, AI quality, About. English and German; light and dark; phone to desktop.
- **AI** (inside claude.ai): scenario copilot (A1), policy reader (A3), segment mapper (A4),
  explain this chart (A6), market brief (A7). AI drafts, the model computes, a person confirms;
  every number in AI text is checked against the model.
- **Show-and-tell**: a three-minute guided tour, presenter mode, command palette (Ctrl or Cmd + K).

## Checked

256 unit, property and golden tests, 101 browser tests on desktop and phone (with and without
AI, through a test double), accessibility (axe) in light and dark on every screen, pre-publish
check for names that must not appear. Backtest: mean error 3.3 points against 3.6 for carrying
last year forward; 3.0 against 4.0 on origins from 2023.

## Known limits (flags C1 to C9 in docs/model-assumptions.md)

Belgium runs hot; plug-in hybrids keep growing in Germany and Belgium (company-car rules don't vary
by year); the adopter groups rest on a 2023 survey; compliance pricing doesn't look ahead; the
policy reader's eval texts are paraphrased; A2 (assumption critic) and A5 (forecast file mapper)
are not in this build. The AI evals haven't been run live yet.

## Next (v1.1)

Full-year 2026 registrations (late January 2027) and a recalibration; year-by-year company-car
rules; real policy excerpts in the A3 eval set; newer consumer data if EAFO/VUB can share it.
