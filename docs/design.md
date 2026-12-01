# Design system and screens (day 4, TP P13)

## Look

Monochrome zinc surfaces, one accent, Inter for text and JetBrains Mono for every share, ratio,
year and euro (plan, "Screens and interactions"). Light and dark follow the system; the theme
button cycles system, light, dark and remembers the choice in browser storage (guarded).

Accent: violet (`#6d28d9` light, `#a78bfa` dark). Picked on day 4 because the powertrain series
already use amber, blue and teal, and the accent must never look like a series. Alternatives for
Nico: rose (`#be123c` / `#fb7185`) or slate (`#334155` / `#cbd5e1`); swapping is one token in
`src/styles.css`.

## Powertrain colours

Fixed across every chart, defined as tokens (`--pt-*`):

| Powertrain  | Light     | Dark      |
| ----------- | --------- | --------- |
| Combustion  | `#a1a1aa` | `#71717a` |
| Full hybrid | `#f2a600` | `#d28e05` |
| Plug-in     | `#257de0` | `#338ced` |
| BEV         | `#00b894` | `#00a888` |

The three coloured hues pass the dataviz validator in both modes (adjacent CVD ΔE 22.2 light,
18.3 dark; normal-vision ΔE ≥ 19.4; dark contrast ≥ 3:1 on `#18181b`). Amber and teal sit below
3:1 on white, so every chart labels series directly at the right edge and has a table view (the
validator's relief rule). Combustion is a neutral grey on purpose: it is the incumbent the other
three are measured against.

The map uses a single-hue BEV ramp (seven steps, `#bdeee2` to `#004d3f`) with the value printed
on every country, so colour never carries the number alone.

## Chart rules

- One `TimeChart` for every year axis: stacked areas and lines, history solid, forecast on a
  light tint with "Observed | Forecast" labels, a crosshair that snaps to the nearest year on
  pointer or arrow keys, one tooltip listing every series, direct labels where a band has room.
- Every chart sits in a `ChartFrame` with a title, subtitle, legend and a chart/table switch; the
  table holds every value the chart shows.
- Headline charts stop at 2034. From 2035 current law allows only zero-emission cars, so the step
  to 100% BEV is law, not demand; the overview says so when the slider reaches 2035, and the
  cars-in-use chart runs to 2040 with the rule marked.
- No dual axes. Text wears text tokens; the swatch beside it carries identity.
- Charts keep a 560 px minimum and scroll inside their frame on a phone; the page never scrolls
  sideways (tested in the e2e suite at 400 px).

## Screens built on day 4

| Screen         | What it shows                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Overview       | Map of the six markets by BEV share, year slider with play (2018 to 2035), a tile per market: BEV share, cost parity per buyer, CO2.  |
| Market         | KPIs; shares, volumes, cars in use with the AFIR charging need, new-car CO2 against the EU targets; the base edge in other scenarios. |
| TCO lab        | Cost by component and powertrain for one market, class, buyer and year; the cost ratio over time with the parity year.                |
| Adopter groups | Group sizes with intervals for all six markets, a banner that the survey is from 2023, the question, the mapping, the thresholds.     |

The segment mapper and pipeline checks stay as they were. Every forecast comes from one call,
`forecast(inputs, scenario)` in `src/model/forecast.ts`, run in the web worker when the frame
allows and on the main thread otherwise (the offline copy), and cached per scenario.

## Deferred

- The tipping-point view (five curves and a draggable ratio line) and the scenario studio: day 5
  with the copilot, which needs the same lever plumbing.
- Uncertainty bands: replaced by scenario comparison (the base edge on the market chart) under
  the cuts agreed on 1 Dec.
- Number passports on hover: the TCO lab lists where its inputs come from; per-number hover
  arrives with the data and sources screen.
