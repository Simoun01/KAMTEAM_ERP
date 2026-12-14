import type { TargetsMap } from '../types/dashboard';

export const FALLBACK_TARGETS: TargetsMap = {
  NetNewRev1: 420000,    // SET YOUR TARGET (TARGET_NET_NEW_REV)
  CAC1: 14500,           // SET YOUR TARGET (TARGET_CAC)
  OrderCycleDays1: 18,   // SET YOUR TARGET (TARGET_CYCLE_DAYS)
  EBITDA1: 165000,       // SET YOUR TARGET (TARGET_EBITDA)
  RevPerEmployee1: 24000 // SET YOUR TARGET (TARGET_REV_PER_EMP)
};

export interface ThresholdRule {
  kind:
    | 'targetPctHigher'
    | 'targetPctLower'
    | 'minThresholds'
    | 'maxThresholds'
    | 'band'
    | 'absMax'
    | 'momSpikeMax'
    | 'consecutiveNeg'
    | 'channelDominance'
    | 'forecastFloor'
    | 'complianceText'
    | 'headcountPlanPct'
    | 'none';
  green?: number;
  amber?: number;
  bandGreenMin?: number;
  bandGreenMax?: number;
  bandAmberMin?: number;
  bandAmberMax?: number;
  spikePct?: number;
  targetKey?: string;
  staticTarget?: number;
  ruleSummary: string;
}

export const THRESHOLDS: Record<string, ThresholdRule> = {
  // 01 // CGO
  NetNewRev1: {
    kind: 'targetPctHigher',
    targetKey: 'NetNewRev1',
    green: 100,
    amber: 90,
    ruleSummary: 'On Track >= 100% of target · Watch 90–99.9% · Off Track < 90%',
  },
  PipelineRatio1: {
    kind: 'minThresholds',
    staticTarget: 3.0,
    green: 3.0,
    amber: 2.5,
    ruleSummary: 'Target 3.0–4.0x · On Track >= 3.0x · Watch 2.5–2.99x · Off Track < 2.5x',
  },
  WinRatePct1: {
    kind: 'minThresholds',
    staticTarget: 25,
    green: 25,
    amber: 18,
    ruleSummary: 'On Track >= 25.0% · Watch 18.0–24.9% · Off Track < 18.0%',
  },
  AvgDealCycleDays1: {
    kind: 'maxThresholds',
    staticTarget: 30,
    green: 30,
    amber: 45,
    ruleSummary: 'Lower is better · On Track <= 30d · Watch 31–45d · Off Track > 45d',
  },
  CAC1: {
    kind: 'targetPctLower',
    targetKey: 'CAC1',
    green: 100,
    amber: 120,
    ruleSummary: 'Lower is better · On Track <= 100% target · Watch 101–120% · Off Track > 120%',
  },
  LtvCacRatio1: {
    kind: 'minThresholds',
    staticTarget: 3.0,
    green: 3.0,
    amber: 2.0,
    ruleSummary: 'On Track >= 3.0x · Watch 2.0–2.99x · Off Track < 2.0x',
  },
  CacPaybackMonths1: {
    kind: 'maxThresholds',
    staticTarget: 12,
    green: 12,
    amber: 18,
    ruleSummary: 'Lower is better · On Track <= 12 mo · Watch 13–18 mo · Off Track > 18 mo',
  },
  NRRPct1: {
    kind: 'minThresholds',
    staticTarget: 100,
    green: 100,
    amber: 90,
    ruleSummary: 'On Track >= 100.0% · Watch 90.0–99.9% · Off Track < 90.0%',
  },
  GrossChurnPct1: {
    kind: 'maxThresholds',
    staticTarget: 2,
    green: 2,
    amber: 4,
    ruleSummary: 'Lower is better · On Track <= 2.0% · Watch 2.01–4.0% · Off Track > 4.0%',
  },
  ExpansionRev1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Tracked month-over-month',
  },
  TopSegment1: {
    kind: 'none',
    ruleSummary: 'Informational segment leader · No RAG threshold',
  },
  ChannelMix: {
    kind: 'channelDominance',
    amber: 70,
    ruleSummary: 'Watch if Inbound or Outbound exceeds 70% share; balanced otherwise',
  },

  // 02 // COO
  OTDPct1: {
    kind: 'minThresholds',
    staticTarget: 95,
    green: 95,
    amber: 85,
    ruleSummary: 'On Track >= 95.0% · Watch 85.0–94.9% · Off Track < 85.0%',
  },
  OrderCycleDays1: {
    kind: 'targetPctLower',
    targetKey: 'OrderCycleDays1',
    green: 100,
    amber: 120,
    ruleSummary: 'Lower is better · On Track <= 100% target · Watch 101–120% · Off Track > 120%',
  },
  BacklogAgingDays1: {
    kind: 'maxThresholds',
    staticTarget: 14,
    green: 14,
    amber: 30,
    ruleSummary: 'Lower is better · On Track <= 14d · Watch 15–30d · Off Track > 30d',
  },
  UtilizationPct1: {
    kind: 'band',
    bandGreenMin: 70,
    bandGreenMax: 85,
    bandAmberMin: 60,
    bandAmberMax: 90,
    ruleSummary: 'Band target · On Track 70–85% · Watch 60–69.9% or 85.1–90% · Off Track < 60% or > 90%',
  },
  OutputPerEmp1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Tracked month-over-month',
  },
  CapacityVsDemand1: {
    kind: 'band',
    bandGreenMin: 1.0,
    bandGreenMax: 1.2,
    bandAmberMin: 0.9,
    bandAmberMax: 1.4,
    ruleSummary: 'Band target · On Track 1.00–1.20 · Watch 0.90–0.99 or 1.21–1.40 · Off Track < 0.90 or > 1.40',
  },
  DefectRatePct1: {
    kind: 'maxThresholds',
    staticTarget: 2,
    green: 2,
    amber: 5,
    ruleSummary: 'Lower is better · On Track <= 2.0% · Watch 2.01–5.0% · Off Track > 5.0%',
  },
  TicketVolume1: {
    kind: 'momSpikeMax',
    spikePct: 20,
    ruleSummary: 'Watch if volume rises +20% or more vs previous period; On Track otherwise',
  },
  FCRPct1: {
    kind: 'minThresholds',
    staticTarget: 70,
    green: 70,
    amber: 60,
    ruleSummary: 'On Track >= 70.0% · Watch 60.0–69.9% · Off Track < 60.0%',
  },
  CSATScore1: {
    kind: 'minThresholds',
    staticTarget: 90,
    green: 90,
    amber: 80,
    ruleSummary: 'On Track >= 90 · Watch 80–89.9 · Off Track < 80',
  },
  InventoryTurn1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Tracked month-over-month',
  },
  LeadTimeVarDays1: {
    kind: 'maxThresholds',
    staticTarget: 2,
    green: 2,
    amber: 5,
    ruleSummary: 'Lower is better · On Track <= 2d · Watch 2.1–5d · Off Track > 5d',
  },
  VendorRiskAlerts1: {
    kind: 'maxThresholds',
    staticTarget: 0,
    green: 0,
    amber: 2,
    ruleSummary: 'On Track 0 alerts · Watch 1–2 alerts · Off Track >= 3 alerts',
  },

  // 03 // CFO
  CashOnHand1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Liquidity balance',
  },
  MonthlyNetBurn1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Negative value indicates cash generation',
  },
  RunwayMonths1: {
    kind: 'minThresholds',
    staticTarget: 12,
    green: 12,
    amber: 6,
    ruleSummary: 'On Track >= 12 mo · Watch 6–11.9 mo · Off Track < 6 mo',
  },
  FreeCashFlow1: {
    kind: 'consecutiveNeg',
    staticTarget: 0,
    ruleSummary: 'On Track >= $0 · Watch < $0 for 1 period · Off Track < $0 for 2+ consecutive periods',
  },
  GrossMarginPct1: {
    kind: 'minThresholds',
    staticTarget: 50,
    green: 50,
    amber: 40,
    ruleSummary: 'On Track >= 50.0% · Watch 40.0–49.9% · Off Track < 40.0%',
  },
  OpMarginPct1: {
    kind: 'minThresholds',
    staticTarget: 15,
    green: 15,
    amber: 5,
    ruleSummary: 'On Track >= 15.0% · Watch 5.0–14.9% · Off Track < 5.0%',
  },
  EBITDA1: {
    kind: 'targetPctHigher',
    targetKey: 'EBITDA1',
    green: 100,
    amber: 90,
    ruleSummary: 'On Track >= 100% of target · Watch 90–99.9% · Off Track < 90%',
  },
  BudgetVarPct1: {
    kind: 'absMax',
    staticTarget: 5,
    green: 5,
    amber: 10,
    ruleSummary: 'Absolute variance · On Track <= 5.0% · Watch 5.1–10.0% · Off Track > 10.0%',
  },
  ARAgingTotal1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Accounts receivable total',
  },
  DSODays1: {
    kind: 'maxThresholds',
    staticTarget: 45,
    green: 45,
    amber: 60,
    ruleSummary: 'Lower is better · On Track <= 45d · Watch 46–60d · Off Track > 60d',
  },
  APScheduleTotal1: {
    kind: 'none',
    ruleSummary: 'Informational metric · Accounts payable schedule',
  },
  ForecastBase1: {
    kind: 'forecastFloor',
    staticTarget: 0,
    ruleSummary: 'Off Track if Worst-Case forecast < $0; On Track otherwise',
  },
  ForecastBest1: {
    kind: 'none',
    ruleSummary: 'Upside 12-month forecast scenario',
  },
  ForecastWorst1: {
    kind: 'forecastFloor',
    staticTarget: 0,
    ruleSummary: 'Off Track if Worst-Case forecast < $0; On Track otherwise',
  },

  // 04 // CHRO
  HeadcountPlanPct: {
    kind: 'headcountPlanPct',
    staticTarget: 95,
    green: 95,
    amber: 85,
    ruleSummary: 'Actual / Planned · On Track >= 95.0% · Watch 85.0–94.9% · Off Track < 85.0%',
  },
  TimeToFillDays1: {
    kind: 'maxThresholds',
    staticTarget: 30,
    green: 30,
    amber: 45,
    ruleSummary: 'Lower is better · On Track <= 30d · Watch 31–45d · Off Track > 45d',
  },
  OfferAcceptPct1: {
    kind: 'minThresholds',
    staticTarget: 85,
    green: 85,
    amber: 70,
    ruleSummary: 'On Track >= 85.0% · Watch 70.0–84.9% · Off Track < 70.0%',
  },
  RegretTurnoverPct1: {
    kind: 'maxThresholds',
    staticTarget: 5,
    green: 5,
    amber: 10,
    ruleSummary: 'Lower is better · On Track <= 5.0% · Watch 5.1–10.0% · Off Track > 10.0%',
  },
  Attrition90DayPct1: {
    kind: 'maxThresholds',
    staticTarget: 10,
    green: 10,
    amber: 20,
    ruleSummary: 'Lower is better · On Track <= 10.0% · Watch 10.1–20.0% · Off Track > 20.0%',
  },
  DeptTurnoverPct1: {
    kind: 'maxThresholds',
    staticTarget: 10,
    green: 10,
    amber: 15,
    ruleSummary: 'Lower is better · On Track <= 10.0% · Watch 10.1–15.0% · Off Track > 15.0%',
  },
  RevPerEmployee1: {
    kind: 'targetPctHigher',
    targetKey: 'RevPerEmployee1',
    green: 100,
    amber: 90,
    ruleSummary: 'On Track >= 100% of target · Watch 90–99.9% · Off Track < 90%',
  },
  PayrollToRevPct1: {
    kind: 'maxThresholds',
    staticTarget: 50,
    green: 50,
    amber: 60,
    ruleSummary: 'Lower is better · On Track <= 50.0% · Watch 50.1–60.0% · Off Track > 60.0%',
  },
  OvertimeAlertCnt1: {
    kind: 'maxThresholds',
    staticTarget: 2,
    green: 2,
    amber: 5,
    ruleSummary: 'On Track 0–2 alerts · Watch 3–5 alerts · Off Track > 5 alerts',
  },
  ENPSScore1: {
    kind: 'minThresholds',
    staticTarget: 30,
    green: 30,
    amber: 0,
    ruleSummary: 'On Track >= 30 · Watch 0–29 · Off Track < 0',
  },
  SuccessionCovPct1: {
    kind: 'minThresholds',
    staticTarget: 75,
    green: 75,
    amber: 50,
    ruleSummary: 'On Track >= 75.0% · Watch 50.0–74.9% · Off Track < 50.0%',
  },

  // 05 // CTO
  AvailabilityPct1: {
    kind: 'minThresholds',
    staticTarget: 99.9,
    green: 99.9,
    amber: 99.5,
    ruleSummary: 'On Track >= 99.90% · Watch 99.50–99.89% · Off Track < 99.50%',
  },
  CriticalIncidents1: {
    kind: 'maxThresholds',
    staticTarget: 0,
    green: 0,
    amber: 2,
    ruleSummary: 'On Track 0 incidents · Watch 1–2 incidents · Off Track >= 3 incidents',
  },
  MTTRMinutes1: {
    kind: 'maxThresholds',
    staticTarget: 60,
    green: 60,
    amber: 240,
    ruleSummary: 'Lower is better · On Track <= 60 min · Watch 61–240 min · Off Track > 240 min',
  },
  SprintVelocity1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Story points per sprint cycle',
  },
  OnTimeFeaturePct1: {
    kind: 'minThresholds',
    staticTarget: 85,
    green: 85,
    amber: 70,
    ruleSummary: 'On Track >= 85.0% · Watch 70.0–84.9% · Off Track < 70.0%',
  },
  TechDebtRatioPct1: {
    kind: 'maxThresholds',
    staticTarget: 25,
    green: 25,
    amber: 40,
    ruleSummary: 'Lower is better · On Track <= 25.0% · Watch 25.1–40.0% · Off Track > 40.0%',
  },
  OpenCritVulns1: {
    kind: 'maxThresholds',
    staticTarget: 0,
    green: 0,
    amber: 2,
    ruleSummary: 'On Track 0 open · Watch 1–2 open · Off Track >= 3 open',
  },
  AuditPassPct1: {
    kind: 'minThresholds',
    staticTarget: 95,
    green: 95,
    amber: 85,
    ruleSummary: 'On Track >= 95.0% · Watch 85.0–94.9% · Off Track < 85.0%',
  },
  ComplianceStats1: {
    kind: 'complianceText',
    ruleSummary: 'On Track "Compliant" · Watch "In Progress" · Off Track any other status',
  },
  CloudSpend1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Monthly cloud infrastructure spend',
  },
  CloudBudgetVarPct1: {
    kind: 'absMax',
    staticTarget: 5,
    green: 5,
    amber: 10,
    ruleSummary: 'Absolute variance · On Track <= 5.0% · Watch 5.1–10.0% · Off Track > 10.0%',
  },
  CostPerUser1: {
    kind: 'none',
    ruleSummary: 'Trend metric · Infrastructure cost per active user (4 decimals)',
  },
  AIComputeSpend1: {
    kind: 'momSpikeMax',
    spikePct: 25,
    ruleSummary: 'Watch if spend rises +25% or more vs previous period; On Track otherwise',
  },
};
