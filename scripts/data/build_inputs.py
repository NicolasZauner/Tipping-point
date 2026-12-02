"""Day 1 (TP P6 + P7): every model input for the six markets, each with a passport.

Reads Nico's raw downloads in data-raw/ (gitignored), the curated source files in
src/data/sources/ and the parsed survey in src/data/generated/eafo-2023.json. Writes
src/data/generated/inputs.json (what the model loads) and docs/data/Tipping_Point_Inputs.xlsx
(the workbook Nico scans). Run: python3 -I scripts/data/build_inputs.py

Money is real 2025 euros. Nominal values are deflated with each market's annual HICP.
Every value carries a passport; values that are assumptions say so and carry a note.
Deterministic: same files in, same JSON out.
"""

import json
import statistics
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-raw"
OUT_JSON = ROOT / "src/data/generated/inputs.json"
OUT_XLSX = ROOT / "docs/data/Tipping_Point_Inputs.xlsx"
RETRIEVED = "2026-12-01"
RAW_RETRIEVED = "2026-10-19"  # when Nico downloaded the Eurostat and Oil Bulletin files

MARKETS = ["DE", "FR", "ES", "IT", "NL", "BE"]
NAMES = {"DE": "Germany", "FR": "France", "ES": "Spain", "IT": "Italy", "NL": "Netherlands", "BE": "Belgium"}
CLASSES = ["small", "medium", "large", "premium"]
POWERTRAINS = ["ICE", "FHEV", "PHEV", "BEV"]
YEARS = list(range(2018, 2026))

# ---------------------------------------------------------------- sources

S = {
    "oil": {"title": "Weekly Oil Bulletin, prices with taxes (history file)", "publisher": "European Commission, DG ENER",
            "url": "https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en"},
    "elec": {"title": "Electricity prices for household consumers, bi-annual (nrg_pc_204), band DD, all taxes",
             "publisher": "Eurostat", "url": "https://ec.europa.eu/eurostat/databrowser/view/nrg_pc_204/default/table"},
    "hicp": {"title": "HICP, annual average index, all items (prc_hicp_aind)", "publisher": "Eurostat",
             "url": "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_aind/default/table"},
    "dc": {"title": "Eleport EV charging price report Q1 2026 (median ad hoc DC price by country)", "publisher": "Eleport",
           "url": "https://eleport.com/price-report-2026-q1/"},
    "eafo23": {"title": "EAFO Consumer Monitor 2023, descriptive statistics", "publisher": "VUB-MOBI for the European Commission (DG MOVE)",
               "url": "https://zenodo.org/records/14523769"},
    "acea_tax": {"title": "Electric cars: tax benefits and purchase incentives in the 27 EU member states (2025)", "publisher": "ACEA",
                 "url": "https://www.acea.auto/fact/electric-cars-tax-benefits-and-incentives-2025/"},
    "acea_tax26": {"title": "Electric cars: Tax benefits and incentives (2026)", "publisher": "ACEA",
                   "url": "https://www.acea.auto/files/Electric-cars-–-Tax-benefits-and-incentives-2026.pdf"},
    "acea_fy25": {"title": "New car registrations: +1.8% in 2025; battery-electric 17.4% market share", "publisher": "ACEA",
                  "url": "https://www.acea.auto/pc-registrations/new-car-registrations-1-8-in-2025-battery-electric-17-4-market-share/"},
    "de_grant26": {"title": "Fragen und Antworten zur E-Auto-Förderung", "publisher": "Bundesministerium für Umwelt (BMUKN)",
                   "url": "https://www.bundesumweltministerium.de/foerderung/ueberblick-foerderung/fragen-und-antworten-zur-e-auto-foerderung"},
    "de_bafa": {"title": "Elektromobilität (Umweltbonus, bis 18.12.2023)", "publisher": "BAFA",
                "url": "https://www.bafa.de/DE/Energie/Energieeffizienz/Elektromobilitaet/elektromobilitaet_node.html"},
    "fr_cee": {"title": "Bonus écologique 2026 (coup de pouce véhicules particuliers électriques)", "publisher": "France Carte Grise",
               "url": "https://www.francecartegrise.com/reglementation/bonus-ecologique-2026/"},
    "fr_bonus": {"title": "Prime « coup de pouce Véhicules particuliers électriques » (successor of the bonus écologique)", "publisher": "Service Public",
                 "url": "https://www.service-public.gouv.fr/particuliers/vosdroits/F39188"},
    "fr_malus": {"title": "Malus écologique (taxe sur les émissions de CO2)", "publisher": "service-public.gouv.fr",
                 "url": "https://www.service-public.gouv.fr/particuliers/vosdroits/F35947"},
    "es_auto": {"title": "Plan MOVES 2026: fin del MOVES III y ayudas del Programa Auto+", "publisher": "Movele",
                "url": "https://movele.es/ayudas-vehiculos-electricos-plan-moves"},
    "es_moves": {"title": "Programa MOVES III", "publisher": "IDAE",
                 "url": "https://www.idae.es/ayudas-y-financiacion/para-movilidad-y-vehiculos/programa-moves-iii"},
    "es_iedmt": {"title": "Impuesto especial sobre determinados medios de transporte", "publisher": "Agencia Tributaria",
                 "url": "https://sede.agenciatributaria.gob.es/Sede/impuestos-especiales-medioambientales/impuesto-especial-sobre-determinados-medios-transporte.html"},
    "it_2025": {"title": "Pubblicato il decreto incentivi auto elettriche 2025", "publisher": "InsideEVs Italia",
                "url": "https://insideevs.it/features/771671/decreto-incentivi-auto-elettriche-2025/"},
    "it_ecobonus": {"title": "Ecobonus", "publisher": "Ministero delle Imprese e del Made in Italy",
                    "url": "https://ecobonus.mimit.gov.it/"},
    "nl_bpm": {"title": "BPM: Belasting van Personenauto's en Motorfietsen", "publisher": "ANWB",
               "url": "https://www.anwb.nl/auto/autobelastingen/bpm"},
    "nl_2026": {"title": "Accijns, aanschafbelasting (bpm) en wegenbelasting (mrb) in 2026", "publisher": "AutoRAI",
                "url": "https://autorai.nl/accijns-aanschafbelasting-bpm-en-wegenbelasting-mrb-in-2026/"},
    "be_vlaio": {"title": "Premie voor aankoop van een zero-emissievoertuig (wijzigingen)", "publisher": "VLAIO",
                 "url": "https://www.vlaio.be/nl/subsidies-financiering/subsidiedatabank/wijzigingen/9990"},
    "de_bmwk_2022": {"title": "Funding for electric cars from September 2023 for private individuals and non-profit organisations", "publisher": "BMWK",
                     "url": "https://www.bundeswirtschaftsministerium.de/Redaktion/EN/Pressemitteilungen/2022/08/20220811-funding-for-electric-cars-from-september-2023-for-private-individuals-and-non-profit-organisations.html"},
    "nl_sepp": {"title": "Subsidieregeling Elektrische Personenauto's Particulieren (SEPP)", "publisher": "RVO",
                "url": "https://www.rvo.nl/subsidies-financiering/sepp"},
    "be_fl": {"title": "Verkeersbelasting elektrische auto's hervormd", "publisher": "KBC",
              "url": "https://www.kbc.be/particulieren/nl/thema/mymobility/artikels/verkeersbelasting-elektrisch-autos-hervormd.html"},
    "icct_phev": {"title": "Real-world usage of plug-in hybrid vehicles in Europe: a 2022 update", "publisher": "ICCT",
                  "url": "https://theicct.org/publication/real-world-phev-use-jun22/"},
    "eu_co2": {"title": "Regulation (EU) 2023/851 amending Regulation (EU) 2019/631 (CO2 standards for new cars and vans)",
               "publisher": "EUR-Lex", "url": "https://eur-lex.europa.eu/eli/reg/2023/851/oj"},
    "eu_co2_consol": {"title": "Regulation (EU) 2019/631, consolidated text of 9 July 2025 (incl. Regulation (EU) 2025/1214, 2025-2027 averaging)",
                      "publisher": "EUR-Lex", "url": "https://eur-lex.europa.eu/eli/reg/2019/631/2025-07-09/eng/pdf"},
    "eea_co2": {"title": "CO2 performance of new passenger cars in Europe (indicator)", "publisher": "European Environment Agency",
                "url": "https://www.eea.europa.eu/ims/co2-performance-of-new-passenger"},
    "eu_6ebis": {"title": "Commission Regulation (EU) 2023/443 amending Regulation (EU) 2017/1151 (Euro 6e-bis, PHEV utility factors)",
                 "publisher": "EUR-Lex", "url": "https://eur-lex.europa.eu/eli/reg/2023/443/oj"},
    "oeko_phev": {"title": "Plug-in hybrids 2025: policy brief (utility factor regimes and real-world gap)", "publisher": "Oeko-Institut / Fraunhofer ISI",
                  "url": "https://www.oeko.de/fileadmin/oekodoc/PHEV2025_Policy_Brief_EN_final.pdf"},
    "te_uf": {"title": "Update of PHEV utility factors: analysis", "publisher": "Transport & Environment",
              "url": "https://transportenvironment.org/uploads/files/TE-Anlaysis_-Update-of-PHEV-utility-factors-1.pdf"},
    "ecb_target": {"title": "The ECB's monetary policy strategy statement (2% inflation target)", "publisher": "European Central Bank",
                   "url": "https://www.ecb.europa.eu/home/search/review/html/ecb.strategyreview_monpol_strategy_statement.en.html"},
    "bnef_evo26": {"title": "BNEF forecast: global electric car market to grow by eleven per cent in 2026 (reporting BNEF's Electric Vehicle Outlook 2026)",
                   "publisher": "electrive (BloombergNEF)", "url": "https://www.electrive.com/2026/06/17/bnef-forecast-global-electric-car-market-to-grow-by-eleven-per-cent-in-2026/"},
    "now_cleanroom": {"title": "Cleanroom-Gespräche Pkw 2025: Hochlauf der Elektromobilität aus Sicht der Hersteller (Broschüre, 20.04.2026)",
                      "publisher": "NOW GmbH, Nationale Leitstelle Ladeinfrastruktur, for the Federal Ministry of Transport",
                      "url": "https://nationale-leitstelle.de/wp-content/uploads/2026/04/260420_Broschuere_Cleanroom-Gespraeche.pdf"},
    "te_progress26": {"title": "EV progress report: EV sales and affordability are reaching a tipping point", "publisher": "Transport & Environment",
                      "url": "https://www.transportenvironment.org/articles/ev-progress-report-2026"},
    "anfac25": {"title": "2025 cierra con 1.148.650 ventas de turismos (nota de prensa completa, diciembre 2025)", "publisher": "ANFAC",
                "url": "https://anfac.com/wp-content/uploads/2026/01/Nota-de-Prensa-Completa-Diciembre-2025-1.pdf"},
    "unrae25": {"title": "Mercato Italia dicembre 2025 (comunicato stampa e infografica)", "publisher": "UNRAE",
                "url": "https://unrae.it/files/01%20Comunicato%20Stampa%20UNRAE%20mercato%20Italia%20Dicembre%202025%20e%20infografica_6957f54f33d3b.pdf"},
    "unrae_book25": {"title": "Book UNRAE 2025: analisi del mercato autoveicoli in Italia", "publisher": "UNRAE",
                     "url": "https://www.unrae.it/files/Book_UNRAE_2025_69a1881ec0b09.pdf"},
    "febiac25": {"title": "Communiqué de presse: immatriculations 2025", "publisher": "FEBIAC",
                 "url": "https://www.febiac.be/sites/default/files/media/file/2026-01/Communiqu%C3%A9%20de%20presse%202025%20FR.pdf"},
    "febiac_brands25": {"title": "Immatriculations de voitures neuves par marque, décembre 2025 (cumul)", "publisher": "FEBIAC",
                        "url": "https://febiac.be/sites/default/files/media/file/2026-01/dec25-Car_Mpc_By_Brand_Pers.pdf"},
    "pfa25": {"title": "Dossier de presse marché automobile décembre 2025 (gammes et carrosseries VP)", "publisher": "PFA, via FIEV",
              "url": "https://www.fiev.fr/media/2026/01/Dossier-de-presse-PFA-12-2025.pdf"},
    "aaa_brands25": {"title": "Ventes auto par marque en France en 2025 (table from AAA DATA)", "publisher": "Fiches-auto.fr, citing AAA DATA",
                     "url": "https://www.fiches-auto.fr/articles-auto/nouveautes-automobiles/s-3992-ventes-auto-par-marque-en-france-en-2025-qui-monte-qui-decroche.php"},
    "ja_fr25": {"title": "Les clients particuliers désertent le marché automobile français (20 Aug 2025)", "publisher": "Journal de l'Automobile",
                "url": "https://journalauto.com/data-center/les-clients-particuliers-desertent-le-marche-automobile-francais/"},
    "mic_nl": {"title": "Mobiliteit in Cijfers Auto's 2025-2026 (2024 registrations by owner and segment)", "publisher": "BOVAG and RAI Vereniging",
               "url": "https://lavoie.nl/onewebmedia/MiC%20Auto%2010_10_25%20CLICK%20DEF.pdf"},
    "rdw_brands": {"title": "Personenauto's op kenteken per merk naar registratiedatum (RDW open data)", "publisher": "AlleCijfers.nl, from RDW",
                   "url": "https://allecijfers.nl/nieuws/autoregistraties-per-merk/"},
    "acea_charging": {"title": "Charging ahead: accelerating the roll-out of EU electric vehicle charging infrastructure (April 2024)", "publisher": "ACEA",
                      "url": "https://www.acea.auto/files/Charging_ahead-Accelerating_the_roll-out_of_EU_electric_vehicle_charging_infrastructure.pdf"},
    "de_investbooster": {"title": "Steuerliches Investitionssofortprogramm im Bundesgesetzblatt (BGBl. I 2025 Nr. 161)", "publisher": "KPMG Tax News",
                         "url": "https://kpmg.com/de/de/home/themen/2025/07/stinvsofortpg-bgbl.html"},
    "acea_oct26": {"title": "New car registrations, January-October 2026 (press release, provisional)", "publisher": "ACEA",
                   "url": "https://www.acea.auto/files/Press_release_car_registrations_October_2026.pdf"},
    "kba25": {"title": "Kfz-Zulassungen im Dezember 2025 - Jahresbilanz (KBA press release, republished)", "publisher": "Kraftfahrt-Bundesamt via kfz-auskunft.de",
              "url": "https://www.kfz-auskunft.de/news/32521.html"},
    "behg": {"title": "Brennstoffemissionshandelsgesetz (BEHG), §10 price path", "publisher": "Bundesministerium der Justiz",
             "url": "https://www.gesetze-im-internet.de/behg/__10.html"},
    "own": {"title": "Tipping Point assumption, set by the builder for Nico's review", "publisher": "Tipping Point",
            "url": "https://github.com/NicolasZauner/Tipping-point/blob/main/docs/data-report.md"},
}


def passport(value, unit, source, *, method="data", confidence="high", low=None, high=None, note=None, frm=None,
             retrieved=RETRIEVED):
    """One value with its passport (src/domain/schema.ts)."""
    lo = value if low is None else low
    hi = value if high is None else high
    assert lo <= value <= hi, (value, lo, hi, note)
    p = {"value": round(value, 6), "unit": unit, "method": method, "source": S[source], "retrieved": retrieved,
         "confidence": confidence, "low": round(lo, 6), "high": round(hi, 6)}
    if method == "assumption":
        assert note, "an assumption needs a note"
    if method == "derived":
        assert frm, "a derived value needs inputs"
        p["from"] = frm
    if note:
        p["note"] = note
    return p


def assume(value, unit, note, low, high, confidence="low", source="own"):
    return passport(value, unit, source, method="assumption", confidence=confidence, low=low, high=high, note=note)


# ---------------------------------------------------------------- raw files

def eurostat_rows(name):
    wb = openpyxl.load_workbook(RAW / name, data_only=True)
    return [list(r) for r in wb["Data"].iter_rows(values_only=True)]


def read_hicp():
    rows = eurostat_rows("prc_hicp_aind$defaultview_spreadsheet.xlsx")
    time, out, first = None, {}, True
    for r in rows:
        if not r or r[0] is None:
            continue
        if r[0] == "TIME":
            time = [str(x) for x in r[1:] if x not in (None, "")]
        elif r[0] in NAMES.values() and first:
            vals = [x for x in r[1:] if isinstance(x, (int, float))]
            out[[k for k, v in NAMES.items() if v == r[0]][0]] = dict(zip(time, vals))
        elif r[0] == "Switzerland":
            first = False  # the first block is the index; later blocks are rates
    for m in MARKETS:
        assert all(str(y) in out[m] for y in YEARS), m
    return out


def read_electricity():
    rows = eurostat_rows("nrg_pc_204$defaultview_spreadsheet.xlsx")
    meta, time, out = {}, None, {}
    for r in rows:
        if not r or r[0] is None:
            continue
        k = r[0]
        if k in ("Energy consumption", "Taxes", "Currency"):
            meta[k] = r[2]
        elif k == "TIME":
            time = [x for x in r[1:] if x not in (None, "")]
        elif k in NAMES.values() and meta.get("Currency") == "Euro" and "band DD" in meta.get("Energy consumption", ""):
            vals = [x for x in r[1:] if isinstance(x, (int, float)) or x == ":"]
            code = [c for c, n in NAMES.items() if n == k][0]
            key = "gross" if meta["Taxes"] == "All taxes and levies included" else (
                "net" if meta["Taxes"].startswith("Excluding VAT") else None)
            if key:
                out.setdefault(code, {})[key] = dict(zip(time, vals))
    return out


def read_oil():
    wb = openpyxl.load_workbook(RAW / "Weekly_Oil_Bulletin_Prices_History_maticni_4web.xlsx", read_only=True, data_only=True)
    rows = list(wb["Prices with taxes"].iter_rows(values_only=True))
    hdr = rows[0]
    cols = {}
    for i, h in enumerate(hdr):
        if isinstance(h, str) and h.endswith("_price_with_tax_euro95"):
            cols.setdefault(h.split("_")[0], {})["petrol"] = i
        if isinstance(h, str) and h.endswith("_price_with_tax_diesel"):
            cols.setdefault(h.split("_")[0], {})["diesel"] = i
    acc = {}
    for r in rows[3:]:
        d = r[0]
        if not hasattr(d, "year"):
            continue
        for m in MARKETS:
            for fuel, i in cols[m].items():
                v = r[i]
                if isinstance(v, (int, float)) and v > 0:
                    acc.setdefault((m, fuel, d.year), []).append(v / 1000)
    return {k: (statistics.mean(v), len(v)) for k, v in acc.items()}


HICP = read_hicp()
ELEC = read_electricity()
OIL = read_oil()
EAFO = json.loads((ROOT / "src/data/generated/eafo-2023.json").read_text())["markets"]
REG = json.loads((ROOT / "src/data/sources/acea-registrations.json").read_text())


def real(m, nominal, year):
    """Nominal euros of `year` to real 2025 euros with the market's HICP."""
    return nominal * HICP[m]["2025"] / HICP[m][str(year)]


# ---------------------------------------------------------------- registrations

registrations = {}
for m in MARKETS:
    registrations[m] = {}
    for y in YEARS:
        r = REG["markets"][m][str(y)]
        rel = REG["releases"][r["source"]]
        registrations[m][str(y)] = {
            "ICE": r["petrol"] + r["diesel"] + r["other"],
            "FHEV": r["hev"], "PHEV": r["phev"], "BEV": r["bev"], "total": r["total"],
            "petrol": r["petrol"], "diesel": r["diesel"], "other": r["other"],
            "source": rel,
        }
        reg = registrations[m][str(y)]
        assert reg["ICE"] + reg["FHEV"] + reg["PHEV"] + reg["BEV"] == reg["total"], (m, y)

# 2026 so far: ACEA, January to October (provisional). Kept apart from the full years: it is
# used as the 2026 split (shares), and its total is annualised (x 12/10) where a volume is needed.
ACEA_YTD26 = {  # total, BEV, PHEV, HEV (full and mild)
    "DE": (2476290, 698230, 275988, 700127), "FR": (1384289, 449300, 81931, 590209),
    "ES": (1010545, 116932, 131411, 470862), "IT": (1399518, 109481, 138441, 687760),
    "NL": (297051, 127076, 64791, 79923), "BE": (352323, 140707, 21135, 39826),
}
registrations_ytd26 = {}
for m, (tot, bev, phev, hev) in ACEA_YTD26.items():
    registrations_ytd26[m] = {"ICE": tot - bev - phev - hev, "FHEV": hev, "PHEV": phev, "BEV": bev, "total": tot, "months": 10,
                              "source": S["acea_oct26"]}

# ---------------------------------------------------------------- energy

energy = {}
for m in MARKETS:
    e = {}
    for fuel in ("petrol", "diesel"):
        hist = {}
        for y in YEARS:
            nom, n = OIL[(m, fuel, y)]
            hist[str(y)] = passport(real(m, nom, y), "EUR/L (real 2025)", "oil", method="derived", frm=[
                f"oil.{m}.{fuel}.{y}", f"hicp.{m}"], note=f"Mean of {n} weekly prices with taxes, nominal {nom:.3f} EUR/L, deflated with HICP.",
                retrieved=RAW_RETRIEVED, low=real(m, nom, y) * 0.95, high=real(m, nom, y) * 1.05)
        nom26, n26 = OIL[(m, fuel, 2026)]
        e[fuel] = {"history": hist, "ytd2026Nominal": round(nom26, 4), "ytd2026Weeks": n26}
    # household electricity, band DD (5,000-14,999 kWh: a home that charges an EV), all taxes
    g = ELEC[m]["gross"]
    hist = {}
    for y in range(2022, 2026):
        nom = (g[f"{y}-S1"] + g[f"{y}-S2"]) / 2
        hist[str(y)] = passport(real(m, nom, y), "EUR/kWh (real 2025)", "elec", method="derived",
                                frm=[f"elec.{m}.{y}-S1", f"elec.{m}.{y}-S2", f"hicp.{m}"],
                                note=f"Mean of both semesters, nominal {nom:.4f} EUR/kWh, deflated with HICP.",
                                retrieved=RAW_RETRIEVED, low=real(m, nom, y) * 0.9, high=real(m, nom, y) * 1.1)
    s21 = g["2021-S2"]
    for y in range(2018, 2022):
        # The download starts at 2021-S2; earlier years hold 2021-S2 in real terms (doubt D2).
        v = real(m, s21, 2021)
        hist[str(y)] = passport(v, "EUR/kWh (real 2025)", "elec", method="assumption", confidence="low",
                                low=v * 0.8, high=v * 1.1,
                                note="Before 2021-S2 the downloaded series is empty; held at the 2021-S2 price in real terms. Re-download nrg_pc_204 from 2018 to replace.",
                                retrieved=RAW_RETRIEVED)
    e["homeElectricity"] = {"history": dict(sorted(hist.items())),
                            "s1_2026Nominal": g.get("2026-S1")}
    energy[m] = e

DC = {"DE": 0.59, "FR": 0.52, "ES": 0.47, "IT": 0.71, "NL": 0.69, "BE": 0.69}
AC_RATIO = 0.78
for m in MARKETS:
    dc = DC[m] / 1.02  # February 2026 prices, roughly 2% above 2025 euros
    energy[m]["publicDC"] = passport(dc, "EUR/kWh (real 2025)", "dc", confidence="medium", low=dc * 0.85, high=dc * 1.2,
                                     note=f"Median ad hoc DC price of the largest operators, February 2026: {DC[m]:.2f} EUR/kWh nominal.")
    energy[m]["publicAC"] = assume(dc * AC_RATIO, "EUR/kWh (real 2025)",
                                   f"No single six-market source for AC prices; set at {AC_RATIO:.0%} of the DC median, the usual AC/DC gap in operator price lists.",
                                   dc * 0.6, dc * 0.95)

# ---------------------------------------------------------------- deflators

deflators = {m: {str(y): round(HICP[m]["2025"] / HICP[m][str(y)], 6) for y in YEARS} for m in MARKETS}

# ---------------------------------------------------------------- reference vehicles (market-independent)
# Net list price excl. VAT and registration tax, 2025. Typical volume models per cell; consumption
# and CO2 are WLTP (PHEV: weighted WLTP CO2 for taxes, charge-sustaining litres and electric kWh
# for energy). Small PHEVs aren't offered.

VEH = {
    # cls: {pt: (netPrice, litres/100km, kWh/100km, co2 g/km, batteryKWh, example)}
    "small": {"ICE": (17_500, 5.3, 0, 120, 0, "Renault Clio TCe 90, VW Polo 1.0 TSI"),
              "FHEV": (20_000, 4.3, 0, 97, 1.2, "Renault Clio E-Tech, Toyota Yaris Hybrid"),
              "BEV": (23_000, 0, 15.0, 0, 44, "Renault 5 E-Tech, Citroën ë-C3")},
    "medium": {"ICE": (27_000, 5.8, 0, 132, 0, "VW Golf 1.5 TSI, Skoda Octavia 1.5 TSI"),
               "FHEV": (28_500, 4.5, 0, 102, 1.5, "Toyota Corolla Hybrid, Renault Megane E-Tech hybrid"),
               "PHEV": (35_000, 5.2, 17.5, 22, 19, "VW Golf eHybrid, Kia Ceed PHEV"),
               "BEV": (31_000, 0, 15.5, 0, 59, "VW ID.3, MG4, Renault Megane E-Tech")},
    "large": {"ICE": (33_000, 6.5, 0, 148, 0, "VW Tiguan 1.5 eTSI, Kia Sportage 1.6 T-GDI"),
              "FHEV": (35_500, 5.6, 0, 127, 1.5, "Kia Sportage HEV, Toyota RAV4 Hybrid"),
              "PHEV": (41_000, 6.4, 19.5, 28, 20, "Kia Sportage PHEV, VW Tiguan eHybrid"),
              "BEV": (38_500, 0, 17.0, 0, 77, "Tesla Model Y, Skoda Enyaq, VW ID.4")},
    "premium": {"ICE": (50_000, 7.2, 0, 164, 0, "BMW X3 20 xDrive, Mercedes C 200"),
                "FHEV": (52_000, 6.2, 0, 141, 1.5, "Lexus NX 350h, mild-hybrid premium SUVs"),
                "PHEV": (56_000, 7.0, 21.0, 32, 25, "BMW X3 30e, Mercedes GLC 300e"),
                "BEV": (55_000, 0, 17.5, 0, 82, "BMW i4, Mercedes EQA/EQB, Tesla Model Y Long Range")},
}
vehicles = {}
for c in CLASSES:
    vehicles[c] = {}
    for pt in POWERTRAINS:
        if pt not in VEH[c]:
            vehicles[c][pt] = None  # not offered: share exactly 0 (domain invariant 7)
            continue
        price, l, kwh, co2, bat, ex = VEH[c][pt]
        note = f"Typical 2025 models: {ex}. Net list price before VAT, registration tax and discount."
        vehicles[c][pt] = {
            "netPrice": assume(price, "EUR (real 2025)", note, price * 0.85, price * 1.15, confidence="medium"),
            "litresPer100km": assume(l, "L/100km WLTP", "WLTP; PHEV value is charge-sustaining." if pt == "PHEV" else "WLTP combined.", l * 0.9, l * 1.1, confidence="medium") if l else None,
            "kWhPer100km": assume(kwh, "kWh/100km WLTP", "WLTP combined, at the plug excluded.", kwh * 0.9, kwh * 1.1, confidence="medium") if kwh else None,
            "co2": assume(co2, "g/km WLTP", "Type-approval CO2; PHEV weighted by the official utility factor.", co2 * 0.9 if co2 else 0, co2 * 1.1 if co2 else 0, confidence="medium"),
            "batteryKWh": assume(bat, "kWh", "Usable battery, typical model.", bat * 0.8, bat * 1.2, confidence="medium") if bat else None,
        }

# BEV prices fall faster than ICE prices (battery cost). Real annual change of net list price.
priceTrend = {
    "ICE": assume(0.005, "share per year (real)", "Euro 7 and CO2 compliance costs push ICE prices up slightly.", 0.0, 0.015),
    "FHEV": assume(0.0, "share per year (real)", "Mature technology; flat in real terms.", -0.01, 0.01),
    "PHEV": assume(-0.01, "share per year (real)", "Smaller batteries get cheaper; offsets ICE cost increases.", -0.02, 0.0),
    "BEV": assume(-0.025, "share per year (real)", "Battery pack cost decline and new low-cost platforms; 2035 BEV price about 22% below 2025.", -0.045, -0.01),
}

# ---------------------------------------------------------------- common parameters

common = {
    "discountRate": {"private": assume(0.05, "per year (real)", "Model spec: private buyers 5% real.", 0.03, 0.08, confidence="medium"),
                     "company": assume(0.06, "per year (real)", "Model spec: company buyers 6% real.", 0.04, 0.09, confidence="medium")},
    "holdingYears": {"private": assume(6, "years", "Typical first-owner holding period for private new-car buyers.", 4, 8, confidence="medium"),
                     "company": assume(4, "years", "Typical company-car and lease cycle.", 3, 5, confidence="medium")},
    "realWorldUplift": {
        "ICE": assume(0.18, "share above WLTP", "Gap between real-world and WLTP fuel use for petrol cars (EU OBFCM data and ICCT analyses report roughly 15 to 25%).", 0.12, 0.25, confidence="medium"),
        "FHEV": assume(0.20, "share above WLTP", "Hybrids show a gap similar to or slightly above petrol cars.", 0.12, 0.28, confidence="medium"),
        "PHEV": assume(0.20, "share above WLTP", "Applies to charge-sustaining litres and to electric kWh; the bigger PHEV gap comes from the utility factor below.", 0.12, 0.30, confidence="medium"),
        "BEV": assume(0.15, "share above WLTP", "Winter, motorway speed and heating; charging losses are separate.", 0.08, 0.25, confidence="medium"),
    },
    "chargingLoss": assume(0.10, "share of energy at the plug", "AC charging losses between meter and battery.", 0.06, 0.15, confidence="medium"),
    "phevUtilityFactor": {
        "private-home": passport(0.45, "share of km electric", "icct_phev", method="assumption", confidence="medium", low=0.30, high=0.60,
                                 note="Real-world electric driving share for private PHEVs is roughly 45 to 50% (ICCT 2022), well below the WLTP assumption."),
        "private-no-home": assume(0.15, "share of km electric", "Without a home charger a PHEV rarely charges.", 0.05, 0.30),
        "company": passport(0.20, "share of km electric", "icct_phev", method="assumption", confidence="medium", low=0.10, high=0.30,
                            note="Company-car PHEVs drive electrically about 11 to 20% of km (ICCT 2022); fuel cards remove the incentive to charge."),
    },
    "chargingMix": {
        "private-home": {"home": assume(0.85, "share of kWh", "Model spec.", 0.7, 0.95), "ac": assume(0.10, "share of kWh", "Model spec.", 0.03, 0.2), "dc": assume(0.05, "share of kWh", "Model spec.", 0.02, 0.15)},
        "private-no-home": {"home": assume(0.0, "share of kWh", "Model spec.", 0.0, 0.0), "ac": assume(0.60, "share of kWh", "Model spec; includes work charging.", 0.4, 0.8), "dc": assume(0.40, "share of kWh", "Model spec.", 0.2, 0.6)},
        "company": {"home": assume(0.50, "share of kWh", "Model spec; home or work charging, often employer-paid.", 0.3, 0.7), "ac": assume(0.30, "share of kWh", "Model spec.", 0.15, 0.45), "dc": assume(0.20, "share of kWh", "Model spec.", 0.1, 0.35)},
    },
    "maintenancePerKm": {
        "ICE": assume(0.050, "EUR/km (real 2025)", "Service, wear parts and tyres for a volume car, central-European price level.", 0.035, 0.065, confidence="medium"),
        "FHEV": assume(0.045, "EUR/km (real 2025)", "Less brake wear than ICE.", 0.032, 0.06, confidence="medium"),
        "PHEV": assume(0.048, "EUR/km (real 2025)", "Two drivetrains.", 0.035, 0.065, confidence="medium"),
        "BEV": assume(0.035, "EUR/km (real 2025)", "No oil, fewer wear parts; tyres wear faster.", 0.025, 0.05, confidence="medium"),
    },
    "insuranceRate": {
        "ICE": assume(0.025, "share of gross list price per year", "Comprehensive cover for a new car.", 0.018, 0.035),
        "FHEV": assume(0.025, "share of gross list price per year", "As ICE.", 0.018, 0.035),
        "PHEV": assume(0.026, "share of gross list price per year", "Slightly higher repair costs.", 0.018, 0.036),
        "BEV": assume(0.028, "share of gross list price per year", "Higher repair costs for battery and sensors.", 0.02, 0.04),
    },
    "residualValue": {
        "private": {"ICE": assume(0.38, "share of list price after 6 years", "Used-car values for volume ICE.", 0.30, 0.45, confidence="medium"),
                    "FHEV": assume(0.42, "share of list price after 6 years", "Hybrids hold value best in 2024-2026 used markets.", 0.34, 0.50, confidence="medium"),
                    "PHEV": assume(0.33, "share of list price after 6 years", "Weak used demand for PHEVs.", 0.25, 0.42),
                    "BEV": assume(0.32, "share of list price after 6 years", "BEV residuals fell sharply in 2023-2024 with new-car price cuts; recovering slowly.", 0.22, 0.42)},
        "company": {"ICE": assume(0.48, "share of list price after 4 years", "Lease-return values.", 0.40, 0.55, confidence="medium"),
                    "FHEV": assume(0.52, "share of list price after 4 years", "Lease-return values.", 0.44, 0.58, confidence="medium"),
                    "PHEV": assume(0.42, "share of list price after 4 years", "Lease-return values.", 0.34, 0.50),
                    "BEV": assume(0.40, "share of list price after 4 years", "Lease-return values; the biggest single uncertainty in BEV company TCO.", 0.30, 0.50)},
    },
    "dealerDiscount": assume(0.07, "share of list price", "Typical transaction discount; equal across powertrains (2025 BEV discounts were often higher, which calibration absorbs).", 0.03, 0.12),
    "companyMileage": assume(25_000, "km per year", "Company cars drive about twice the private average.", 18_000, 35_000, confidence="medium"),
    "ets2": {
        "startYear": assume(2028, "year", "EU ETS2 for road fuels starts in 2028 after the one-year delay agreed in 2025.", 2027, 2030, confidence="medium"),
        "pricePerTonne": assume(45, "EUR per t CO2 (real 2025)", "ETS2 includes a price-stability mechanism aimed at about €45/t; held flat in real terms.", 30, 80),
        "petrolKgPerLitre": assume(2.31, "kg CO2 per L", "Tank-to-wheel combustion factor for petrol.", 2.25, 2.35, confidence="high"),
        "dieselKgPerLitre": assume(2.64, "kg CO2 per L", "Tank-to-wheel combustion factor for diesel.", 2.6, 2.7, confidence="high"),
    },
    "fuelPricePath": assume(0.0, "real change per year after 2025", "Fuel returns to its 2025 level in real terms; the 2026 spike (Middle East conflict, Strait of Hormuz) is a scenario, not the base.", -0.02, 0.03, confidence="medium"),
    "fuelShockHalfLife": assume(2.0, "years", "Mixed fuel expectations (Nico, 1 Dec 2026): the 2026 premium over 2025 prices halves every two years from 2027 instead of vanishing at once (70% left in 2027, 50% in 2028, 25% in 2030). Buyers price today's spike in, but expect it to fade.", 1.0, 4.0, confidence="low"),
    "electricityPricePath": assume(0.0, "real change per year after 2025", "Household electricity flat in real terms from 2025.", -0.02, 0.02, confidence="medium"),
    "stock": {
        "weibullShape": assume(2.5, "Weibull k", "Shape of the survival curve for scrappage.", 2.0, 3.5),
        "weibullScale": assume(18.0, "years (Weibull η)", "Scale giving a mean lifetime near 16 years, typical for western EU fleets.", 15.0, 21.0),
        "oldFleetExitRate": assume(0.05, "share per year", "Cars registered before 2018 leave the fleet at about 5% a year.", 0.035, 0.07),
    },
    "afirKwPerBev": passport(1.3, "kW public power per BEV", "eu_co2", method="assumption", confidence="high", low=1.3, high=1.3,
                             note="AFIR fleet-based target (Regulation (EU) 2023/1804): 1.3 kW per registered BEV."),
    "afirKwPerPhev": passport(0.8, "kW public power per PHEV", "eu_co2", method="assumption", confidence="high", low=0.8, high=0.8,
                              note="AFIR fleet-based target: 0.8 kW per registered PHEV."),
    "dieselShareTrend": assume(-0.15, "relative change of ICE diesel share per year", "Diesel's share of ICE keeps falling as it did 2018-2025.", -0.25, -0.05),
    "dieselLitresFactor": assume(0.82, "diesel L/100km relative to petrol", "A diesel uses roughly 18% fewer litres than the petrol version.", 0.75, 0.9, confidence="medium"),
    "euCo2Target": {
        "2025": passport(93.6, "g/km WLTP, EU fleet", "eu_co2", note="2025-2029 target (15% below 2021), averaged over 2025-2027 after the 2025 amendment.", low=93.6, high=93.6),
        "2030": passport(49.5, "g/km WLTP, EU fleet", "eu_co2", note="2030-2034 target (55% below 2021).", low=49.5, high=49.5),
        "2035": passport(0, "g/km WLTP, EU fleet", "eu_co2", note="100% reduction from 2035 under current law; scenario S5 uses the proposed 90%.", low=0, high=9.4),
        "2020": passport(115.1, "g/km WLTP, EU fleet", "eea_co2", note="2020-2024: the 95 g/km NEDC target, about 115.1 g/km in WLTP terms (EEA). Phase-in (95% of cars in 2020) and super-credits ignored (flag C7).", low=110.1, high=115.1),
        "2019": passport(157.5, "g/km WLTP, EU fleet", "eea_co2", method="derived", frm=["130 g/km NEDC 2015-2019 target", "WLTP/NEDC ratio 115.1/95"], note="2015-2019: 130 g/km NEDC scaled by the EEA's WLTP/NEDC ratio for the 95 g target; not binding for any market.", low=150.0, high=160.0),
    },
    # Carmakers' CO2 compliance (model spec 4, added 2 Dec 2026, M23): above-target carmakers pay
    # the excess-emissions premium, so they price as if each g/km of a car cost a shadow price up
    # to that premium: cheaper BEVs, dearer ICEs.
    "co2Compliance": {
        "excessPremium": passport(95, "EUR per g/km per car (nominal)", "eu_co2_consol", note="Excess-emissions premium, Regulation (EU) 2019/631 Art. 8; fixed in nominal euros, deflated in the model."),
        "fullPressureGap": assume(10.0, "g/km above target", "Gap between last year's new-car CO2 and this year's target at which carmakers price at the full pass-through; below it pressure falls linearly to zero (mix management, pooling and credits close small gaps).", 5.0, 20.0),
        "inflation": passport(0.02, "per year", "ecb_target", method="assumption", confidence="medium", low=0.01, high=0.03, note="Erodes the nominal €95 premium after 2025."),
        # Official PHEV CO2 relative to the pre-2025 utility factor, by registration year. Euro 6e-bis
        # (dn 2,200 km) applies to new types from 2025 and all new cars from 2026; Euro 6e-bis-FCM
        # (dn 4,260 km) to new types from 2027 and all from 2028. Official PHEV CO2 was about 37 g/km
        # under the old factor; T&E puts the first step at +39 g/km (about 2x), Oeko/Fraunhofer the
        # real-world gap at >300%, ~100% and ~40% for the three regimes, so the second step lands near
        # 2.7x the old value.
        "phevUfFactor": {
            "2025": passport(1.25, "x pre-2025 official PHEV CO2", "eu_6ebis", method="assumption", confidence="medium", low=1.1, high=1.5, note="New types only in 2025: about a quarter of PHEV registrations at the new factor."),
            "2026": passport(2.0, "x pre-2025 official PHEV CO2", "te_uf", method="assumption", confidence="medium", low=1.7, high=2.2, note="Euro 6e-bis for all new cars: +39 g/km on about 37 g/km (T&E)."),
            "2027": passport(2.2, "x pre-2025 official PHEV CO2", "eu_6ebis", method="assumption", confidence="medium", low=2.0, high=2.5, note="Euro 6e-bis-FCM for new types only."),
            "2028": passport(2.7, "x pre-2025 official PHEV CO2", "oeko_phev", method="assumption", confidence="medium", low=2.3, high=3.0, note="Euro 6e-bis-FCM for all new cars: the real-world gap falls from >300% to about 40% (Oeko/Fraunhofer), so official values rise to about 2.7x."),
        },
    },
}

# ---------------------------------------------------------------- per-market parameters

VAT = {"DE": 0.19, "FR": 0.20, "ES": 0.21, "IT": 0.22, "NL": 0.21, "BE": 0.21}
CAGR = {"DE": (0.005, -0.01, 0.015), "FR": (0.01, -0.01, 0.02), "ES": (0.02, 0.0, 0.035),
        "IT": (0.005, -0.01, 0.015), "NL": (0.005, -0.01, 0.015), "BE": (0.0, -0.015, 0.01)}
# private, company, tactical (self-registrations, short-term rental); private lease counts as private
BUYERS = {"DE": (0.33, 0.45, 0.22), "FR": (0.38, 0.40, 0.22), "ES": (0.45, 0.25, 0.30),
          "IT": (0.55, 0.30, 0.15), "NL": (0.35, 0.50, 0.15), "BE": (0.40, 0.50, 0.10)}
CLASSMIX = {"DE": (0.18, 0.24, 0.32, 0.26), "FR": (0.33, 0.22, 0.35, 0.10), "ES": (0.28, 0.22, 0.38, 0.12),
            "IT": (0.40, 0.18, 0.32, 0.10), "NL": (0.22, 0.25, 0.35, 0.18), "BE": (0.18, 0.24, 0.30, 0.28)}
# Germany from the KBA 2025 annual figures: 33.6% private holders; segment shares SUVs 33.3,
# Kompaktklasse 16.7, Kleinwagen 11.8, Geländewagen 10.9, Obere Mittelklasse 5.4, Utilities 4.7
# (printed); the other 17.2% split by their usual weights (Minis 5.0, Mittelklasse 6.2,
# Oberklasse 1.0, Sportwagen 1.2, Mini-Vans 0.4, Großraum-Vans 1.3, Wohnmobile 1.9, Sonstige 0.2;
# assumption). Mapped with the app's KBA default mapping (src/model/classMapping.ts), out of scope
# dropped, then the premium override: premium brands are about 29% of registrations (assumption),
# so 20.8 points move from medium (40%) and large (60%) into premium.
KBA25 = {"Minis": 5.0, "Kleinwagen": 11.8, "Kompaktklasse": 16.7, "Mittelklasse": 6.2, "Obere Mittelklasse": 5.4, "Oberklasse": 1.0,
         "SUVs": 33.3, "Geländewagen": 10.9, "Sportwagen": 1.2, "Mini-Vans": 0.4, "Großraum-Vans": 1.3, "Utilities": 4.7, "Wohnmobile": 1.9, "Sonstige": 0.2}
KBA_MAP = {"Minis": "small", "Kleinwagen": "small", "Kompaktklasse": "medium", "Mittelklasse": "medium", "Mini-Vans": "medium",
           "Obere Mittelklasse": "premium", "Oberklasse": "premium", "Sportwagen": "premium", "SUVs": "large", "Geländewagen": "large",
           "Großraum-Vans": "large", "Utilities": None, "Wohnmobile": None, "Sonstige": None}
assert abs(sum(KBA25.values()) - 100) < 1e-9
_in = sum(v for k, v in KBA25.items() if KBA_MAP[k])
_cls = {c: sum(v for k, v in KBA25.items() if KBA_MAP[k] == c) / _in for c in CLASSES}
_move = 0.29 - _cls["premium"]
DE_CLASSMIX = (_cls["small"], _cls["medium"] - 0.4 * _move, _cls["large"] - 0.6 * _move, 0.29)
CLASSMIX["DE"] = DE_CLASSMIX
BUYERS["DE"] = (0.336, 0.444, 0.22)

# The other five markets from national statistics (researched 1 Dec 2026), mapped to the four
# classes the KBA way: A/B cars small; C/D cars, estates and small MPVs medium; all SUVs and large
# MPVs large; E/F, luxury and sports cars premium. Then the premium override: premium brands
# (src/model/classMapping.ts list) move into premium, taken 40/60 from medium and large.
def premium_override(small, medium, large, premium, brand_share):
    tot = small + medium + large + premium
    small, medium, large, premium = (x / tot for x in (small, medium, large, premium))
    move = max(0.0, brand_share - premium)
    out = [round(x, 4) for x in (small, medium - 0.4 * move, large - 0.6 * move)]
    return (*out, round(1 - sum(out), 4))

# market: (private, company, tactical), confidence, sources, note
BUYER_DATA = {
    "FR": ((0.43, 0.37, 0.20), "medium", "ja_fr25",
           "Private buyers 43% of registrations (Jan-Jul 2025, Journal de l'Automobile; 45% in Aug). Short-term rental plus demonstration cars made one sale in five in Aug 2025, used as the tactical share; companies and long-term lease are the rest."),
    "ES": ((0.47, 0.294, 0.236), "medium", "anfac25",
           "ANFAC 2025: particular 539,642 (47.0%), empresa 418,574 (36.4%), alquilador 190,434 (16.6%). Tactical = rental plus an assumed 7 points of self-registrations inside ANFAC's empresa channel (not reported separately)."),
    "IT": ((0.538, 0.286, 0.176), "high", "unrae25",
           "UNRAE 2025: privati 53.8%; noleggio lungo termine 22.7% plus società 5.9% = company; autoimmatricolazioni 11.8% plus noleggio breve termine 5.8% = tactical."),
    "NL": ((0.339, 0.481, 0.18), "medium", "mic_nl",
           "BOVAG/RAI, 2024 registrations (latest full split): particulier 22.1% plus private lease 11.7% = private; vehicle trade 11.8% plus rental 6.2% = tactical; lease companies, fleets and small business the rest."),
    "BE": ((0.417, 0.503, 0.08), "medium", "febiac25",
           "FEBIAC 2025: particuliers 173,004 (41.7%), professionnels 241,767 (58.3%). Professionnels split into company cars and an assumed 8 points of self-registrations and rental (not reported)."),
}
for _m, (_v, *_rest) in BUYER_DATA.items():
    BUYERS[_m] = _v

# market: (small, medium, large, premium before the override), premium-brand share, confidence, source, note
CLASS_DATA = {
    "FR": ((32.5, 12.9, 46.6, 8.0), 0.11, "low", "pfa25",
           "PFA 2025 by range: économique et inférieure 56%, moyenne inférieure 23%, moyenne supérieure 13%, supérieure 8%; SUV and off-road bodies 52%. The range-by-body split isn't published, so SUVs are spread over ranges in Italy's 2025 pattern, scaled to 52%. Premium brands 10.9% (AAA DATA brand table; Audi, BMW, Mercedes, Porsche, Volvo, Lexus, Land Rover), rounded to 11%."),
    "ES": ((20.8, 15.8, 61.8, 1.6), 0.148, "high", "anfac25",
           "ANFAC 2025 segments: urbano 1.4 + utilitario 19.4 = small; compacto 12.5 + medio 3.0 + small MPV 0.3 = medium; SUV pequeño 19.1 + medio 37.4 + grande 4.7 + todoterreno 0.3 + large MPV 0.3 = large; grande 0.4 + premium 0.1 + deportivo 0.2 + SUV premium 0.9 = premium. Premium brands 14.8% (ANFAC brand table)."),
    "IT": ((26.9, 10.7, 60.1, 2.5), 0.155, "medium", "unrae25",
           "UNRAE 2025: saloons A 9.2 + B 17.7 = small; saloons C 4.8 + D 1.0, estates 2.8, MPVs 2.1 = medium; SUVs A to D 60.1 = large; high-end saloons 0.2, high-end SUVs 1.5, sports 0.8 = premium. Premium brands about 15.5%: Audi, BMW and Mercedes 12.8% (UNRAE Book 2025), smaller premium brands estimated at 2.7 points."),
    "NL": ((21.6, 19.0, 52.9, 5.1), 0.22, "low", "mic_nl",
           "BOVAG/RAI 2024 segments: A 8.1 + B 13.5 = small; C 11.0 + C MPV 0.3 + D 7.7 = medium; B, C and D SUV/CUV 52.9 = large; E, F, I and sports 5.1 = premium (commercial bodies 1.4 out of scope). Premium-brand share estimated at 22%: RDW first registrations put it near 26%, but those include used imports."),
    "BE": ((18.0, 24.0, 30.0, 28.0), 0.32, "low", "febiac_brands25",
           "Premium brands 32.0% of 2025 registrations (FEBIAC brand table: BMW 44,731, Mercedes 30,490, Audi 28,094, Volvo 16,394, Land Rover 4,872, Porsche 3,550, Polestar 2,901, Lexus 1,375). The split of the rest into small, medium and large is still an estimate: FEBIAC publishes no segment table."),
}
for _m, (_seg, _brand, *_rest) in CLASS_DATA.items():
    CLASSMIX[_m] = premium_override(*_seg, _brand)
# Share of ACEA's HEV that are mild hybrids (48 V), whose running costs are ICE-like. The model's
# FHEV is a full hybrid; calibration compares FHEV + mild with ACEA HEV (model spec 6).
MILD = {"DE": 0.65, "FR": 0.45, "ES": 0.45, "IT": 0.55, "NL": 0.35, "BE": 0.45}
def fleet_passport(m):
    p = FLEET["bevFleetShare"][m]["2023"]
    cars = float(p["note"].split(": ")[1].split(".")[0].replace(",", ""))
    return {"value": cars, "unit": "cars in use, 2023", "method": "data", "source": p["source"], "retrieved": p["retrieved"],
            "confidence": "high", "low": cars, "high": cars, "note": "ACEA, Vehicles on European roads (January 2025): passenger cars in use, 2023."}


# Public charging points at the end of 2023 (ACEA, Charging ahead, April 2024).
CHARGING_POINTS_2023 = {"DE": 120625, "FR": 119255, "ES": 30385, "IT": 41114, "NL": 144453, "BE": 44363}
CORP_TAX = {"DE": 0.30, "FR": 0.25, "ES": 0.25, "IT": 0.24, "NL": 0.258, "BE": 0.25}
EXPORT = {"DE": 0.05, "FR": 0.02, "ES": 0.01, "IT": 0.01, "NL": 0.04, "BE": 0.06}
FLEET = json.loads((ROOT / "src/data/sources/acea-fleet.json").read_text())
INCOME_TAX = {"DE": 0.42, "FR": 0.30, "ES": 0.37, "IT": 0.38, "NL": 0.3748, "BE": 0.45}

markets = {}
for m in MARKETS:
    t = EAFO[m]["tables"]
    km = {r[0]: float(r[1]) for r in t["km-per-year-all"]["rows"] if r[0] in ("Mean", "Median")}
    park = [r for r in t["parking-possibilities"]["rows"] if r[1] == "non-BEV-Driver"]
    tot = int(park[0][3])
    own = sum(int(r[2]) for r in park if r[0].startswith("Private parking on your own"))
    shared = sum(int(r[2]) for r in park if r[0].startswith("Private parking spot in a shared"))
    home = (own + 0.5 * shared) / tot
    priv, comp, tact = BUYERS[m]
    small, medium, large, premium = CLASSMIX[m]
    g, glo, ghi = CAGR[m]
    reg25 = registrations[m]["2025"]
    markets[m] = {
        "name": NAMES[m],
        "vat": passport(VAT[m], "share", "acea_tax", confidence="high", note="Standard VAT rate on new cars, 2025."),
        "registrations2025": passport(reg25["total"], "cars", "acea_fy25", note="ACEA full-year 2025, provisional."),
        "cagr": assume(g, "per year, 2025 to 2035", "Total-market growth from the 2025 base. Southern markets are still below 2019; northern ones are at their long-run level.", glo, ghi),
        "buyerMix": {
            "private": (passport(priv, "share of registrations", "kba25", confidence="high", low=priv - 0.02, high=priv + 0.02,
                                 note="KBA 2025: 33.6% of new cars registered to private holders (includes private lease).")
                        if m == "DE" else
                        passport(priv, "share of registrations", BUYER_DATA[m][2], confidence=BUYER_DATA[m][1], low=priv - 0.03, high=priv + 0.03,
                                 note=BUYER_DATA[m][3])),
            "company": (assume(comp, "share of registrations", "Company cars and long-term business lease. Germany: KBA's 66.1% commercial holders split into company cars and tactical registrations.", comp - 0.08, comp + 0.08)
                        if m == "DE" else
                        passport(comp, "share of registrations", BUYER_DATA[m][2], method="derived", confidence="medium", low=comp - 0.05, high=comp + 0.05, note=BUYER_DATA[m][3], frm=[f"{BUYER_DATA[m][2]}.channels"])),
            "tactical": (assume(tact, "share of registrations", "Dealer and manufacturer self-registrations and short-term rental; follow the market's average mix.", tact - 0.07, tact + 0.07)
                         if m == "DE" else
                         passport(tact, "share of registrations", BUYER_DATA[m][2], method="derived", confidence="medium", low=max(0, tact - 0.05), high=tact + 0.05, note=BUYER_DATA[m][3], frm=[f"{BUYER_DATA[m][2]}.channels"])),
        },
        "homeChargingShare": passport(home, "share of private buyers", "eafo23", method="derived", confidence="medium",
                                      frm=[f"eafo2023.{m}.parking-possibilities"], low=max(0, home - 0.1), high=min(1, home + 0.1),
                                      note=f"Non-BEV drivers who park on their own driveway or garage ({own} of {tot}) plus half of those with a spot in a shared garage ({shared}). New-car buyers skew towards houses, so this is conservative."),
        "classMix": ({c: passport(v, "share of in-scope registrations", "kba25", method="derived", confidence="medium", frm=["kba25.segments", "classMapping.kba", "assumption.premiumBrandShare"],
                                  low=max(0, v - 0.03), high=v + 0.03,
                                  note="KBA 2025 segment shares through the app's KBA default mapping, then the premium override with premium brands at 29% of registrations (assumption).")
                      for c, v in zip(CLASSES, (small, medium, large, premium))}
                     if m == "DE" else
                     {c: passport(v, "share of in-scope registrations", CLASS_DATA[m][3], method="derived", confidence=CLASS_DATA[m][2],
                                  low=max(0, v - (0.03 if CLASS_DATA[m][2] != "low" else 0.06)), high=v + (0.03 if CLASS_DATA[m][2] != "low" else 0.06),
                                  note=CLASS_DATA[m][4] + " Mapped the KBA way, then premium brands moved into premium (taken 40/60 from medium and large).",
                                  frm=[f"{CLASS_DATA[m][3]}.segments", "classMapping.kba", "classMapping.premiumBrands"])
                      for c, v in zip(CLASSES, (small, medium, large, premium))}),
        "mildShareOfHev": assume(MILD[m], "share of ACEA HEV registrations", "Mild hybrids among ACEA's hybrid figure. They count as ICE in the model (their TCO is ICE-like); calibration compares FHEV + mild with ACEA HEV. Higher where German and Stellantis 48 V systems dominate, lower where Toyota and Renault full hybrids do.", MILD[m] - 0.15, MILD[m] + 0.15),
        "privateMileage": passport(km["Mean"], "km per year", "eafo23", method="derived", confidence="medium", frm=[f"eafo2023.{m}.km-per-year-all"],
                                   low=km["Median"], high=km["Mean"] * 1.15,
                                   note=f"Mean stated annual mileage of drivers (median {km['Median']:.0f} km)."),
        "corporateTax": assume(CORP_TAX[m], "share", "Statutory corporate tax rate (Germany including trade tax); sets the tax shield on company-car costs.", CORP_TAX[m] - 0.03, CORP_TAX[m] + 0.03, confidence="medium"),
        "youngCarExportRate": assume(EXPORT[m], "share of a cohort per year", "Net export of young used cars (lease returns). Germany's BEV fleet in 2023 is about 14% below the BEVs registered since 2018, which this explains.", 0.0, EXPORT[m] * 2 + 0.01),
        "fleet2023": fleet_passport(m),
        "publicChargingPoints2023": passport(CHARGING_POINTS_2023[m], "public charging points, end of 2023", "acea_charging", confidence="high",
                                             note="ACEA, Charging ahead (April 2024), public charging points per country at the end of 2023. Divided by the 2023 car fleet, it is the market's charging-density index for the BEV preference (model spec 3)."),
        "bevFleetShare2023": FLEET["bevFleetShare"][m]["2023"],
        "nationalCo2PriceInFuel": (passport(55, "EUR per t CO2 (2025)", "behg", note="Germany's national CO2 price (BEHG) was €55/t in 2025 and is already in the 2025 fuel price; ETS2 replaces it, so only the difference is added from 2028.", low=55, high=65)
                                   if m == "DE" else
                                   assume(0, "EUR per t CO2 (2025)", "No national CO2 price that ETS2 replaces; ETS2 comes on top. France's carbon component in TICPE may be adjusted when ETS2 starts (doubt D15).", 0, 45 if m == "FR" else 0)),
        "marginalIncomeTax": assume(INCOME_TAX[m], "share", "Marginal income tax rate of a typical company-car driver.", INCOME_TAX[m] - 0.08, INCOME_TAX[m] + 0.06),
        "dieselShareOfIce2025": passport(reg25["diesel"] / (reg25["petrol"] + reg25["diesel"]), "share", "acea_fy25", method="derived",
                                         frm=[f"registrations.{m}.2025"], note="Diesel among petrol plus diesel registrations, 2025."),
    }
    s = sum(markets[m]["buyerMix"][k]["value"] for k in ("private", "company", "tactical"))
    assert abs(s - 1) < 1e-9, m
    assert abs(sum(markets[m]["classMix"][c]["value"] for c in CLASSES) - 1) < 1e-9, m

# ---------------------------------------------------------------- policy

def malus_fr(co2, year):
    """French CO2 malus from the service-public grid (2025 and 2026 columns)."""
    grid25 = [(113, 50), (115, 100), (120, 210), (125, 310), (130, 540), (135, 983), (140, 1504), (145, 2205), (150, 3119), (155, 4279),
              (160, 5715), (165, 8770), (170, 14325), (175, 22380), (180, 32935), (185, 45990), (190, 61245), (192, 70000)]
    grid26 = [(108, 50), (113, 170), (115, 210), (120, 310), (125, 540), (130, 983), (135, 1504), (140, 2205), (145, 3119), (150, 4279),
              (155, 5715), (160, 8770), (165, 14325), (170, 22380), (175, 32935), (180, 45990), (185, 61245), (190, 76800), (191, 80000)]
    grid = grid26 if year >= 2026 else grid25
    if co2 < grid[0][0]:
        return 0
    for (g0, v0), (g1, v1) in zip(grid, grid[1:]):
        if co2 <= g1:
            return v0 + (v1 - v0) * (co2 - g0) / (g1 - g0)
    return grid[-1][1]


def bpm_nl(co2, year, diesel=False):
    """Dutch BPM 2026 (ANWB); 2025 approximated by the 2026 brackets scaled back 1.57%."""
    base, brackets = 687, [(77, 2), (100, 82), (139, 181), (155, 297), (10_000, 594)]
    tax, prev = base, 0
    for top, rate in brackets:
        if co2 > prev:
            tax += (min(co2, top) - prev) * rate
        prev = top
    return tax if year >= 2026 else tax / 1.0157


def iedmt_es(co2, net):
    """Spanish registration tax: share of the taxable price by WLTP CO2."""
    rate = 0 if co2 <= 120 else 0.0475 if co2 < 160 else 0.0975 if co2 < 200 else 0.1475
    return rate * net


def regtax(m, cls, pt, year):
    v = VEH[cls].get(pt)
    if not v:
        return None
    price, l, kwh, co2, bat, ex = v
    if m == "FR":
        return malus_fr(co2, year) if pt != "BEV" else 0
    if m == "NL":
        return 667 if pt == "BEV" and year == 2025 else 687 if pt == "BEV" else bpm_nl(co2, year)
    if m == "ES":
        return iedmt_es(co2, price)
    if m == "BE":
        if pt == "BEV":
            return 0 if year <= 2025 else 61.5  # Flanders and Brussels minimum rate from 2026 (ACEA 2026)
        return {"small": 250, "medium": 450, "large": 900, "premium": 1800}[cls] * (0.6 if pt in ("FHEV", "PHEV") else 1)
    return 0  # DE, IT: no registration tax beyond small fees


def annualtax(m, cls, pt, year):
    v = VEH[cls].get(pt)
    if not v:
        return None
    price, l, kwh, co2, bat, ex = v
    if m == "DE":
        if pt == "BEV":
            return 0  # exempt to 2030 for cars registered to end-2025 (extended to 2030 registrations in 2025)
        cc = {"small": 1000, "medium": 1500, "large": 1500, "premium": 2000}[cls]
        base = 2 * cc / 100
        extra = sum(max(0, min(co2, hi) - lo) * r for lo, hi, r in [(95, 115, 2), (115, 135, 2.2), (135, 155, 2.5), (155, 175, 2.9), (175, 195, 3.4), (195, 999, 4)])
        return base + extra
    if m == "IT":
        kw = {"small": 65, "medium": 96, "large": 110, "premium": 140}[cls]
        bollo = 2.58 * min(kw, 100) + 3.87 * max(0, kw - 100)
        return 0 if pt == "BEV" else bollo  # BEV exempt five years (holding period for private is 6: small error)
    if m == "NL":
        full = {"small": 650, "medium": 850, "large": 1100, "premium": 1400}[cls]
        bev_share = 0.25 if year == 2025 else 0.70 if year <= 2028 else 0.75 if year == 2029 else 1.0
        return full * (bev_share if pt == "BEV" else 0.5 if pt == "PHEV" else 1)
    if m == "BE":
        full = {"small": 150, "medium": 250, "large": 350, "premium": 600}[cls]
        if pt == "BEV":
            return 0 if year <= 2025 else 102.96  # minimum rate in all regions from 2026 (ACEA 2026)
        return full
    if m == "ES":
        return 30 if pt == "BEV" else 120
    return 0  # FR: no annual tax for private cars


TAXYEARS = ["2025", "2026"]
taxes = {}
for m in MARKETS:
    taxes[m] = {"registration": {}, "annual": {}}
    for y in TAXYEARS:
        taxes[m]["registration"][y] = {c: {pt: (None if regtax(m, c, pt, int(y)) is None else round(regtax(m, c, pt, int(y)))) for pt in POWERTRAINS} for c in CLASSES}
        taxes[m]["annual"][y] = {c: {pt: (None if annualtax(m, c, pt, int(y)) is None else round(annualtax(m, c, pt, int(y)))) for pt in POWERTRAINS} for c in CLASSES}

TAX_NOTES = {
    "DE": "No registration tax. Kfz-Steuer: €2 per 100 cc petrol plus CO2 brackets from 95 g/km; BEVs exempt (to 2030).",
    "FR": "Malus from the official CO2 grid (2025: from 113 g/km; 2026: from 108 g/km, cap €80,000); BEVs exempt. Weight malus (from 1,600 kg in 2025, 1,500 kg in 2026) not yet included: doubt D7.",
    "ES": "Impuesto de matriculación: 0% to 120 g/km, 4.75% to 159, 9.75% to 199, 14.75% above, on the net price. Road tax (IVTM) is municipal; €120 typical, BEV discounted 75%.",
    "IT": "No registration tax beyond the IPT fee. Bollo €2.58/kW to 100 kW, €3.87/kW above; BEVs exempt for five years.",
    "NL": "BPM from the 2026 CO2 brackets (ANWB); BEVs pay the €667/687 base. MRB weight-based; BEVs pay 25% in 2025, 70% in 2026-2028, 75% in 2029 and 100% from 2030; PHEVs half.",
    "BE": "Flanders taken as the reference region. BIV and road tax for ICE are rough averages (doubt D8); BEVs exempt until 2025, minimum rates from 2026 (BIV €61.50, road tax €102.96).",
}

# Purchase grants with effective dates (day-weighted in the model).
# amount: BEV and PHEV for the typical eligible buyer; capGross = gross price cap in EUR.
def grant(m, start, end, bev, phev, cap, source, note, confidence="medium", buyer="private", reach=1.0, end_notice="announced", floor=None):
    """reach: share of eligible buyers who effectively get the grant (budget limits, income tests,
    delayed payment). 1 = everyone under the price cap.
    end_notice: how buyers learned of the end date. "announced": known a month or more ahead, so
    buyers can pull purchases forward; "surprise": ended at short notice; "budget": funds ran out,
    so nobody could buy ahead; "successor": a programme at least as generous follows, so there is
    nothing to buy ahead of. Only "announced" ends move demand (pull-forward, model spec 4).
    floor: gross price above which this tier starts (None = no lower bound)."""
    return {"market": m, "start": start, "end": end, "bev": bev, "phev": phev, "priceCapGross": cap, "buyer": buyer,
            "priceFloorGross": floor, "reach": reach, "endNotice": end_notice, "source": S[source], "confidence": confidence, "note": note}

grants = [
    grant("DE", "2016-07-02", "2020-02-17", 4000, 3000, 71400, "de_bafa", "Umweltbonus: €2,000 federal plus €2,000 manufacturer (PHEV €1,500 + €1,500); net list price cap €60,000.", end_notice="successor"),
    grant("DE", "2020-02-18", "2020-07-07", 6000, 4500, 47600, "de_bafa", "Raised Umweltbonus, lower tier (net price up to €40,000).", end_notice="successor"),
    grant("DE", "2020-02-18", "2020-07-07", 5000, 3750, 77350, "de_bafa", "Raised Umweltbonus, upper tier (net price €40,000 to €65,000).", end_notice="successor", floor=47600),
    grant("DE", "2020-07-08", "2022-12-31", 9000, 6750, 47600, "de_bafa", "Innovationsprämie doubled the federal share, lower tier (net price up to €40,000). The 2023 cut (BEV to €6,750, PHEV to zero) was announced on 26 July 2022."),
    grant("DE", "2020-07-08", "2022-12-31", 7500, 5625, 77350, "de_bafa", "Innovationsprämie, upper tier (net price €40,000 to €65,000); cut announced on 26 July 2022.", floor=47600),
    grant("DE", "2023-01-01", "2023-12-17", 6750, 0, 47600, "de_bafa", "BEV only, €4,500 federal plus €2,250 manufacturer; private buyers only from September; applications stopped after 17 December 2023 (BAFA: ended as of 18 December). The end was announced on 16 December, a day ahead.", end_notice="surprise"),
    grant("DE", "2023-01-01", "2023-12-17", 4500, 0, 77350, "de_bafa", "2023 upper tier (net price €40,000 to €65,000): €3,000 federal plus €1,500 manufacturer; ended at short notice.", end_notice="surprise", floor=47600),
    grant("DE", "2016-07-02", "2020-02-17", 4000, 3000, 71400, "de_bafa", "Umweltbonus for company buyers (same amounts as private).", buyer="company", end_notice="successor"),
    grant("DE", "2020-02-18", "2020-07-07", 6000, 4500, 47600, "de_bafa", "Raised Umweltbonus for company buyers, lower tier.", buyer="company", end_notice="successor"),
    grant("DE", "2020-02-18", "2020-07-07", 5000, 3750, 77350, "de_bafa", "Raised Umweltbonus for company buyers, upper tier.", buyer="company", end_notice="successor", floor=47600),
    grant("DE", "2020-07-08", "2022-12-31", 9000, 6750, 47600, "de_bafa", "Innovationsprämie for company buyers, lower tier; the 2023 cut was announced on 26 July 2022.", buyer="company"),
    grant("DE", "2020-07-08", "2022-12-31", 7500, 5625, 77350, "de_bafa", "Innovationsprämie for company buyers, upper tier.", buyer="company", floor=47600),
    grant("DE", "2023-01-01", "2023-08-31", 6750, 0, 47600, "de_bmwk_2022", "Company buyers lost eligibility from 1 September 2023, announced by the economy ministry in July and August 2022. Lower tier.", buyer="company"),
    grant("DE", "2023-01-01", "2023-08-31", 4500, 0, 77350, "de_bmwk_2022", "Company buyers, 2023 upper tier, until 31 August 2023.", buyer="company", floor=47600),
    grant("DE", "2026-01-01", "2029-12-31", 3600, 1900, None, "de_grant26", "Income-tested: €3,000 BEV / €1,500 PHEV base, up to €6,000 with low income and children, household taxable income under €80,000. Amount shown is the expected value per eligible buyer; about 55% of private new-car buyers qualify (doubt D4). Checked 1 Dec 2026 against the federal government's page (8 Oct 2026): €3,000 BEV / €1,500 PHEV base, +€500 per child (max €1,000), +€1,000 under €60,000 or +€2,000 under €45,000 income, retroactive to registrations from 1 Jan 2026, applications through BAFA since May 2026, about 100,000 approved, €3 billion for about 800,000 cars to 2029.", confidence="medium", reach=0.55),
    grant("FR", "2018-01-01", "2020-05-31", 6000, 0, None, "fr_bonus", "Bonus écologique for BEVs (PHEV €1,000 in 2018 only, ignored).", end_notice="successor"),
    grant("FR", "2020-06-01", "2021-06-30", 7000, 2000, 54000, "fr_bonus", "Recovery-plan bonus; PHEV with range ≥ 50 km and price under €50,000. The cut to €6,000 from 1 July 2021 was set by decree 2020-1526, published 7 Dec 2020 (L'argus, 8 Dec 2020)."),
    grant("FR", "2021-07-01", "2022-12-31", 6000, 1000, 56400, "fr_bonus", "PHEV €1,000 until 30 June 2022. The 2023 scheme (€5,000, €7,000 for the lower-income half of households) was announced by the President at the Paris motor show on 17 Oct 2022; for low-income buyers it was a rise, so the cut applies to about half of buyers (doubt D14)."),
    grant("FR", "2023-01-01", "2024-02-13", 5000, 0, 47000, "fr_bonus", "€7,000 for low-income households; price cap €47,000 gross. Cut by a decree published on 13 February 2024, in force the next day.", end_notice="surprise"),
    grant("FR", "2024-02-14", "2024-12-01", 4000, 0, 47000, "fr_bonus", "Environmental score required; €7,000 for low incomes. Cut by a decree published on 1 December 2024, in force the next day.", end_notice="surprise"),
    grant("FR", "2024-12-02", "2025-06-30", 2000, 0, 47000, "acea_tax", "€2,000 / €3,000 / €4,000 by household income; €2,000 for most buyers.", end_notice="successor"),
    grant("FR", "2025-07-01", "2025-12-31", 3100, 0, 47000, "fr_cee", "Prime CEE (coup de pouce) replaces the bonus: €3,100, €4,200 for modest households.", end_notice="successor"),
    grant("FR", "2026-01-01", "2026-12-31", 3500, 0, 47000, "fr_cee", "Prime CEE raised: €3,500, €4,700 or €5,700 by income, plus €1,200-2,000 for a European battery."),
    grant("ES", "2019-06-15", "2021-04-08", 4000, 1900, 48400, "es_moves", "MOVES and MOVES II, with scrapping; regional calls with long gaps and delayed payment.", end_notice="successor"),
    grant("ES", "2021-04-09", "2025-12-31", 5500, 3500, 54450, "es_moves", "MOVES III: BEV €4,500 / €7,000 with scrapping, PHEV €2,500 / €5,000; paid months after purchase, so its effect is diluted (doubt D5).", reach=0.7, end_notice="successor"),
    grant("ES", "2023-06-30", "2026-12-31", 3000, 3000, 54450, "acea_tax26", "Income-tax deduction of 15% of the net price, capped at €3,000, for private BEV and PHEV buyers (price ≤ €45,000 net); claimed a year later in the tax return.", reach=0.8),
    grant("ES", "2026-01-01", "2026-12-31", 4000, 2250, 54450, "es_auto", "Programa Auto+: up to €4,500 BEV with price and EU-assembly bonuses; PHEV base 25%; €1,000 minimum dealer discount."),
    grant("IT", "2019-03-01", "2021-12-31", 5000, 2000, 61000, "it_ecobonus", "Ecobonus 0-20 g: €4,000 / €6,000 with scrapping (plus extra bonus in late 2020); 21-70 g: €1,500 / €2,500. Funds ran out before the end date.", end_notice="budget"),
    grant("IT", "2022-05-25", "2024-06-02", 4000, 3000, 42700, "it_ecobonus", "BEV €3,000 / €5,000 with scrapping (cap €35,000 + VAT); PHEV €2,000 / €4,000 (cap €45,000 + VAT).", end_notice="budget"),
    grant("IT", "2024-06-03", "2024-12-31", 9000, 5000, 42700, "it_ecobonus", "ISEE-tiered, up to €13,750 with scrapping; funds gone within a day, so the effective grant is far smaller (doubt D5).", reach=0.3, end_notice="budget"),
    grant("IT", "2025-10-22", "2026-06-30", 10000, 0, 42700, "it_2025", "€11,000 (ISEE ≤ €30,000) or €9,000 (≤ €40,000) with scrapping a Euro 0-5 car; €597m budget used up on the first day; reach about a quarter of buyers in the window (doubt D5).", reach=0.25, end_notice="budget"),
    grant("NL", "2020-07-01", "2020-12-31", 4000, 0, 54450, "nl_sepp", "SEPP for private buyers, list price €12,000-45,000.", end_notice="successor"),
    grant("NL", "2021-01-01", "2021-12-31", 4000, 0, 54450, "nl_sepp", "SEPP; budget ran out in summer.", end_notice="budget"),
    grant("NL", "2022-01-01", "2022-12-31", 3350, 0, 54450, "nl_sepp", "SEPP for private buyers, €3,350; the year's budget was used up early.", end_notice="budget"),
    grant("NL", "2023-01-01", "2024-12-31", 2950, 0, 54450, "nl_sepp", "SEPP; ended after 2024. The end for new cars was in the coalition agreement of 16 May 2024, after the April 2024 spring memorandum had cut it for used cars."),
    grant("BE", "2024-01-01", "2024-11-22", 5000, 0, 40000, "be_vlaio", "Flanders zero-emission premium for natural persons, gross price ≤ €40,000. The planned 2025-2026 extension was dropped in February 2024, and the last purchase date was brought forward from 31 December to 22 November 2024, announced days ahead (corrected 1 Dec 2026: the workbook had a €4,000 premium for 2025).", end_notice="surprise"),
]

# Company-car rules (taxable benefit per year as a share of gross list price, unless noted)
company = {
    "DE": {"bikRate": {"ICE": 0.12, "FHEV": 0.12, "PHEV": 0.06, "BEV": 0.03}, "bevCapGross": 100000, "deductible": 1.0,
           "note": "1% / 0.5% / 0.25% of gross list price per month; BEV rate for gross price up to €100,000 (raised from €70,000 in 2025), above it 0.5%."},
    "FR": {"bikRate": {"ICE": 0.15, "FHEV": 0.15, "PHEV": 0.15, "BEV": 0.045}, "bevCapGross": None, "deductible": 1.0,
           "note": "Avantage en nature after the 2025 reform: about 15% of the purchase price per year; BEV 70% abatement (capped €4,582 a year) until 2027."},
    "ES": {"bikRate": {"ICE": 0.20, "FHEV": 0.16, "PHEV": 0.14, "BEV": 0.14}, "bevCapGross": None, "deductible": 1.0,
           "note": "20% of acquisition cost per year; 30% reduction for BEV/PHEV ≤ €40,000, 20% for HEV ≤ €35,000."},
    "IT": {"bikRate": {"ICE": 0.50, "FHEV": 0.50, "PHEV": 0.20, "BEV": 0.10}, "bevCapGross": None, "deductible": 0.2,
           "basis": "share of the ACI cost of 15,000 km (about €7,500 a year)",
           "note": "Fringe benefit from 2025: 10% BEV, 20% PHEV, 50% others, of the ACI 15,000 km cost; company cost deductibility 20%."},
    "NL": {"bikRate": {"ICE": 0.22, "FHEV": 0.22, "PHEV": 0.22, "BEV": 0.17}, "bevCapGross": 30000, "deductible": 1.0,
           "note": "Bijtelling 22%; BEV 17% (2025) on the first €30,000 of list price, 22% above; 18% in 2026, 22% from 2027 (doubt D6)."},
    "BE": {"bikRate": {"ICE": 0.064, "FHEV": 0.055, "PHEV": 0.05, "BEV": 0.034}, "bevCapGross": None,  # 2026: BEV 100% deductible (ACEA 2026)
           "deductible": {"ICE": 0.5, "FHEV": 0.5, "PHEV": 0.5, "BEV": 1.0},
           "note": "BIK = 6/7 × list price × CO2 coefficient (min 4%). Federal deductibility for fossil cars ordered from July 2023 falls to 50% in 2026 and 0% from 2028; BEVs 100% (ordered to 2026)."},
}
# Ordinary tax depreciation of a company car, years (straight line; assumption from the usual
# national rules: Germany's AfA table 6 years, Italy 25% a year, Spain about 16%, France, the
# Netherlands and Belgium 20%). Germany adds a special schedule for new BEVs bought from July 2025
# to December 2027 (§ 7 Abs. 2a EStG, BGBl. I 2025 Nr. 161): 75%, 10%, 5%, 5%, 3%, 2%.
DEP_YEARS = {"DE": 6, "FR": 5, "ES": 6, "IT": 4, "NL": 5, "BE": 5}
for m in MARKETS:
    company[m]["depreciationYears"] = DEP_YEARS[m]
    company[m]["bevSpecialDepreciation"] = None
company["DE"]["bevSpecialDepreciation"] = {"from": "2025-07-01", "to": "2027-12-31", "schedule": [0.75, 0.10, 0.05, 0.05, 0.03, 0.02],
                                           "source": S["de_investbooster"],
                                           "note": "Investitionssofortprogramm: new, business-used pure BEVs acquired after 30 June 2025 and before 1 January 2028; announced June 2025, in force 19 July 2025."}
for m in MARKETS:
    company[m]["source"] = S["acea_tax26"]
    company[m]["confidence"] = "medium" if m in ("DE", "NL") else "low"

# ---------------------------------------------------------------- write

inputs = {
    "about": {"builtBy": "scripts/data/build_inputs.py", "retrieved": RETRIEVED, "currency": "real 2025 EUR",
              "markets": MARKETS, "classes": CLASSES, "powertrains": POWERTRAINS, "years": [str(y) for y in YEARS]},
    "registrations": registrations,
    "registrations2026ytd": registrations_ytd26,
    "deflators": deflators,
    "energy": energy,
    "vehicles": vehicles,
    "priceTrend": priceTrend,
    "common": common,
    "markets": markets,
    "taxes": taxes,
    "taxNotes": TAX_NOTES,
    "grants": grants,
    "companyCars": company,
}
# ---------------------------------------------------------------- outside view (2 Dec 2026)
# Other forecasts of 2030, shown next to ours on the Market screen. Not model inputs: nothing in
# src/model reads them. Ranges keep the source's own low and high.
benchmarks = [
    {"id": "bnef-de", "scope": "DE", "metric": "plugin", "year": 2030, "basis": "forecast",
     "value": passport(0.58, "share of new cars, BEV + PHEV", "bnef_evo26", note="BNEF Electric Vehicle Outlook 2026, as reported by electrive.")},
    {"id": "bnef-fr", "scope": "FR", "metric": "plugin", "year": 2030, "basis": "forecast",
     "value": passport(0.51, "share of new cars, BEV + PHEV", "bnef_evo26", note="BNEF Electric Vehicle Outlook 2026, as reported by electrive.")},
    {"id": "now-de", "scope": "DE", "metric": "bev", "year": 2030, "basis": "carmakers",
     "value": passport(0.60, "share of new cars, BEV", "now_cleanroom", confidence="medium", note="Carmakers' own plans (survey July to September 2025): about 1.8 million BEVs; PHEVs fall to about 225,000.")},
    {"id": "te-eu", "scope": "EU", "metric": "bev", "year": 2030, "basis": "forecast",
     "value": passport(0.525, "share of new cars, BEV", "te_progress26", low=0.45, high=0.60, note="EU, current CO2 rules (three-year averaging ends 2027).")},
    {"id": "te-eu-package", "scope": "EU", "metric": "bev", "year": 2030, "basis": "forecast",
     "value": passport(0.40, "share of new cars, BEV", "te_progress26", low=0.30, high=0.50, note="EU, if the proposed five-year averaging for 2030 becomes law.")},
]
inputs["benchmarks"] = benchmarks

OUT_JSON.write_text(json.dumps(inputs, indent=1, ensure_ascii=False) + "\n")
print("wrote", OUT_JSON.relative_to(ROOT))

# ---------------------------------------------------------------- workbook

from openpyxl.styles import Alignment, Font, PatternFill  # noqa: E402
from openpyxl.utils import get_column_letter  # noqa: E402

wb = openpyxl.Workbook()
HEAD = Font(bold=True, color="FFFFFF")
FILL = PatternFill("solid", fgColor="0F766E")
ASSUME = PatternFill("solid", fgColor="FFF4D6")


def sheet(title, header, rows, widths=None, note=None):
    ws = wb.create_sheet(title)
    r0 = 1
    if note:
        ws.cell(1, 1, note).font = Font(italic=True)
        r0 = 3
    for j, h in enumerate(header, 1):
        c = ws.cell(r0, j, h)
        c.font, c.fill = HEAD, FILL
    for i, row in enumerate(rows, r0 + 1):
        for j, v in enumerate(row, 1):
            c = ws.cell(i, j, v)
            c.alignment = Alignment(vertical="top", wrap_text=isinstance(v, str) and len(v) > 40)
        if "assumption" in row:
            for j in range(1, len(header) + 1):
                ws.cell(i, j).fill = ASSUME
    for j, w in enumerate(widths or [], 1):
        ws.column_dimensions[get_column_letter(j)].width = w
    ws.freeze_panes = ws.cell(r0 + 1, 1)
    return ws


def prow(key, p):
    return [key, p["value"], p["unit"], p["low"], p["high"], p["method"], p["confidence"], p["source"]["publisher"],
            p["source"]["title"], p["source"]["url"], p.get("note", "")]


PH = ["Input", "Value", "Unit", "Low", "High", "Method", "Confidence", "Publisher", "Source", "Link", "Note"]
PW = [38, 12, 26, 10, 10, 11, 11, 18, 40, 40, 70]

readme = wb.active
readme.title = "Read me"
for i, line in enumerate([
    "Tipping Point: model inputs (day 1, TP P6 + P7)",
    f"Built {RETRIEVED} by scripts/data/build_inputs.py from the repo; the app loads the same values from src/data/generated/inputs.json.",
    "All money in real 2025 euros (nominal values deflated with each market's HICP, see the Deflators sheet).",
    "Yellow rows are assumptions: each says why in the Note column and has a low/high range for sensitivities.",
    "Check: scan each sheet and flag any value your gut disagrees with. The open doubts are listed in docs/data-report.md.",
    "Sheets: Registrations, Energy, Vehicles, Common, Markets, Taxes, Grants, Company cars, Deflators.",
], 1):
    readme.cell(i, 1, line).font = Font(bold=(i == 1), size=14 if i == 1 else 11)
readme.column_dimensions["A"].width = 140

sheet("Registrations", ["Market", "Year", "ICE", "of which petrol", "diesel", "other fuels", "FHEV (incl. mild)", "PHEV", "BEV", "Total", "BEV share", "Source"],
      [[m, int(y), r["ICE"], r["petrol"], r["diesel"], r["other"], r["FHEV"], r["PHEV"], r["BEV"], r["total"], round(r["BEV"] / r["total"], 4), r["source"]["title"]]
       for m in MARKETS for y, r in registrations[m].items()],
      [8, 6, 11, 13, 11, 11, 15, 10, 10, 11, 10, 70],
      note="ACEA full-year releases. HEV includes mild hybrids; the model's FHEV is this whole group (doubt D1).")

erows = []
for m in MARKETS:
    for fuel in ("petrol", "diesel"):
        for y, p in energy[m][fuel]["history"].items():
            erows.append(prow(f"{m} {fuel} {y}", p))
    for y, p in energy[m]["homeElectricity"]["history"].items():
        erows.append(prow(f"{m} home electricity {y}", p))
    erows.append(prow(f"{m} public AC", energy[m]["publicAC"]))
    erows.append(prow(f"{m} public DC", energy[m]["publicDC"]))
sheet("Energy", PH, erows, PW, note="Base year 2025. Fuel in 2026 runs 15-20% higher because of the Middle East conflict and the Strait of Hormuz closure; the model assumes prices return to 2025 levels and keeps 2026 as a fuel-shock scenario.")

vrows = []
for c in CLASSES:
    for pt in POWERTRAINS:
        v = vehicles[c][pt]
        if v is None:
            vrows.append([f"{c} {pt}", "not offered", "", "", "", "", "", "", "", "", "Share is exactly 0 (domain invariant 7)."])
            continue
        for k, p in v.items():
            if p:
                vrows.append(prow(f"{c} {pt} {k}", p))
for pt, p in priceTrend.items():
    vrows.append(prow(f"price trend {pt}", p))
sheet("Vehicles", PH, vrows, PW)


def flatten(prefix, d, out):
    if isinstance(d, dict) and "value" in d and "unit" in d:
        out.append(prow(prefix, d))
    elif isinstance(d, dict):
        for k, v in d.items():
            flatten(f"{prefix} {k}".strip(), v, out)


crow = []
flatten("", common, crow)
sheet("Common", PH, crow, PW)
mrow = []
for m in MARKETS:
    flatten(m, {k: v for k, v in markets[m].items() if k != "name"}, mrow)
sheet("Markets", PH, mrow, PW)

trows = []
for m in MARKETS:
    for kind in ("registration", "annual"):
        for y in TAXYEARS:
            for c in CLASSES:
                trows.append([m, kind, int(y), c] + [taxes[m][kind][y][c][pt] for pt in POWERTRAINS] + [TAX_NOTES[m]])
sheet("Taxes", ["Market", "Tax", "Year", "Class", "ICE", "FHEV", "PHEV", "BEV", "Rule"], trows, [8, 13, 6, 10, 10, 10, 10, 10, 110],
      note="EUR per car (registration, one-off) or per year (annual), from each market's rules applied to the reference vehicles.")
sheet("Grants", ["Market", "Start", "End", "BEV (EUR)", "PHEV (EUR)", "Gross price cap", "Gross price floor", "Buyer", "Reach", "End notice", "Confidence", "Note", "Source", "Link"],
      [[g["market"], g["start"], g["end"], g["bev"], g["phev"], g["priceCapGross"], g["priceFloorGross"], g["buyer"], g["reach"], g["endNotice"], g["confidence"], g["note"], g["source"]["title"], g["source"]["url"]] for g in grants],
      [8, 11, 11, 10, 10, 14, 9, 8, 11, 90, 40, 40], note="Nominal euros at the time; the model deflates them. Amounts are for the typical eligible private buyer.")
sheet("Company cars", ["Market", "BIK ICE", "BIK FHEV", "BIK PHEV", "BIK BEV", "BEV cap (gross)", "Deductible", "Confidence", "Rule"],
      [[m, company[m]["bikRate"]["ICE"], company[m]["bikRate"]["FHEV"], company[m]["bikRate"]["PHEV"], company[m]["bikRate"]["BEV"],
        company[m]["bevCapGross"], json.dumps(company[m]["deductible"]), company[m]["confidence"], company[m]["note"]] for m in MARKETS],
      [8, 9, 9, 9, 9, 14, 30, 11, 110], note="Taxable benefit per year as a share of gross list price (Italy: of the ACI 15,000 km cost).")
sheet("Deflators", ["Market"] + [str(y) for y in YEARS], [[m] + [deflators[m][str(y)] for y in YEARS] for m in MARKETS],
      [8] + [9] * len(YEARS), note="Multiply nominal euros of a year by this factor to get real 2025 euros (Eurostat HICP, all items).")

OUT_XLSX.parent.mkdir(parents=True, exist_ok=True)
wb.save(OUT_XLSX)
print("wrote", OUT_XLSX.relative_to(ROOT))
sys.exit(0)
