// One dashboard row: a Decision item (docs/contracts.md) plus the field's rounded location.
// Produced by the API (backend/src/api/app.py) or, without AWS, by backend/scripts/preview_tonight.py.

export type Action = "ALERT" | "QUIET" | "UPDATE" | "ALL_CLEAR";

export interface FieldDecision {
  fieldId: string;
  nightDate: string; // YYYY-MM-DD
  cellId: string;
  village: string;
  lat: number | null;
  lon: number | null;
  crop: string;
  stage: string;
  daysAfterSowing?: number | null;
  canIrrigate?: boolean;
  threshold: number; // °C at 2 m below which this crop stage is damaged
  tminForecast: number; // ensemble-mean night minimum, °C
  tminSpread?: number; // ensemble standard deviation, °C
  pFrost: number; // calibrated probability of a minimum at or below threshold, 0..1
  pEnsemble?: number; // raw share of members below threshold (shown, not used to decide)
  membersBelow: number;
  membersTotal: number;
  costRatio: number; // C / L: alert when pFrost >= costRatio
  action: Action;
  firstAction?: Action; // what 2:30 PM decided, when 5 PM changed it
  recheckPFrost?: number;
  decidedAt?: string;
  sentAt: string | null;
  delivery: string | null; // sent | delivered | read | FAILED
  voice?: boolean;
  reply: "1" | "2" | null; // 1 = irrigated, 2 = could not
  morningFrost: boolean | null;
}

export interface NightSummary {
  nightDate: string;
  fields: number;
  alerts: number;
  allClear: number;
  sent: number;
  delivered: number;
  irrigated: number;
  couldNot: number;
  frostSeen: number;
  noFrost: number;
}

export interface Calibration {
  a: number;
  b: number;
  sigma: number;
}

export interface Rates {
  hits: number;
  misses: number;
  falseAlarms: number;
  quiet: number;
  hitRate: number | null;
  falseAlarmRatio: number | null;
  brier: number;
  value: number;
}

export interface Backtest {
  generatedAt: string;
  model: string;
  lead: string;
  truth: string;
  method: string;
  threshold: number;
  costRatio: number;
  period: { from: string; to: string; pairs: number; frostNights: number; baseRate: number };
  byThreshold: { threshold: number; frostNights: number; paala: Partial<Rates>; baseline: Partial<Rates> }[];
  calibration: Calibration;
  temperature: { rawBias: number; rawMae: number; calibratedMae: number };
  paala: Rates;
  baseline: Rates;
  brierSkillVsClimatology: number;
  reliability: { bin: [number, number]; n: number; forecast: number; observed: number }[];
  valueCurve: { costRatio: number; paala: number; baseline: number }[];
  stations: { id: string; name: string; lat: number; lon: number; pairs: number; frostNights: number }[];
}
