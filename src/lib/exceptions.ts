import { PILLARS } from '../config/pillars';
import { THRESHOLDS } from '../config/thresholds';
import { computeDelta, formatValue } from './format';
import { extractNumericMetricValue, getStatus, getTargetNumber } from './rag';
import type {
  BasePillarRow,
  ExceptionItem,
  PillarId,
  TargetsMap,
} from '../types/dashboard';

export interface PillarHealthSummary {
  pillar: PillarId;
  green: number;
  amber: number;
  red: number;
  totalRated: number;
}

export function formatTargetLabel(
  metricKey: string,
  targets?: TargetsMap
): string {
  const rule = THRESHOLDS[metricKey];
  if (!rule) return '—';

  const targetNum = getTargetNumber(metricKey, targets);

  switch (metricKey) {
    case 'NetNewRev1':
    case 'CAC1':
    case 'EBITDA1':
    case 'RevPerEmployee1':
      return targetNum !== null ? formatValue(targetNum, 'money') : '—';
    case 'OrderCycleDays1':
      return targetNum !== null ? `${targetNum}d` : '18d';
    case 'PipelineRatio1':
      return '3.0–4.0×';
    case 'WinRatePct1':
      return '≥ 25.0%';
    case 'AvgDealCycleDays1':
      return '≤ 30d';
    case 'LtvCacRatio1':
      return '≥ 3.0×';
    case 'CacPaybackMonths1':
      return '≤ 12 mo';
    case 'NRRPct1':
      return '≥ 100.0%';
    case 'GrossChurnPct1':
      return '≤ 2.0%';
    case 'ChannelMix':
      return '≤ 70% share';
    case 'OTDPct1':
      return '≥ 95.0%';
    case 'BacklogAgingDays1':
      return '≤ 14d';
    case 'UtilizationPct1':
      return '70–85%';
    case 'CapacityVsDemand1':
      return '1.00–1.20×';
    case 'DefectRatePct1':
      return '≤ 2.0%';
    case 'TicketVolume1':
      return '< +20% MoM';
    case 'FCRPct1':
      return '≥ 70.0%';
    case 'CSATScore1':
      return '≥ 90';
    case 'LeadTimeVarDays1':
      return '≤ 2.0d';
    case 'VendorRiskAlerts1':
      return '0 alerts';
    case 'RunwayMonths1':
      return '≥ 12.0 mo';
    case 'FreeCashFlow1':
      return '≥ $0';
    case 'GrossMarginPct1':
      return '≥ 50.0%';
    case 'OpMarginPct1':
      return '≥ 15.0%';
    case 'BudgetVarPct1':
    case 'CloudBudgetVarPct1':
      return '≤ ±5.0%';
    case 'DSODays1':
      return '≤ 45d';
    case 'ForecastWorst1':
      return '≥ $0';
    case 'HeadcountPlanPct':
      return '≥ 95.0%';
    case 'TimeToFillDays1':
      return '≤ 30d';
    case 'OfferAcceptPct1':
      return '≥ 85.0%';
    case 'RegretTurnoverPct1':
      return '≤ 5.0%';
    case 'Attrition90DayPct1':
      return '≤ 10.0%';
    case 'DeptTurnoverPct1':
      return '≤ 10.0%';
    case 'PayrollToRevPct1':
      return '≤ 50.0%';
    case 'OvertimeAlertCnt1':
      return '0–2 alerts';
    case 'ENPSScore1':
      return '≥ 30';
    case 'SuccessionCovPct1':
      return '≥ 75.0%';
    case 'AvailabilityPct1':
      return '≥ 99.90%';
    case 'CriticalIncidents1':
    case 'OpenCritVulns1':
      return '0';
    case 'MTTRMinutes1':
      return '≤ 60 min';
    case 'OnTimeFeaturePct1':
      return '≥ 85.0%';
    case 'TechDebtRatioPct1':
      return '≤ 25.0%';
    case 'AuditPassPct1':
      return '≥ 95.0%';
    case 'ComplianceStats1':
      return 'Compliant';
    case 'AIComputeSpend1':
      return '< +25% MoM';
    default:
      return rule.kind === 'none' ? 'Trend' : '—';
  }
}

export function computePillarSummariesAndExceptions(
  historiesByPillar: Record<PillarId, BasePillarRow[]>,
  period: string,
  targets: TargetsMap
): {
  summaries: Record<PillarId, PillarHealthSummary>;
  exceptions: ExceptionItem[];
  totals: { green: number; amber: number; red: number; totalRated: number };
} {
  const summaries = {} as Record<PillarId, PillarHealthSummary>;
  const exceptions: ExceptionItem[] = [];
  let totalG = 0;
  let totalA = 0;
  let totalR = 0;

  for (const pillarCfg of PILLARS) {
    const history = historiesByPillar[pillarCfg.id] ?? [];
    const idx = history.findIndex((r) => r.Period1 === period);
    const currentRow = idx >= 0 ? history[idx] : null;
    const prevRow = idx > 0 ? history[idx - 1] : null;

    let green = 0;
    let amber = 0;
    let red = 0;

    for (const section of pillarCfg.sections) {
      for (const metric of section.metrics) {
        const val = extractNumericMetricValue(metric.key, currentRow);
        const status = getStatus(metric.key, val, {
          row: currentRow,
          history,
          targets,
          period,
        });

        if (status === 'G') {
          green += 1;
          totalG += 1;
        } else if (status === 'A') {
          amber += 1;
          totalA += 1;
        } else if (status === 'R') {
          red += 1;
          totalR += 1;
        }

        if (status === 'R' || status === 'A') {
          const prevVal = extractNumericMetricValue(metric.key, prevRow);
          const bandRange: [number, number] | undefined =
            metric.key === 'UtilizationPct1'
              ? [70, 85]
              : metric.key === 'CapacityVsDemand1'
                ? [1.0, 1.2]
                : undefined;

          const delta = computeDelta(
            val,
            prevVal,
            metric.format,
            metric.polarity,
            bandRange
          );

          exceptions.push({
            pillar: pillarCfg.id,
            pillarShort: pillarCfg.shortName,
            sectionCode: section.code,
            sectionTitle: section.title,
            metric,
            value: val,
            formattedValue: formatValue(val, metric.format, currentRow),
            targetLabel: formatTargetLabel(metric.key, targets),
            deltaText: delta ? delta.label : null,
            deltaTone: delta ? delta.tone : 'neutral',
            status,
          });
        }
      }
    }

    summaries[pillarCfg.id] = {
      pillar: pillarCfg.id,
      green,
      amber,
      red,
      totalRated: green + amber + red,
    };
  }

  return {
    summaries,
    exceptions,
    totals: {
      green: totalG,
      amber: totalA,
      red: totalR,
      totalRated: totalG + totalA + totalR,
    },
  };
}
