export type PillarId = 'cgo' | 'coo' | 'cfo' | 'chro' | 'cto';
export type TabId = 'overview' | PillarId;
export type RagStatus = 'G' | 'A' | 'R' | null;

export interface BasePillarRow {
  Uid1: number;
  Period1: string;
  [key: string]: string | number | null | undefined;
}

export interface CgoRow extends BasePillarRow {
  CGOid1: number;
  NetNewRev1: number;
  PipelineRatio1: number;
  WinRatePct1: number;
  AvgDealCycleDays1: number;
  CAC1: number;
  LtvCacRatio1: number;
  CacPaybackMonths1: number;
  NRRPct1: number;
  GrossChurnPct1: number;
  ExpansionRev1: number;
  TopSegment1: string;
  InboundPct1: number;
  OutboundPct1: number;
  CGOdate1: string;
}

export interface CooRow extends BasePillarRow {
  COOid1: number;
  OTDPct1: number;
  OrderCycleDays1: number;
  BacklogAgingDays1: number;
  UtilizationPct1: number;
  OutputPerEmp1: number;
  CapacityVsDemand1: number;
  DefectRatePct1: number;
  TicketVolume1: number;
  FCRPct1: number;
  CSATScore1: number;
  InventoryTurn1: number;
  LeadTimeVarDays1: number;
  VendorRiskAlerts1: number;
  COOdate1: string;
}

export interface CfoRow extends BasePillarRow {
  CFOid1: number;
  CashOnHand1: number;
  MonthlyNetBurn1: number;
  RunwayMonths1: number;
  FreeCashFlow1: number;
  GrossMarginPct1: number;
  OpMarginPct1: number;
  EBITDA1: number;
  BudgetVarPct1: number;
  ARAgingTotal1: number;
  DSODays1: number;
  APScheduleTotal1: number;
  ForecastBest1: number;
  ForecastBase1: number;
  ForecastWorst1: number;
  CFOdate1: string;
}

export interface ChroRow extends BasePillarRow {
  CHROid1: number;
  ActualHeadcount1: number;
  PlannedHeadcount1: number;
  TimeToFillDays1: number;
  OfferAcceptPct1: number;
  RegretTurnoverPct1: number;
  Attrition90DayPct1: number;
  DeptTurnoverPct1: number;
  RevPerEmployee1: number;
  PayrollToRevPct1: number;
  OvertimeAlertCnt1: number;
  ENPSScore1: number;
  SuccessionCovPct1: number;
  CHROdate1: string;
}

export interface CtoRow extends BasePillarRow {
  CTOid1: number;
  AvailabilityPct1: number;
  CriticalIncidents1: number;
  MTTRMinutes1: number;
  SprintVelocity1: number;
  OnTimeFeaturePct1: number;
  TechDebtRatioPct1: number;
  OpenCritVulns1: number;
  AuditPassPct1: number;
  ComplianceStats1: string;
  CloudSpend1: number;
  CloudBudgetVarPct1: number;
  CostPerUser1: number;
  AIComputeSpend1: number;
  CTOdate1: string;
}

export interface OverviewRow {
  Period1: string;
  NetNewRev1: number;
  PipelineRatio1: number;
  WinRatePct1: number;
  LtvCacRatio1: number;
  NRRPct1: number;
  OTDPct1: number;
  UtilizationPct1: number;
  CSATScore1: number;
  VendorRiskAlerts1: number;
  CashOnHand1: number;
  RunwayMonths1: number;
  GrossMarginPct1: number;
  EBITDA1: number;
  ForecastBase1: number;
  ActualHeadcount1: number;
  PlannedHeadcount1: number;
  RegretTurnoverPct1: number;
  RevPerEmployee1: number;
  ENPSScore1: number;
  AvailabilityPct1: number;
  CriticalIncidents1: number;
  OnTimeFeaturePct1: number;
  OpenCritVulns1: number;
  CloudSpend1: number;
}

export interface CommentaryRow {
  CMTid1?: number;
  Period1: string;
  Pillar1: PillarId;
  Role1: string;
  Author1?: string;
  Why1: string;
  Action1: string;
  CMTdate1: string;
}

export type TargetsMap = Record<string, number>;

export type MetricFormatType =
  | 'money'
  | 'money4'
  | 'burn'
  | 'pct'
  | 'pct2'
  | 'days'
  | 'days1'
  | 'months'
  | 'months1'
  | 'minutes'
  | 'ratio'
  | 'count'
  | 'score'
  | 'text'
  | 'channelMix'
  | 'headcount';

export interface MetricConfig {
  key: string;
  label: string;
  column: string;
  table: string;
  format: MetricFormatType;
  polarity: 'higher' | 'lower' | 'band' | 'neutral';
  sectionId: string;
  pillar: PillarId;
}

export interface ChartConfig {
  type: 'line' | 'bar' | 'stacked100' | 'bandLine' | 'multiLine' | 'forecast';
  title: string;
  metricKeys: string[];
  targetKey?: string;
  staticTarget?: number;
  bandMin?: number;
  bandMax?: number;
  yFormat: MetricFormatType;
  seriesLabels?: string[];
}

export interface SectionConfig {
  id: string;
  code: string;
  title: string;
  whyCares: string;
  metrics: MetricConfig[];
  chart: ChartConfig;
}

export interface PillarConfig {
  id: PillarId;
  code: string;
  shortName: string;
  roleTitle: string;
  dateColumn: string;
  table: string;
  focus: string;
  sections: SectionConfig[];
}

export interface MockDatabase {
  periods: string[];
  cgo: CgoRow[];
  coo: CooRow[];
  cfo: CfoRow[];
  chro: ChroRow[];
  cto: CtoRow[];
  targets: Record<string, TargetsMap>;
  commentary: CommentaryRow[];
}

export interface ExceptionItem {
  pillar: PillarId;
  pillarShort: string;
  sectionCode: string;
  sectionTitle: string;
  metric: MetricConfig;
  value: number | string | null;
  formattedValue: string;
  targetLabel: string;
  deltaText: string | null;
  deltaTone: 'good' | 'bad' | 'neutral';
  status: 'R' | 'A';
}
