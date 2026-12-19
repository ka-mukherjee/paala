// Every short UI label, in English and Hindi. The language lives in the `lang` cookie:
// server components read it with getLang() (lib/lang.ts), client components get `lang` as a prop.
// Numbers, field IDs, village names, °C and chart axis numbers are never translated.
import { CROP_LABEL, messageGloss } from "./messages";
import type { Action } from "./types";

export type Lang = "en" | "hi";
export const LANGS: Lang[] = ["en", "hi"];
export const LANG_COOKIE = "lang";
export const toLang = (v: string | undefined | null): Lang => (v === "hi" ? "hi" : "en");

/** A sentence with emphasis: plain strings, {b} for bold, {code} for code. Rendered by components/Rich.tsx. */
export type RichText = (string | { b: string } | { code: string })[];

const pct = (p: number) => `${Math.round(p * 100)}%`;
const deg = (t: number) => `${t.toFixed(1)} °C`;

type StepArgs = {
  crop: string; stage: string; das: number | null | undefined; threshold: number;
};
type ForecastArgs = {
  tmin: number; spread: number | null | undefined; ensemble: boolean; below: number; total: number; threshold: number;
};
type BiasArgs = { a: number; b: number; tmin: number; corrected: number; sigma: number; pairs: string };
type CostArgs = {
  costRatio: number; pFrost: number; cannotIrrigate: boolean; verdict: "alert" | "allClear" | "silent"; first: string | null;
};

const EN_ACTIONS: Record<Action, string> = {
  ALERT: "Alert", UPDATE: "Late alert (5 PM)", ALL_CLEAR: "All-clear", QUIET: "Silent",
};
const HI_ACTIONS: Record<Action, string> = {
  ALERT: "चेतावनी", UPDATE: "देर से चेतावनी (शाम 5 बजे)", ALL_CLEAR: "खतरा टला", QUIET: "कोई संदेश नहीं",
};

const HI_CROPS: Record<string, string> = { mustard: "सरसों", potato: "आलू", gram: "चना", wheat: "गेहूं" };
const HI_STAGES: Record<string, string> = {
  vegetative: "बढ़वार", tillering: "कल्ले निकलना", jointing: "गाँठ बनना", heading: "बाली निकलना",
  flowering: "फूल आना", "pod filling": "फली में दाना भरना", "tuber bulking": "कंद बढ़ना", maturity: "पकाव",
};
const HI_DELIVERY: Record<string, string> = { sent: "भेजा गया", delivered: "पहुँचा", read: "पढ़ा गया", FAILED: "नहीं पहुँचा" };

const en = {
  meta: {
    title: "Paala · पाला: the frost call before sunset",
    description: "Frost decisions for rabi fields, sent as Hindi WhatsApp alerts only when protection is worth it.",
    backtestTitle: "Does it work? · Paala backtest",
    joinTitle: "Join Paala on WhatsApp",
  },
  nav: { tonight: "Tonight", backtest: "Does it work?", join: "Join", language: "Language" },
  footer: {
    forecasts: "Forecasts:",
    truth: "Station truth: NOAA GSOD via the Registry of Open Data on AWS",
    map: "Map: Amazon Location Service or OpenFreeMap © OpenStreetMap",
  },

  home: {
    title: "The frost call that comes before sunset",
    intro: "Every afternoon Paala decides, field by field, whether tonight's frost risk is worth a light irrigation, and tells only those farmers, in Hindi, on WhatsApp.",
    nightOf: (date: string): RichText => ["Night of ", { b: date }, "."],
    nightInput: "Night",
    show: "Show",
  },
  views: {
    live: { label: "Live", note: "Decisions and deliveries from the deployed backend." },
    tonight: {
      label: "Tonight's forecast",
      note: "40 demo fields scored on this machine from the live 51-member ECMWF ensemble (scripts/preview_tonight.py). Nothing was sent.",
    },
    replay: {
      label: "Replay: 15 Dec 2024",
      note: "The coldest night in the forecast archive for this belt, replayed from the ECMWF forecast issued the day before. Nothing was sent.",
    },
  },

  tiles: {
    fields: "Fields scored", alertsSent: "Alerts sent", alertsWould: "Alerts (would send)",
    watch: "On watch for 5 PM", deliveredReplied: "Delivered · replied", coldest: "Coldest forecast",
  },
  sections: { map: "Risk map", why: "Why this decision", log: "Alert log" },
  emptyNight: "No decisions for this night yet. The 2:30 PM run writes them.",

  risk: { high: "Protect", watch: "Watch", low: "Low" },
  actions: EN_ACTIONS,
  crop: (c: string) => c,
  cropFull: (c: string) => CROP_LABEL[c] ?? c,
  stage: (s: string) => s,
  delivery: (d: string) => d,

  map: { aria: "Map of fields coloured by frost risk" },
  log: {
    field: "Field", cropStage: "Crop · stage", minC: "Min °C", pFrost: "P(frost)", risk: "Risk", decision: "Decision",
    whatsapp: "WhatsApp", reply: "Reply", morning: "Morning",
    irrigated: "Irrigated", couldnt: "Couldn't", frost: "Frost", noFrost: "No frost",
    showAll: (n: number) => `Show all ${n} fields`, showFewer: "Show fewer",
  },

  why: {
    pick: "Select a field on the map or in the log.",
    cell: "cell",
    stageTitle: "Crop stage sets the danger temperature",
    stage: (o: StepArgs): RichText => [
      `${o.crop}, `, { b: o.stage }, o.das != null ? ` (day ${o.das} after sowing)` : "",
      ": damage once the 2 m minimum falls to ", { b: deg(o.threshold) },
      ". Leaves run 2–4 °C colder than the sensor on a clear night.",
    ],
    forecastTitle: (members: number, ensemble: boolean) => (ensemble ? `${members} ECMWF ensemble members` : "ECMWF forecast (day before)"),
    forecast: (o: ForecastArgs): RichText => [
      "Tonight's minimum: ", { b: deg(o.tmin) },
      o.ensemble && o.spread != null ? ` ± ${o.spread.toFixed(1)} °C spread` : "", ".",
      o.ensemble ? ` ${o.below} of ${o.total} members go below ${deg(o.threshold)}.` : "",
    ],
    biasTitle: "Corrected for this region's forecast bias",
    bias: (o: BiasArgs): RichText => [
      `${o.a.toFixed(2)} + ${o.b.toFixed(2)} × ${o.tmin.toFixed(1)} = `, { b: deg(o.corrected) },
      `, typically off by ±${o.sigma.toFixed(1)} °C (fitted on ${o.pairs} station-nights).`,
    ],
    chanceTitle: "Calibrated chance of frost",
    chance: (threshold: number, p: number, recheck: number | null | undefined): RichText => [
      `P(minimum ≤ ${deg(threshold)}) = `, { b: pct(p) }, recheck != null ? ` · 5 PM re-check: ${pct(recheck)}` : "",
    ],
    costTitle: "Cost-loss rule",
    cost: (o: CostArgs): RichText => [
      `Irrigating costs ${pct(o.costRatio)} of the crop it protects`,
      o.cannotIrrigate ? " (no irrigation here, so protection costs more)" : "",
      `. Alert only if P ≥ ${pct(o.costRatio)}: ${pct(o.pFrost)} ${o.pFrost >= o.costRatio ? "≥" : "<"} ${pct(o.costRatio)} → `,
      { b: { alert: "send the alert", allClear: "stand the alert down", silent: "stay silent tonight" }[o.verdict] },
      o.first ? ` (2:30 PM said ${o.first})` : "", ".",
    ],
    messageHeading: "WhatsApp to the farmer",
    gloss: (action: Action, p: number) => {
      const g = messageGloss(action, p);
      return g ? `${g} Plus a Hindi voice note.` : null;
    },
    noMessage: "No message tonight. Paala stays silent when protecting isn't worth it.",
    delivery: (d: string, voice: boolean): RichText => ["Delivery: ", { b: d }, voice ? " (with voice note)" : "", ". "],
    reply: (irrigated: boolean): RichText => ["Reply: ", { b: irrigated ? "irrigated" : "couldn't irrigate" }, ". "],
    morning: (frost: boolean): RichText => ["Next morning: ", { b: frost ? "frost seen" : "no frost" }, "."],
  },

  history: {
    title: (n: number) => `Last ${n} nights`,
    headers: ["Night", "Fields", "Alerts", "All-clear", "Delivered", "Irrigated", "Couldn't", "Frost seen", "No frost"],
  },

  backtest: {
    title: "Does it work?",
    intro: (stations: number, method: string, threshold: number) =>
      `We replayed every Dec–Feb night we could (February 2024 and winter 2024-25) at ${stations} plains weather ` +
      `stations. Each night was judged by a calibration that never saw that week (${method}). A night counts as cold ` +
      `when the station minimum fell to ${threshold} °C or below. Weather stations sit in towns, and open fields run ` +
      `colder, so that is a ground-frost night in the fields. The comparison is the obvious rule: alert when the raw ` +
      `forecast minimum is below ${threshold} °C.`,
    caught: "Cold nights caught", value: "Economic value", brier: "Brier skill vs climatology", scored: "Station-nights scored",
    rawRule: (v: string) => `raw rule ${v}`, noSkill: "0 = no skill", noaa: (n: number) => `${n} NOAA stations`,
    valueTitle: "Worth acting on, where protection is cheap",
    valueText: "Paala beats the raw rule at every cost ratio from 0.05 to 0.45. When protection is expensive, Paala stays silent (value 0), while the raw rule keeps alerting and costs farmers money.",
    honestTitle: "Its percentages mean what they say",
    honestText: (observed: string) =>
      `Nights Paala called 20–30% turned cold ${observed} of the time. Points near the dashed line are honest probabilities.`,
    tableTitle: (costRatio: number) => `At C/L = ${costRatio}, by danger temperature`,
    tableHeaders: ["Cold night = min ≤", "Cold nights", "Paala caught", "Paala false alarms", "Paala value", "Raw rule caught", "Raw rule value"],
    tableNote: "Below 3 °C there were too few cold nights at these stations to score.",
    method: "Method",
    methodText: (model: string, lead: string, truth: string, a: number, b: number, sigma: number) =>
      `Forecast: ${model}, ${lead}. Truth: ${truth}. Calibration shipped to the Lambda: observed = ${a} + ${b} × forecast, σ = ${sigma} °C.`,
    biasText: (bias: string, mae: number) => `Raw forecast bias ${bias} °C; mean absolute error ${mae} °C.`,
    robustness: "Robustness",
    robustnessText:
      "The backtest reproduces exactly from a fresh download of all the data. Redrawing whole weeks 2,000 times, Paala beats the raw rule in 98% of draws, " +
      "but the size of the lead (0.03 to 0.24) is uncertain. The lead rests on two stations: Paala wins at 3 of 21 (Churu, Amritsar, Hisar), ties at 16 and trails at 2. " +
      "Calibrated on one winter and tested on the other, it wins on 2024-25 but loses slightly on February 2024, which had only 11 cold nights.",
    robustnessLink: "All robustness checks",
    limits: "Limits",
    limitsText: (n: number) =>
      `${n} cold nights in two partial winters is a small sample. Station minimums are a proxy for frost on a field. ` +
      "The calibration is pooled across stations. The 7:30 AM farmer reports are there to replace both proxies with field truth.",
    stations: "Stations",
    stationHeaders: ["Station", "Nights", "Cold"],
  },

  charts: {
    tableView: "Table view",
    paala: "Paala",
    rawRule: "Raw rule",
    value: {
      aria: "Economic value of Paala and of the raw-forecast rule across cost ratios",
      paalaSeries: "Paala (calibrated + cost-loss)",
      rawSeries: "Raw forecast min < 4 °C",
      xTitle: "Cost ratio C/L (protection cost ÷ crop loss)",
      marked: (m: number) => `default ${m}`,
      offScale: "off scale",
      caption: "1 = as valuable as a perfect forecast; 0 = no better than always or never protecting. Values below −1 are clipped.",
    },
    reliability: {
      aria: "Reliability diagram",
      honest: "perfectly honest",
      xTitle: "Paala said",
      yTitle: "Cold night happened",
      bin: (a: number, b: number) => `Forecast ${a}–${b}%`,
      said: (p: number) => `Paala said ${p}% on average`,
      happened: (p: number) => `Happened ${p}% of the time`,
      nights: (n: number, few: boolean) => `${n} station-nights${few ? " (few: noisy)" : ""}`,
      caption: (min: number, counts: string) => `Hollow dots: fewer than ${min} station-nights in that bin (${counts}), too few to judge.`,
      headers: ["Bin", "Said", "Happened", "Nights"],
    },
  },

  join: {
    title: "Join Paala on WhatsApp",
    intro: "Scan the code with a phone camera. WhatsApp opens with the join message already typed: press send, then answer four short questions in Hindi. After that Paala writes only on nights when frost is worth acting on.",
    qrAria: (number: string, code: string) => `QR code: opens WhatsApp to ${number} with "${code}" typed`,
    open: "Open WhatsApp",
    number: "Number",
    message: "Message",
    computer: "On a computer? Send that message to that number from your phone's WhatsApp.",
    notConfigured: "Not configured yet",
    notConfiguredText: "The WhatsApp number for sign-up hasn't been set on this deployment. Please check back soon, or ask the team for the number.",
    operators: (a: string, b: string): RichText => ["Operators: set ", { code: a }, " and ", { code: b }, "."],
    stepsTitle: "Then answer in WhatsApp",
    trial: "Trial",
    trialText: "During the hackathon this runs on Twilio's WhatsApp sandbox: only numbers added by the team receive messages.",
  },
};

export type Dict = typeof en;

const hi: Dict = {
  meta: {
    title: "पाला · Paala: सूरज ढलने से पहले पाले की खबर",
    description: "रबी के खेतों के लिए पाले का फ़ैसला: हिंदी में WhatsApp चेतावनी, सिर्फ़ तब जब बचाव का खर्च वसूल हो।",
    backtestTitle: "क्या यह काम करता है? · पाला बैकटेस्ट",
    joinTitle: "WhatsApp पर पाला से जुड़ें",
  },
  nav: { tonight: "आज रात", backtest: "क्या यह काम करता है?", join: "जुड़ें", language: "भाषा" },
  footer: {
    forecasts: "पूर्वानुमान:",
    truth: "मौसम केंद्रों के आँकड़े: NOAA GSOD, AWS के Registry of Open Data से",
    map: "नक्शा: Amazon Location Service या OpenFreeMap © OpenStreetMap",
  },

  home: {
    title: "सूरज ढलने से पहले पाले की खबर",
    intro: "हर दोपहर पाला हर खेत के लिए तय करता है कि आज रात पाले का खतरा हल्की सिंचाई के लायक है या नहीं, और सिर्फ़ उन्हीं किसानों को WhatsApp पर हिंदी में बताता है।",
    nightOf: (date: string): RichText => [{ b: date }, " की रात।"],
    nightInput: "रात",
    show: "दिखाएँ",
  },
  views: {
    live: { label: "लाइव", note: "चालू सिस्टम के फ़ैसले और भेजे गए संदेश।" },
    tonight: {
      label: "आज रात का पूर्वानुमान",
      note: "40 डेमो खेत, ECMWF के 51 सदस्यों वाले ताज़ा पूर्वानुमान से इसी मशीन पर आँके गए (scripts/preview_tonight.py)। कोई संदेश नहीं भेजा गया।",
    },
    replay: {
      label: "रीप्ले: 15 दिसंबर 2024",
      note: "इस इलाके के पूर्वानुमान रिकॉर्ड की सबसे ठंडी रात, एक दिन पहले जारी ECMWF पूर्वानुमान से दोबारा चलाई गई। कोई संदेश नहीं भेजा गया।",
    },
  },

  tiles: {
    fields: "आँके गए खेत", alertsSent: "भेजी गई चेतावनियाँ", alertsWould: "चेतावनियाँ (जो भेजी जातीं)",
    watch: "शाम 5 बजे तक नज़र में", deliveredReplied: "पहुँचे · जवाब आए", coldest: "सबसे ठंडा पूर्वानुमान",
  },
  sections: { map: "खतरे का नक्शा", why: "यह फ़ैसला क्यों", log: "चेतावनी रजिस्टर" },
  emptyNight: "इस रात के फ़ैसले अभी नहीं आए। ये दोपहर 2:30 बजे की जाँच में बनते हैं।",

  risk: { high: "बचाव करें", watch: "नज़र रखें", low: "कम" },
  actions: HI_ACTIONS,
  crop: (c: string) => HI_CROPS[c] ?? c,
  cropFull: (c: string) => HI_CROPS[c] ?? c,
  stage: (s: string) => HI_STAGES[s] ?? s,
  delivery: (d: string) => HI_DELIVERY[d] ?? d,

  map: { aria: "पाले के खतरे के हिसाब से रंगे खेतों का नक्शा" },
  log: {
    field: "खेत", cropStage: "फसल · अवस्था", minC: "न्यूनतम °C", pFrost: "पाले की संभावना", risk: "खतरा", decision: "फ़ैसला",
    whatsapp: "WhatsApp", reply: "जवाब", morning: "सुबह",
    irrigated: "सिंचाई की", couldnt: "नहीं कर सके", frost: "पाला पड़ा", noFrost: "पाला नहीं पड़ा",
    showAll: (n: number) => `सभी ${n} खेत दिखाएँ`, showFewer: "कम दिखाएँ",
  },

  why: {
    pick: "नक्शे पर या रजिस्टर में कोई खेत चुनें।",
    cell: "ग्रिड",
    stageTitle: "फसल की अवस्था से खतरे का तापमान तय होता है",
    stage: (o: StepArgs): RichText => [
      `${o.crop}, `, { b: o.stage }, o.das != null ? ` (बुवाई के ${o.das} दिन बाद)` : "",
      ": 2 मीटर पर न्यूनतम तापमान ", { b: deg(o.threshold) },
      " तक गिरते ही नुकसान। साफ़ रात में पत्तियाँ सेंसर से 2–4 °C ज़्यादा ठंडी रहती हैं।",
    ],
    forecastTitle: (members: number, ensemble: boolean) => (ensemble ? `ECMWF के ${members} पूर्वानुमान (एन्सेम्बल)` : "ECMWF पूर्वानुमान (एक दिन पहले का)"),
    forecast: (o: ForecastArgs): RichText => [
      "आज रात का न्यूनतम: ", { b: deg(o.tmin) },
      o.ensemble && o.spread != null ? ` ± ${o.spread.toFixed(1)} °C का फैलाव` : "", "।",
      o.ensemble ? ` ${o.total} में से ${o.below} पूर्वानुमान ${deg(o.threshold)} से नीचे जाते हैं।` : "",
    ],
    biasTitle: "इस इलाके की पूर्वानुमान-चूक का सुधार",
    bias: (o: BiasArgs): RichText => [
      `${o.a.toFixed(2)} + ${o.b.toFixed(2)} × ${o.tmin.toFixed(1)} = `, { b: deg(o.corrected) },
      `, आम तौर पर ±${o.sigma.toFixed(1)} °C ऊपर-नीचे (${o.pairs} स्टेशन-रातों के आँकड़ों से)।`,
    ],
    chanceTitle: "पाले की परखी हुई संभावना",
    chance: (threshold: number, p: number, recheck: number | null | undefined): RichText => [
      `P(न्यूनतम ≤ ${deg(threshold)}) = `, { b: pct(p) }, recheck != null ? ` · शाम 5 बजे दोबारा जाँच: ${pct(recheck)}` : "",
    ],
    costTitle: "खर्च और नुकसान का नियम",
    cost: (o: CostArgs): RichText => [
      `सिंचाई का खर्च, बचने वाली फसल का ${pct(o.costRatio)} है`,
      o.cannotIrrigate ? " (यहाँ सिंचाई नहीं हो सकती, इसलिए बचाव महँगा है)" : "",
      `। चेतावनी तभी जब P ≥ ${pct(o.costRatio)}: ${pct(o.pFrost)} ${o.pFrost >= o.costRatio ? "≥" : "<"} ${pct(o.costRatio)} → `,
      { b: { alert: "चेतावनी भेजें", allClear: "चेतावनी वापस लें", silent: "आज रात कोई संदेश नहीं" }[o.verdict] },
      o.first ? ` (दोपहर 2:30 बजे का फ़ैसला: ${o.first})` : "", "।",
    ],
    messageHeading: "किसान को WhatsApp संदेश",
    gloss: (action: Action) => (action === "QUIET" ? null : "साथ में हिंदी में आवाज़ वाला नोट भी।"),
    noMessage: "आज रात कोई संदेश नहीं। जब बचाव का खर्च वसूल न हो, पाला चुप रहता है।",
    delivery: (d: string, voice: boolean): RichText => ["संदेश: ", { b: d }, voice ? " (आवाज़ वाले नोट के साथ)" : "", "। "],
    reply: (irrigated: boolean): RichText => ["जवाब: ", { b: irrigated ? "सिंचाई कर दी" : "सिंचाई नहीं कर सके" }, "। "],
    morning: (frost: boolean): RichText => ["अगली सुबह: ", { b: frost ? "पाला दिखा" : "पाला नहीं दिखा" }, "।"],
  },

  history: {
    title: (n: number) => `पिछली ${n} रातें`,
    headers: ["रात", "खेत", "चेतावनियाँ", "खतरा टला", "पहुँचे", "सिंचाई की", "नहीं कर सके", "पाला दिखा", "पाला नहीं"],
  },

  backtest: {
    title: "क्या यह काम करता है?",
    intro: (stations: number, method: string, threshold: number) =>
      `हमने ${stations} मैदानी मौसम केंद्रों पर दिसंबर–फ़रवरी की हर उपलब्ध रात (फ़रवरी 2024 और सर्दी 2024-25) दोबारा चलाई। ` +
      `हर रात को ऐसे कैलिब्रेशन से परखा गया जिसने वह हफ़्ता कभी नहीं देखा था (${method})। रात को ठंडी तब माना गया ` +
      `जब केंद्र का न्यूनतम तापमान ${threshold} °C या उससे नीचे गया। मौसम केंद्र कस्बों में होते हैं और खुले खेत उनसे ` +
      `ज़्यादा ठंडे रहते हैं, इसलिए खेतों में यह ज़मीनी पाले की रात है। तुलना सीधे नियम से है: जब पूर्वानुमान का ` +
      `न्यूनतम ${threshold} °C से नीचे हो, तब चेतावनी दो।`,
    caught: "पकड़ी गई ठंडी रातें", value: "आर्थिक फ़ायदा", brier: "ब्रायर स्किल (सामान्य मौसम के मुकाबले)", scored: "परखी गई स्टेशन-रातें",
    rawRule: (v: string) => `सीधा नियम ${v}`, noSkill: "0 = कोई फ़ायदा नहीं", noaa: (n: number) => `${n} NOAA केंद्र`,
    valueTitle: "जहाँ बचाव सस्ता है, वहाँ भरोसे लायक",
    valueText: "0.05 से 0.45 तक हर खर्च-अनुपात पर पाला सीधे नियम से बेहतर है। जब बचाव महँगा हो, पाला चुप रहता है (फ़ायदा 0), जबकि सीधा नियम चेतावनी देता रहता है और किसानों का पैसा खर्च कराता है।",
    honestTitle: "इसके प्रतिशत सच बताते हैं",
    honestText: (observed: string) =>
      `जिन रातों को पाला ने 20–30% कहा, उनमें से ${observed} रातें सच में ठंडी निकलीं। टूटी रेखा के पास के बिंदु यानी सही संभावना।`,
    tableTitle: (costRatio: number) => `C/L = ${costRatio} पर, खतरे के तापमान के हिसाब से`,
    tableHeaders: ["ठंडी रात = न्यूनतम ≤", "ठंडी रातें", "पाला ने पकड़ीं", "पाला की झूठी चेतावनी", "पाला का फ़ायदा", "सीधे नियम ने पकड़ीं", "सीधे नियम का फ़ायदा"],
    tableNote: "3 °C से नीचे इन केंद्रों पर इतनी कम ठंडी रातें थीं कि परखना संभव नहीं था।",
    method: "तरीका",
    methodText: (model: string, lead: string, truth: string, a: number, b: number, sigma: number) =>
      `पूर्वानुमान: ${model}, ${lead}। असली तापमान: ${truth}। Lambda में भेजा गया कैलिब्रेशन: असली = ${a} + ${b} × पूर्वानुमान, σ = ${sigma} °C।`,
    biasText: (bias: string, mae: number) => `सीधे पूर्वानुमान का झुकाव ${bias} °C; औसत अंतर ${mae} °C।`,
    robustness: "नतीजे कितने पक्के",
    robustnessText:
      "सारा डेटा दोबारा डाउनलोड करके चलाने पर बैकटेस्ट हूबहू वही नतीजे देता है। पूरे-पूरे हफ़्ते 2,000 बार दोबारा चुनने पर 98% बार पाला सीधे नियम से बेहतर रहा, " +
      "पर बढ़त कितनी है (0.03 से 0.24), यह पक्का नहीं। यह बढ़त दो केंद्रों से आती है: 21 में से 3 केंद्रों (चूरू, अमृतसर, हिसार) पर पाला आगे है, 16 पर बराबर और 2 पर पीछे। " +
      "एक सर्दी पर कैलिब्रेट करके दूसरी पर परखने पर 2024-25 में पाला जीतता है, पर फ़रवरी 2024 में, जहाँ सिर्फ़ 11 ठंडी रातें थीं, थोड़ा पीछे रहता है।",
    robustnessLink: "सारी जाँचें (अंग्रेज़ी में)",
    limits: "सीमाएँ",
    limitsText: (n: number) =>
      `दो अधूरी सर्दियों में ${n} ठंडी रातें छोटा नमूना है। केंद्र का न्यूनतम तापमान खेत के पाले का सिर्फ़ अंदाज़ा है। ` +
      "कैलिब्रेशन सब केंद्रों को मिलाकर बना है। सुबह 7:30 बजे किसानों के जवाब इन दोनों अंदाज़ों की जगह खेत की असली जानकारी देंगे।",
    stations: "मौसम केंद्र",
    stationHeaders: ["केंद्र", "रातें", "ठंडी"],
  },

  charts: {
    tableView: "तालिका देखें",
    paala: "पाला",
    rawRule: "सीधा नियम",
    value: {
      aria: "अलग-अलग खर्च-अनुपात पर पाला और सीधे नियम का आर्थिक फ़ायदा",
      paalaSeries: "पाला (कैलिब्रेटेड + खर्च-नुकसान नियम)",
      rawSeries: "पूर्वानुमान का न्यूनतम < 4 °C",
      xTitle: "खर्च-अनुपात C/L (बचाव का खर्च ÷ फसल का नुकसान)",
      marked: (m: number) => `तय ${m}`,
      offScale: "पैमाने से बाहर",
      caption: "1 = बिलकुल सही पूर्वानुमान जितना फ़ायदा; 0 = हमेशा बचाव करने या कभी न करने से बेहतर नहीं। −1 से कम मान काट दिए गए हैं।",
    },
    reliability: {
      aria: "भरोसे का चार्ट",
      honest: "बिलकुल सही",
      xTitle: "पाला ने कहा",
      yTitle: "ठंडी रात हुई",
      bin: (a: number, b: number) => `पूर्वानुमान ${a}–${b}%`,
      said: (p: number) => `पाला ने औसतन ${p}% कहा`,
      happened: (p: number) => `${p}% बार सच हुआ`,
      nights: (n: number, few: boolean) => `${n} स्टेशन-रातें${few ? " (कम: भरोसा कम)" : ""}`,
      caption: (min: number, counts: string) => `खोखले बिंदु: उस खाने में ${min} से कम स्टेशन-रातें (${counts}), परखने के लिए बहुत कम।`,
      headers: ["खाना", "कहा", "हुआ", "रातें"],
    },
  },

  join: {
    title: "WhatsApp पर पाला से जुड़ें",
    intro: "फ़ोन के कैमरे से कोड स्कैन करें। WhatsApp में जुड़ने का संदेश पहले से लिखा मिलेगा: उसे भेजें, फिर हिंदी में चार छोटे सवालों के जवाब दें। उसके बाद पाला सिर्फ़ उन्हीं रातों को संदेश भेजेगा जब पाले से बचाव ज़रूरी हो।",
    qrAria: (number: string, code: string) => `QR कोड: WhatsApp में ${number} के लिए "${code}" लिखा हुआ खोलता है`,
    open: "WhatsApp खोलें",
    number: "नंबर",
    message: "संदेश",
    computer: "कंप्यूटर पर हैं? अपने फ़ोन के WhatsApp से यही संदेश इसी नंबर पर भेजें।",
    notConfigured: "अभी तैयार नहीं",
    notConfiguredText: "इस साइट पर जुड़ने का WhatsApp नंबर अभी सेट नहीं हुआ है। कृपया थोड़ी देर बाद देखें, या टीम से नंबर पूछें।",
    operators: (a: string, b: string): RichText => ["संचालक: ", { code: a }, " और ", { code: b }, " सेट करें।"],
    stepsTitle: "फिर WhatsApp में जवाब दें",
    trial: "ट्रायल",
    trialText: "हैकथॉन के दौरान यह Twilio के WhatsApp सैंडबॉक्स पर चल रहा है: सिर्फ़ टीम के जोड़े गए नंबरों पर ही संदेश आते हैं।",
  },
};

export const DICT: Record<Lang, Dict> = { en, hi };
export const t = (lang: Lang): Dict => DICT[lang];

/**
 * Join page content that is shown in both languages side by side, whichever is chosen: the scan hint and the
 * questions farmers answer, worded after TEXT in backend/src/webhook/conversation.ts.
 */
export const JOIN_SCAN = {
  hi: "कैमरे से स्कैन करें, फिर WhatsApp में लिखा संदेश भेज दें।",
  en: "Scan with the camera, then send the message WhatsApp has typed.",
};
export const JOIN_STEPS: { hi: string; en: string }[] = [
  { hi: "खेत में खड़े होकर अपनी लोकेशन भेजें: 📎 → Location।", en: "Standing in the field, send your location pin: 📎 → Location." },
  { hi: "खेत में कौन सी फसल है? 1 = सरसों, 2 = आलू, 3 = चना, 4 = गेहूं", en: "Pick the crop: 1 mustard, 2 potato, 3 gram, 4 wheat." },
  { hi: "बुवाई को कितने दिन हुए? सिर्फ़ संख्या लिखें, जैसे 45 (या तारीख, जैसे 25/10)।", en: "Days since sowing, such as 45, or the sowing date, such as 25/10." },
  { hi: "ज़रूरत पड़ने पर क्या आप शाम को हल्की सिंचाई कर सकते हैं? 1 = हाँ, 2 = नहीं", en: "Can you give a light irrigation tonight if needed? 1 yes, 2 no." },
  {
    hi: "हो गया! ✅ जिस रात पाले का खतरा होगा, दोपहर 2:30 बजे संदेश आएगा। बाकी रातों को कोई संदेश नहीं आएगा। रोकने के लिए STOP लिखें।",
    en: "Done. Messages come at 2:30 PM, only on nights with real frost risk. Send STOP to stop.",
  },
];
