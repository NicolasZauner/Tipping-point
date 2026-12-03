# One big check: Tipping Point v1.0

Everything from the week that still needs a person, in the order I'd do it. About 2 hours in
total; parts A to C are the ones that matter most (about 75 minutes). Open the app in claude.ai
(the AI parts only work there) on a laptop.

Tick as you go. Anything that looks wrong: note the screen, what you saw and what you expected,
and send me the list in one message.

## A. The forecast itself (30 min)

The numbers everything else rests on. The model is frozen; you approved the golden numbers on
2 Dec without a full audit.

- [ ] **Base 2030 BEV shares make sense to you as an automotive person**: Germany 36%, France 41%,
      Spain 15%, Italy 14%, Netherlands 44%, Belgium 66% (Overview, play 2018 to 2035).
- [ ] **Belgium (flag C1)**: 66% in 2030, 83% in 2034. Company-car rules drive it. Keep, or do you
      want it toned down in v1.1?
- [ ] **Netherlands (C2)**: BEV flat around 43% to 2030 while plug-in hybrids climb to 29%. Is that
      believable, or a reason to doubt the Dutch inputs?
- [ ] **Plug-in hybrids (C8)**: they keep growing in Germany (11% to 17%) against every outside
      forecast. Parked for v1.1 (year-by-year company-car rules). OK to show v1.0 with this flag?
- [ ] **Grant dips (C3)**: France dips in 2027 and Germany in 2030 as announced grants end. You said
      these are fine; glance once on the Market screen.
- [ ] **Outside view** (Market screen, Germany): we're close to BloombergNEF on BEV + PHEV and well
      below the carmakers' own 60% BEV. Are you comfortable defending that gap?
- [ ] **Backtest** screen: the 2024 bonus cliff (predicted 14.2% against 13.5% actual) and the
      2026 out-of-sample miss (Germany 23% predicted against 28% actual). Is this the story you want
      to tell about the model's accuracy?
- [ ] **Scenarios** (scenario picker): S2 to S6 move the way their names suggest. S5 is now the
      Commission's Automotive Package (proposal, not law), with 60% compliance strength as my
      assumption (C9).

## B. The AI parts, live (30 min, about 80 calls on your plan)

None of these has been run against real Claude yet; everything so far ran against a test double.

- [ ] **AI quality page**: press "Run all sets" (about 65 calls, a few minutes). Expect something
      below target. Send me the screen; I fix prompts, not tests.
- [ ] **Copilot** (Ctrl J): ask two questions of your own. Check that the drafted changes are what
      you meant before confirming, and that the answer's numbers show "Numbers match the data".
- [ ] **Policy reader**: paste one real programme text (e.g. Spain's Plan Auto+ page). Do the
      amount, dates and price cap come out right, and do the highlighted quotes help?
- [ ] **Explain** on two charts and **Write brief** for Germany: would you show these to a
      planner? Mark a few Explain answers Yes/No on the AI quality page if you have a minute.

## C. Show-and-tell (15 min)

- [ ] **Tour** (top bar): run all nine steps once. Does the order tell your story in three minutes?
- [ ] **Presenter mode** (screen icon next to Tour) on the projector or a big screen.
- [ ] **About** page: the credits line ("inspired by models I built in consulting", thanks to
      Maurice Graessner and unnamed experts) and the limits paragraph read the way you want.
- [ ] Switch to **Deutsch** on two screens and skim for anything awkward.

## D. Things only you can do (15 min)

- [ ] **Share the artifact** (it's private): Share menu in claude.ai, then send the expert messages
      from `Tipping_Point_Test_Kit.md` (German and Spanish, five tasks, 30 to 40 minutes each).
- [ ] **EAFO/VUB email** about newer consumer data: still unsent (draft from 1 Dec).
- [ ] **The v1.0 git tag** couldn't be pushed from my workspace (network policy refused tag
      pushes). The commits are on GitHub. Either run `git tag v1.0 && git push origin v1.0` locally,
      or create the release in GitHub's web page from the latest commit. Note the repository moved
      to `NicolasZauner/Tipping-point`.

## E. Background reading, if you want depth (30 min, optional)

- `Tipping_Point_Model_Assumptions.md`: every assumption and the flags C1 to C9.
- `Tipping_Point_Data_Report.md`: open doubts D1 to D19 (mild hybrids in ACEA's hybrid figures,
  income-tested German grant, rough Belgian taxes, newer consumer data as a to-do).
- `Tipping_Point_Calibration_Results.md`: parameters, recovery test, backtest by market.
- `Tipping_Point_AI_Contracts.md`: what each AI feature may and may not do, and how it's checked.
- `Tipping_Point_Release_Notes_v1.0.md`: what's in v1.0 and what waits for v1.1.

## Decided this week (no action, for reference)

- Golden numbers approved 2 Dec (without full audit; Belgium and the Netherlands flagged).
- Compliance pricing in the base under current law; Automotive Package as S5.
- Grant pull-forward dips stay. Model frozen after the PHEV diagnosis.
- No Statista; 2023 consumer data kept, newer data a v1.1 to-do.
- Cut from the build: assumption critic (A2), forecast file mapper (A5), Monte Carlo ranges.
- The policy reader's six per-market eval texts are paraphrased, not real excerpts (v1.1).
- Full-year 2026 registrations arrive late January 2027: swap in and recalibrate as v1.1.
